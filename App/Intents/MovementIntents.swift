import AppIntents
import FinanceCore

enum ShortcutMovementKind: String, AppEnum {
    case expense, income
    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Tipo de movimiento")
    static var caseDisplayRepresentations: [Self: DisplayRepresentation] = [
        .expense: "Gasto", .income: "Ingreso"
    ]
}

struct FinanceAccountEntity: AppEntity {
    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Cuenta")
    static var defaultQuery = FinanceAccountQuery()
    var id: UUID
    var name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}

struct FinanceAccountQuery: EntityQuery {
    @MainActor
    func entities(for identifiers: [UUID]) async throws -> [FinanceAccountEntity] {
        try available().filter { identifiers.contains($0.id) }
    }

    @MainActor
    func suggestedEntities() async throws -> [FinanceAccountEntity] { try available() }

    @MainActor
    private func available() throws -> [FinanceAccountEntity] {
        let model = AppModel.shared
        guard model.user != nil, model.isReady, !model.passwordRecovery, model.loadFailure == nil else { throw AppStorageError.unavailable }
        return model.ledger.accounts.filter { !$0.isArchived }.map {
            FinanceAccountEntity(id: $0.id, name: $0.name)
        }
    }
}

/// Foreground execution avoids a second process writing the JSON database.
struct AddFinanceMovementIntent: AppIntent {
    static var title: LocalizedStringResource = "Registrar movimiento"
    static var description = IntentDescription("Añade un gasto o ingreso a tus finanzas personales.")
    static var openAppWhenRun: Bool = true
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    @Parameter(title: "Tipo", default: .expense) var kind: ShortcutMovementKind
    @Parameter(title: "Importe en euros", description: "Por ejemplo, 12,50. Siempre positivo.") var amount: String
    @Parameter(title: "Cuenta") var account: FinanceAccountEntity
    @Parameter(title: "Categoría", description: "Nombre de una categoría del tipo elegido.") var category: String
    @Parameter(title: "Concepto") var concept: String
    @Parameter(title: "Fecha") var date: Date?

    static var parameterSummary: some ParameterSummary {
        Summary("Registrar \(\.$kind) de \(\.$amount) en \(\.$account): \(\.$concept)") {
            \.$category
            \.$date
        }
    }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let model = AppModel.shared
        guard model.user != nil, model.isReady, !model.passwordRecovery, model.loadFailure == nil else { throw AppStorageError.unavailable }
        let cents = try Money.parse(amount)
        let entryKind: EntryKind = kind == .income ? .income : .expense
        guard model.ledger.accounts.contains(where: { $0.id == account.id && !$0.isArchived }) else {
            throw ShortcutInputError.message("La cuenta ya no está disponible. Elige una cuenta activa.")
        }
        let categories = model.ledger.categories.filter { $0.kind == entryKind }
        let requested = category.trimmingCharacters(in: .whitespacesAndNewlines)
        let selected = categories.first(where: { $0.name.compare(requested, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame })
        guard let selected else {
            throw ShortcutInputError.message("No existe esa categoría para el tipo de movimiento elegido. Puedes crearla en la app.")
        }
        let movement = Entry(kind: entryKind, amount: cents, accountID: account.id,
                             categoryID: selected.id, date: date ?? Date(), concept: concept)
        try model.commit { try $0.upsert(movement) }
        let label = kind == .income ? "Ingreso" : "Gasto"
        return .result(dialog: "\(label) de \(Money.format(cents)) registrado en \(account.name).")
    }
}

struct OpenNewExpenseIntent: AppIntent {
    static var title: LocalizedStringResource = "Abrir nuevo gasto"
    static var openAppWhenRun = true
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    @MainActor
    func perform() async throws -> some IntentResult {
        let model = AppModel.shared
        guard model.user != nil, model.isReady, !model.passwordRecovery else { throw AppStorageError.unavailable }
        model.quickAddRequested = true
        return .result()
    }
}

struct FinanceShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: OpenNewExpenseIntent(), phrases: ["Añadir gasto en \(.applicationName)"],
                    shortTitle: "Nuevo gasto", systemImageName: "plus.circle")
        AppShortcut(intent: AddFinanceMovementIntent(), phrases: ["Registrar movimiento en \(.applicationName)"],
                    shortTitle: "Registrar movimiento", systemImageName: "arrow.left.arrow.right")
    }
}

enum ShortcutInputError: LocalizedError {
    case message(String)
    var errorDescription: String? { if case .message(let text) = self { return text }; return nil }
}
