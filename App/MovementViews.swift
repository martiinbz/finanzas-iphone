import SwiftUI
import FinanceCore

struct MovementsView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var presentations: FinancePresentations
    @State private var month = Date()
    @State private var accountID: UUID?
    @State private var categoryID: UUID?
    @State private var selectedEntry: Entry?
    private var entries: [Entry] {
        model.ledger.entries.filter {
            model.ledger.calendar.isDate($0.date, equalTo: month, toGranularity: .month) &&
            (accountID == nil || $0.accountID == accountID || $0.destinationAccountID == accountID) &&
            (categoryID == nil || $0.categoryID == categoryID)
        }.sorted { $0.date > $1.date }
    }
    var body: some View {
        List {
            Section {
                MonthPicker(month: $month)
                Picker("Cuenta", selection: $accountID) {
                    Text("Todas").tag(nil as UUID?)
                    ForEach(model.ledger.accounts) { Text($0.name).tag(Optional($0.id)) }
                }
                Picker("Categoría", selection: $categoryID) {
                    Text("Todas").tag(nil as UUID?)
                    ForEach(model.ledger.categories) { CategoryLabel(category: $0).tag(Optional($0.id)) }
                }
            }
            Section("Movimientos") {
                if entries.isEmpty { Text("Sin movimientos con estos filtros.").foregroundStyle(.secondary) }
                ForEach(entries) { entry in
                    Button { selectedEntry = entry } label: { EntryRow(entry: entry) }.buttonStyle(.plain).accessibilityIdentifier("entry-" + entry.concept)
                }
            }
        }.sheet(item: $selectedEntry, onDismiss: presentations.didDismiss) { MovementEditor(entry: $0).financialSheet() }
    }
}

