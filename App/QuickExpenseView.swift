import SwiftUI
import FinanceCore

/// Shared Spanish presentation for the persisted SF Symbol whitelist.
extension CategoryIcon {
    var title: String {
        switch self {
        case .tag: "Etiqueta"
        case .cart: "Compra"
        case .car: "Coche"
        case .bus: "Autobús"
        case .bicycle: "Bicicleta"
        case .house: "Hogar"
        case .heart: "Corazón"
        case .cross: "Salud"
        case .book: "Libro"
        case .graduationcap: "Estudios"
        case .gift: "Regalo"
        case .banknote: "Efectivo"
        case .briefcase: "Trabajo"
        case .laptopcomputer: "Ordenador"
        case .gamecontroller: "Ocio"
        case .airplane: "Avión"
        case .suitcase: "Viaje"
        case .tshirt: "Ropa"
        case .pawprint: "Mascotas"
        case .leaf: "Naturaleza"
        case .forkKnife: "Restaurante"
        case .cupAndSaucer: "Café"
        case .chartLineUptrend: "Inversión"
        case .creditcard: "Tarjeta"
        }
    }
}
struct CategoryLabel: View {
    let category: FinanceCore.Category
    var body: some View { Label(category.name, systemImage: category.resolvedIcon.rawValue) }
}

struct QuickExpenseView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var presentations: FinancePresentations
    @Environment(\.dismiss) private var dismiss
    @State private var accountID: UUID?
    @State private var categoryID: UUID?
    @State private var amount = ""
    @State private var concept = ""
    @State private var date = Date()
    @State private var failure: String?
    @State private var creatingAccount = false
    private var accounts: [Account] { model.ledger.accounts.filter { !$0.isArchived } }
    private var categories: [FinanceCore.Category] { model.ledger.categories.filter { $0.kind == .expense } }
    private var dateIdentifier: String {
        let formatter = DateFormatter()
        formatter.calendar = model.ledger.calendar
        formatter.timeZone = model.ledger.calendar.timeZone
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: date)
    }
    var body: some View {
        NavigationStack {
            Form {
                PendingQuickExpenseNotice()
                #if DEBUG
                QuickExpenseRouteTestButton()
                #endif
                if accounts.isEmpty {
                    Section {
                        Text("Crea una cuenta activa para registrar tu gasto.")
                        Button("Crear cuenta") { creatingAccount = true }
                    }
                } else {
                    Section {
                        Picker("Cuenta", selection: $accountID) {
                            ForEach(accounts) { Text($0.name).tag(Optional($0.id)) }
                        }.pickerStyle(.menu).accessibilityIdentifier("quickAccount")
                    }
                    Section {
                        TextField("Importe en euros", text: $amount)
                            .keyboardType(.decimalPad).accessibilityIdentifier("quickAmount")
                        TextField("Concepto", text: $concept).accessibilityIdentifier("quickConcept")
                        Picker("Categoría", selection: $categoryID) {
                            Text("Selecciona una categoría").tag(nil as UUID?)
                            ForEach(categories) { CategoryLabel(category: $0).tag(Optional($0.id)) }
                        }.pickerStyle(.menu).accessibilityIdentifier("quickCategory")
                        DatePicker("Fecha", selection: $date, displayedComponents: .date)
                            .accessibilityIdentifier("quickDate").accessibilityValue(dateIdentifier)
                    }
                    if categories.isEmpty { Text("Crea una categoría de gasto en Ajustes → Gestionar categorías.").foregroundStyle(.secondary) }
                }
                if let failure { Text(failure).foregroundStyle(.red).accessibilityIdentifier("quickFailure") }
            }
            .navigationTitle("Nuevo gasto")
            .scrollDismissesKeyboard(.interactively)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Guardar") { save() }.disabled(accounts.isEmpty).accessibilityIdentifier("saveQuickExpense")
                }
            }
            .onAppear { selectDefaults() }
            .onChange(of: amount) { _, _ in failure = nil }
            .onChange(of: concept) { _, _ in failure = nil }
            .onChange(of: categoryID) { _, _ in failure = nil }
            .onChange(of: accountID) { _, _ in failure = nil }
            .onChange(of: date) { _, _ in failure = nil }
            .onChange(of: model.ledger.accounts) { _, _ in selectDefaults() }
            .sheet(isPresented: $creatingAccount, onDismiss: presentations.didDismiss) { AccountEditor().financialSheet() }
        }
    }
    private func selectDefaults() {
        if !accounts.contains(where: { $0.id == accountID }) { accountID = accounts.first?.id }
        if !categories.contains(where: { $0.id == categoryID }) { categoryID = categories.first?.id }
    }
    private func save() {
        do {
            guard let accountID, accounts.contains(where: { $0.id == accountID }) else { throw FinanceError.invalid("Selecciona una cuenta activa.") }
            guard let categoryID, categories.contains(where: { $0.id == categoryID }) else { throw FinanceError.invalid("Selecciona una categoría de gasto.") }
            let value = try Money.parse(amount)
            let entry = Entry(kind: .expense, amount: value, accountID: accountID, categoryID: categoryID, date: date, concept: concept.trimmingCharacters(in: .whitespacesAndNewlines))
            try model.commit { try $0.upsert(entry) }
            dismiss()
        } catch { failure = error.localizedDescription }
    }
}

#if DEBUG
/// Exercises the public URL route in UI tests, without bypassing authentication or persistence.
struct QuickExpenseRouteTestButton: View {
    @Environment(\.openURL) private var openURL
    var body: some View {
        if ProcessInfo.processInfo.environment["FINANZAS_UI_TESTING"] == "1",
           ProcessInfo.processInfo.environment["FINANZAS_UI_TEST_ROUTE"] == "1" {
            Button("Solicitar gasto mediante URL") {
                if let url = URL(string: "misfinanzas://new-expense") { openURL(url) }
            }.accessibilityIdentifier("externalQuickRequest")
        }
    }
}
#endif
