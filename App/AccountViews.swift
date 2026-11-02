import SwiftUI
import FinanceCore

struct AccountsView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var presentations: FinancePresentations
    let today: Date
    @State private var showArchived = false
    @State private var creating = false
    @State private var transferring = false
    var body: some View {
        List {
            Section {
                Button("Crear cuenta", systemImage: "plus") { creating = true }.accessibilityIdentifier("createAccount")
                Button("Transferir entre cuentas", systemImage: "arrow.left.arrow.right") { transferring = true }.disabled(model.ledger.accounts.filter { !$0.isArchived }.count < 2)
                Toggle("Mostrar archivadas", isOn: $showArchived)
            }
            ForEach(model.ledger.accounts.filter { showArchived || !$0.isArchived }) { account in
                NavigationLink { AccountDetail(accountID: account.id, today: today) } label: {
                    HStack {
                        Image(systemName: account.type.icon).foregroundStyle(Color.financeGreen)
                        VStack(alignment: .leading) { Text(account.name); Text(account.type.title + (account.isArchived ? " · Archivada" : "")).font(.caption).foregroundStyle(.secondary) }
                        Spacer()
                        CalculatedMoney(result: Result { try model.ledger.balance(accountID: account.id, at: today) }).font(.subheadline.weight(.semibold))
                    }.padding(.vertical, 6)
                }
            }
        }
        .overlay { if model.ledger.accounts.isEmpty { ContentUnavailableView("Aún no hay cuentas", systemImage: "creditcard", description: Text("Pulsa Crear cuenta para añadir tu banco, efectivo o inversión.")).allowsHitTesting(false).padding(.top, 150) } }
        .sheet(isPresented: $creating, onDismiss: presentations.didDismiss) { AccountEditor().financialSheet() }
        .sheet(isPresented: $transferring, onDismiss: presentations.didDismiss) { MovementEditor(initialKind: .transfer).financialSheet() }
    }
}
struct AccountDetail: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var presentations: FinancePresentations
    let accountID: UUID
    let today: Date
    @State private var editing = false
    @State private var valuation = false
    @State private var selectedEntry: Entry?
    @State private var deleting = false
    @Environment(\.dismiss) private var dismiss
    private var account: Account? { model.ledger.accounts.first { $0.id == accountID } }
    var body: some View {
        List {
            if let account {
                Section("Saldo actual") {
                    CalculatedMoney(result: Result { try model.ledger.balance(accountID: accountID, at: today) }).font(.title.bold())
                    LabeledContent("Tipo", value: account.type.title)
                    LabeledContent("Saldo inicial", value: Money.format(account.initialBalance))
                    LabeledContent("Inicio", value: account.openingDate.formatted(Date.FormatStyle(date: .abbreviated, time: .omitted, locale: Locale(identifier: "es_ES"), calendar: model.ledger.calendar, timeZone: model.ledger.calendar.timeZone)))
                }
                Section {
                    Button("Editar cuenta") { editing = true }
                    if !account.isArchived { Button("Registrar valoración manual") { valuation = true } }
                    Button(account.isArchived ? "Reactivar cuenta" : "Archivar cuenta") { var updated = account; updated.isArchived.toggle(); model.attempt { try $0.upsert(updated) } }
                    Button("Eliminar cuenta", role: .destructive) { deleting = true }
                }
                Section("Historial de movimientos y valoraciones") {
                    let entries = model.ledger.entries.filter { $0.accountID == accountID || $0.destinationAccountID == accountID }.sorted { $0.date > $1.date }
                    if entries.isEmpty { Text("Sin movimientos.").foregroundStyle(.secondary) }
                    ForEach(entries) { entry in Button { selectedEntry = entry } label: { EntryRow(entry: entry) }.buttonStyle(.plain) }
                }
            }
        }.navigationTitle(account?.name ?? "Cuenta")
        .sheet(isPresented: $editing, onDismiss: presentations.didDismiss) { if let account { AccountEditor(account: account).financialSheet() } }
        .sheet(isPresented: $valuation, onDismiss: presentations.didDismiss) { MovementEditor(initialKind: .valuation, initialAccountID: accountID).financialSheet() }
        .sheet(item: $selectedEntry, onDismiss: presentations.didDismiss) { MovementEditor(entry: $0).financialSheet() }
        .confirmationDialog("¿Eliminar esta cuenta?", isPresented: $deleting, titleVisibility: .visible) {
            Button("Eliminar cuenta", role: .destructive) { if model.attempt({ try $0.deleteAccount(accountID) }) { dismiss() } }
        } message: { Text("Solo se puede eliminar una cuenta sin movimientos. Archívala para conservar su historial.") }
    }
}
struct AccountEditor: View {
    @EnvironmentObject private var model: AppModel
    @Environment(\.dismiss) private var dismiss
    private let original: Account?
    @State private var name: String
    @State private var kind: AccountType
    @State private var amount: String
    @State private var date: Date
    @State private var failure: String?
    init(account: Account? = nil) {
        original = account
        _name = State(initialValue: account?.name ?? "")
        _kind = State(initialValue: account?.type ?? .bank)
        _amount = State(initialValue: account.map { inputMoney($0.initialBalance) } ?? "")
        _date = State(initialValue: account?.openingDate ?? Date())
    }
    var body: some View {
        NavigationStack {
            Form {
                PendingQuickExpenseNotice()
                TextField("Nombre de la cuenta", text: $name).accessibilityIdentifier("accountName")
                Picker("Tipo", selection: $kind) { ForEach(AccountType.allCases) { Text($0.title).tag($0) } }
                TextField("Saldo inicial en euros", text: $amount).keyboardType(.numbersAndPunctuation).accessibilityIdentifier("openingBalance")
                DatePicker("Fecha de inicio", selection: $date, displayedComponents: .date)
                Text("El saldo puede ser cero o negativo. La fecha debe preceder a todos los movimientos de la cuenta.").font(.caption).foregroundStyle(.secondary)
                if let failure { Text(failure).foregroundStyle(.red) }
            }.navigationTitle(original == nil ? "Nueva cuenta" : "Editar cuenta")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Guardar") { save() }.accessibilityIdentifier("saveAccount") }
            }
        }
    }
    private func save() {
        do {
            let account = Account(id: original?.id ?? UUID(), name: name.trimmingCharacters(in: .whitespacesAndNewlines), type: kind, openingDate: date, initialBalance: try signedMoney(amount), isArchived: original?.isArchived ?? false)
            try model.commit { try $0.upsert(account) }; dismiss()
        } catch { failure = error.localizedDescription }
    }
}