struct MovementEditor: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var presentations: FinancePresentations
    @Environment(\.dismiss) private var dismiss
    private let original: Entry?
    @State private var kind: EntryKind
    @State private var amount: String
    @State private var concept: String
    @State private var accountID: UUID?
    @State private var destinationID: UUID?
    @State private var categoryID: UUID?
    @State private var date: Date
    @State private var note: String
    @State private var failure: String?
    @State private var deleting = false
    @State private var creatingAccount = false
    init(entry: Entry? = nil, initialKind: EntryKind = .expense, initialAccountID: UUID? = nil) {
        original = entry
        _kind = State(initialValue: entry?.kind ?? initialKind)
        _amount = State(initialValue: entry.map { inputMoney($0.amount) } ?? "")
        _concept = State(initialValue: entry?.concept ?? (initialKind == .valuation ? "Valoración manual" : initialKind == .transfer ? "Transferencia" : ""))
        _accountID = State(initialValue: entry?.accountID ?? initialAccountID)
        _destinationID = State(initialValue: entry?.destinationAccountID)
        _categoryID = State(initialValue: entry?.categoryID)
        _date = State(initialValue: entry?.date ?? Date())
        _note = State(initialValue: entry?.note ?? "")
    }
    private var availableAccounts: [Account] { model.ledger.accounts.filter { !$0.isArchived || $0.id == original?.accountID || $0.id == original?.destinationAccountID } }
    private var categories: [FinanceCore.Category] { model.ledger.categories.filter { $0.kind == kind } }
    var body: some View {
        NavigationStack {
            Form {
                PendingQuickExpenseNotice()
                #if DEBUG
                QuickExpenseRouteTestButton()
                #endif
                if availableAccounts.isEmpty {
                    Section { Text("Crea una cuenta para registrar movimientos."); Button("Crear cuenta") { creatingAccount = true } }
                } else {
                    if kind == .expense || kind == .income {
                        HStack {
                            typeButton(.expense, identifier: "expenseType")
                            typeButton(.income, identifier: "incomeType")
                        }.listRowBackground(Color.clear)
                    }
                    Section {
                        TextField(kind == .valuation ? "Valor total en euros" : "Importe en euros", text: $amount).keyboardType(kind == .valuation ? .numbersAndPunctuation : .decimalPad).accessibilityIdentifier("movementAmount")
                        TextField("Concepto", text: $concept).accessibilityIdentifier("movementConcept")
                        Picker(kind == .transfer ? "Cuenta de origen" : "Cuenta", selection: $accountID) {
                            Text("Selecciona una cuenta").tag(nil as UUID?)
                            ForEach(availableAccounts) { Text($0.name).tag(Optional($0.id)) }
                        }
                        if kind == .transfer {
                            Picker("Cuenta de destino", selection: $destinationID) {
                                Text("Selecciona el destino").tag(nil as UUID?)
                                ForEach(availableAccounts.filter { $0.id != accountID }) { Text($0.name).tag(Optional($0.id)) }
                            }
                        }
                        if kind == .expense || kind == .income {
                            Picker("Categoría", selection: $categoryID) {
                                Text("Selecciona una categoría").tag(nil as UUID?)
                                ForEach(categories) { CategoryLabel(category: $0).tag(Optional($0.id)) }
                            }
                        }
                        DatePicker("Fecha", selection: $date, displayedComponents: .date)
                        TextField("Nota opcional", text: $note, axis: .vertical).lineLimit(3...8)
                    }
                    if kind == .valuation { Text("La valoración fija el saldo total al cierre de ese día. No cuenta como ingreso ni gasto.").font(.caption).foregroundStyle(.secondary) }
                    if original != nil { Button("Eliminar movimiento", role: .destructive) { deleting = true } }
                }
                if let failure { Text(failure).foregroundStyle(.red) }
            }.navigationTitle(original == nil ? (kind == .transfer || kind == .valuation ? kind.title : "Nuevo movimiento") : "Editar movimiento")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Guardar") { save() }.disabled(availableAccounts.isEmpty).accessibilityIdentifier("saveMovement") }
            }
            .onAppear { selectDefaults() }
            .onChange(of: kind) { _, _ in categoryID = categories.first?.id }
            .onChange(of: model.ledger.accounts) { _, _ in selectDefaults() }
            .confirmationDialog("¿Eliminar este movimiento?", isPresented: $deleting, titleVisibility: .visible) {
                Button("Eliminar movimiento", role: .destructive) {
                    guard let original else { return }
                    do { try model.commit { try $0.deleteEntry(original.id) }; dismiss() } catch { failure = error.localizedDescription }
                }
            } message: { Text("Se recalcularán el saldo y los resúmenes. Esta acción no se puede deshacer.") }
            .sheet(isPresented: $creatingAccount, onDismiss: presentations.didDismiss) { AccountEditor().financialSheet() }
        }
    }
    private func typeButton(_ type: EntryKind, identifier: String) -> some View {
        Button { kind = type } label: {
            Text(type.title).font(.headline).frame(maxWidth: .infinity).padding(.vertical, 10).background(kind == type ? Color.financeGreen.opacity(0.18) : Color.secondary.opacity(0.08), in: RoundedRectangle(cornerRadius: 10))
        }.buttonStyle(.plain).foregroundStyle(kind == type ? Color.financeGreen : Color.secondary).accessibilityIdentifier(identifier).accessibilityAddTraits(kind == type ? .isSelected : [])
    }
    private func selectDefaults() {
        if accountID == nil { accountID = availableAccounts.first?.id }
        if categoryID == nil { categoryID = categories.first?.id }
    }
    private func save() {
        do {
            guard let accountID else { throw FinanceError.invalid("Selecciona una cuenta.") }
            let value = kind == .valuation ? try signedMoney(amount) : try Money.parse(amount)
            let entry = Entry(id: original?.id ?? UUID(), kind: kind, amount: value, accountID: accountID, destinationAccountID: kind == .transfer ? destinationID : nil, categoryID: kind == .income || kind == .expense ? categoryID : nil, date: date, concept: concept.trimmingCharacters(in: .whitespacesAndNewlines), note: note)
            try model.commit { try $0.upsert(entry) }; dismiss()
        } catch { failure = error.localizedDescription }
    }
}
