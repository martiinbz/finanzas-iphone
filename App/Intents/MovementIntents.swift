import AppIntents
import FinanceCore
#if DEBUG
import OSLog
#endif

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

struct FinanceCategoryEntity: AppEntity {
    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Categoría")
    static var defaultQuery = FinanceCategoryQuery()
    var id: UUID
    var name: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}

struct FinanceCategoryQuery: EntityQuery {
    @IntentParameterDependency<AddFinanceMovementIntent>(\.$kind) var intent

    @MainActor
    func entities(for identifiers: [UUID]) async throws -> [FinanceCategoryEntity] {
        // Stable-ID resolution also works outside an active parameter dependency context.
        let model = try shortcutModel()
        return model.ledger.categories.filter { identifiers.contains($0.id) }.map {
            FinanceCategoryEntity(id: $0.id, name: $0.name)
        }
    }

    @MainActor
    func suggestedEntities() async throws -> [FinanceCategoryEntity] { try available() }

    @MainActor
    private func available() throws -> [FinanceCategoryEntity] {
        let model = try shortcutModel()
        let kind: EntryKind = intent?.kind == .income ? .income : .expense
        return model.ledger.categories.filter { $0.kind == kind }.map {
            FinanceCategoryEntity(id: $0.id, name: $0.name)
        }
    }
}

@MainActor
private func shortcutModel(owner: UUID? = nil, session: UUID? = nil) throws -> AppModel {
    let model = AppModel.shared
    guard let user = model.user, model.isReady, !model.passwordRecovery,
          model.loadFailure == nil, model.syncStatus != .conflict,
          owner == nil || owner == user.id,
          session == nil || session == model.shortcutSessionID else { throw AppStorageError.unavailable }
    return model
}

/// Foreground execution avoids a second process writing the JSON database.
struct AddFinanceMovementIntent: AppIntent {
    static var title: LocalizedStringResource = "Registrar movimiento"
    static var description = IntentDescription("Añade un gasto o ingreso a tus finanzas personales.")
    static var openAppWhenRun: Bool = true
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    @Parameter(title: "Importe en euros", description: "Importe positivo con un máximo de dos decimales.", controlStyle: .field) var amount: Double?
    @Parameter(title: "Categoría") var category: FinanceCategoryEntity?
    @Parameter(title: "Concepto") var concept: String?
    @Parameter(title: "Fecha", kind: .date) var date: Date?
    @Parameter(title: "Cuenta") var account: FinanceAccountEntity?
    @Parameter(title: "Tipo", default: .expense) var kind: ShortcutMovementKind

    static var parameterSummary: some ParameterSummary {
        Summary("Registrar movimiento") {
            \.$amount
            \.$category
            \.$concept
            \.$date
            \.$account
            \.$kind
        }
    }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        #if DEBUG
        Logger(subsystem: "com.martiinbz.finanzas.personal", category: "ShortcutDiagnostics")
            .notice("Registrar movimiento start ready=\(AppModel.shared.isReady) signedIn=\(AppModel.shared.user != nil)")
        #endif
        let model = try shortcutModel()
        let owner = model.user!.id
        let session = model.shortcutSessionID
        let entryKind: EntryKind = kind == .income ? .income : .expense
        guard let selectedAccount = account ?? model.ledger.accounts.first(where: { !$0.isArchived }).map({ FinanceAccountEntity(id: $0.id, name: $0.name) }) else {
            throw ShortcutInputError.message("Crea primero una cuenta activa en Finanzas.")
        }

        // Optional parameters prevent automatic text resolution. Ask explicitly in the user's order.
        let resolvedAmount: Double
        #if DEBUG
        Logger(subsystem: "com.martiinbz.finanzas.personal", category: "ShortcutDiagnostics").notice("Registrar movimiento requesting numeric amount")
        #endif
        if let amount { resolvedAmount = amount }
        else { resolvedAmount = try await $amount.requestValue("¿Cuál es el importe en euros?") }
        _ = try shortcutModel(owner: owner, session: session)
        let cents: Int64
        do { cents = try Money.parse(resolvedAmount) }
        catch { throw $amount.needsValueError("Introduce un importe positivo con un máximo de dos decimales.") }
        amount = resolvedAmount

        let choices = model.ledger.categories.filter { $0.kind == entryKind }.map {
            FinanceCategoryEntity(id: $0.id, name: $0.name)
        }
        guard !choices.isEmpty else { throw ShortcutInputError.message("Crea una categoría para este tipo de movimiento en Finanzas.") }
        let selectedCategory: FinanceCategoryEntity
        if let category, let current = choices.first(where: { $0.id == category.id }) { selectedCategory = current }
        else { selectedCategory = try await $category.requestDisambiguation(among: choices, dialog: "Elige la categoría.") }
        _ = try shortcutModel(owner: owner, session: session)
        category = selectedCategory

        let resolvedConcept: String
        if let concept, !concept.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { resolvedConcept = concept }
        else { resolvedConcept = try await $concept.requestValue("¿Cuál es el concepto?") }
        _ = try shortcutModel(owner: owner, session: session)
        let cleanConcept = resolvedConcept.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleanConcept.isEmpty, cleanConcept.count <= 300 else {
            throw $concept.needsValueError("Introduce un concepto de entre 1 y 300 caracteres.")
        }
        concept = cleanConcept

        let selectedDate: Date
        if let date { selectedDate = date }
        else {
            // Seed the native date request at execution time, never at build/install time.
            date = Date()
            selectedDate = try await $date.requestValue("Elige la fecha del movimiento.")
        }
        _ = try shortcutModel(owner: owner, session: session)
        guard model.ledger.accounts.contains(where: { $0.id == selectedAccount.id && !$0.isArchived }) else {
            throw ShortcutInputError.message("La cuenta ya no está disponible. Elige una cuenta activa.")
        }
        guard model.ledger.categories.contains(where: { $0.id == selectedCategory.id && $0.kind == entryKind }) else {
            throw ShortcutInputError.message("La categoría ha cambiado. Vuelve a seleccionarla.")
        }
        let movement = Entry(kind: entryKind, amount: cents, accountID: selectedAccount.id,
                             categoryID: selectedCategory.id, date: selectedDate, concept: cleanConcept)
        try model.commit { try $0.upsert(movement) }
        let label = kind == .income ? "Ingreso" : "Gasto"
        return .result(dialog: "\(label) de \(Money.format(cents)) registrado en \(selectedAccount.name).")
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
