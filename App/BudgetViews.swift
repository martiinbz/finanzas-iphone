import SwiftUI
import FinanceCore

struct BudgetsView: View {
    @EnvironmentObject private var model: AppModel
    @State private var month = Date()
    var body: some View {
        List {
            MonthPicker(month: $month)
            switch Result(catching: { try model.ledger.budgetProgress(month: month) }) {
            case .failure(let error): Text(error.localizedDescription).foregroundStyle(.red)
            case .success(let progress):
                let budgeted = progress.filter { $0.limit != nil }
                Section("Solo categorías con presupuesto") {
                    LabeledContent("Gasto / límite") {
                        Text("\(Money.format(budgeted.reduce(0) { $0 + $1.spent })) / \(Money.format(budgeted.reduce(0) { $0 + ($1.limit ?? 0) }))")
                            .font(.subheadline.weight(.semibold))
                    }
                    Text("No incluye los gastos de categorías sin presupuesto.").font(.caption).foregroundStyle(.secondary)
                }
                Section("Todas las categorías de gasto") {
                    if progress.isEmpty { Text("Crea categorías de gasto en Ajustes para organizar tus presupuestos.").foregroundStyle(.secondary) }
                    ForEach(progress, id: \.categoryID) { row in
                        if let category = model.ledger.categories.first(where: { $0.id == row.categoryID }) {
                            NavigationLink {
                                CategoryBudgetDetail(categoryID: category.id, month: month)
                            } label: { BudgetProgressRow(category: category, progress: row) }
                            .accessibilityIdentifier("budget-" + category.name)
                        }
                    }
                }
            }
        }
    }
}
struct BudgetProgressRow: View {
    let category: FinanceCore.Category
    let progress: CategoryBudgetProgress
    private var color: Color {
        guard let percentage = progress.percentage else { return .secondary }
        return percentage >= 100 ? .red : percentage >= 75 ? .orange : .financeGreen
    }
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            CategoryLabel(category: category).font(.headline)
            HStack {
                Text(Money.format(progress.spent)).font(.subheadline.weight(.semibold))
                Spacer()
                if let limit = progress.limit { Text("de " + Money.format(limit)).font(.subheadline).foregroundStyle(.secondary) }
            }
            if let percentage = progress.percentage {
                HStack {
                    Text("\(percentageText(percentage)) %").font(.caption.bold()).foregroundStyle(color)
                    Spacer()
                    if let remaining = progress.remaining {
                        Text(remaining < 0 ? "Exceso: " + Money.format(-remaining) : "Disponible: " + Money.format(remaining)).font(.caption).foregroundStyle(color)
                    }
                }
                ProgressView(value: min(max(percentage / 100, 0), 1)).tint(color)
                    .accessibilityLabel("Porcentaje consumido").accessibilityValue("\(percentageText(percentage)) por ciento")
            } else { Text("Sin presupuesto").font(.caption).foregroundStyle(.secondary) }
        }.padding(.vertical, 7)
    }
}
struct CategoryBudgetDetail: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var presentations: FinancePresentations
    let categoryID: UUID
    let month: Date
    @State private var editingBudget = false
    @State private var selectedEntry: Entry?
    private var category: FinanceCore.Category? { model.ledger.categories.first { $0.id == categoryID } }
    private var entries: [Entry] {
        model.ledger.entries.filter {
            $0.kind == .expense && $0.categoryID == categoryID && model.ledger.calendar.isDate($0.date, equalTo: month, toGranularity: .month)
        }.sorted { $0.date > $1.date }
    }
    var body: some View {
        List {
            Text(monthTitle(month, calendar: model.ledger.calendar)).font(.headline)
            if let category {
                switch Result(catching: { try model.ledger.budgetProgress(month: month) }) {
                case .success(let values):
                    if let progress = values.first(where: { $0.categoryID == categoryID }) { BudgetProgressRow(category: category, progress: progress) }
                case .failure(let error): Text(error.localizedDescription).foregroundStyle(.red)
                }
                Button("Editar presupuesto", systemImage: "pencil") { editingBudget = true }.accessibilityIdentifier("editBudget")
            }
            Section("Gastos de esta categoría y mes") {
                if entries.isEmpty { Text("No hay gastos en este mes.").foregroundStyle(.secondary) }
                ForEach(entries) { entry in
                    Button { selectedEntry = entry } label: { EntryRow(entry: entry) }.buttonStyle(.plain)
                        .accessibilityIdentifier("entry-" + entry.concept)
                }
            }
        }.navigationTitle(category?.name ?? "Presupuesto")
        .sheet(isPresented: $editingBudget, onDismiss: presentations.didDismiss) { BudgetEditor(categoryID: categoryID, month: month).financialSheet() }
        .sheet(item: $selectedEntry, onDismiss: presentations.didDismiss) { MovementEditor(entry: $0).financialSheet() }
    }
}
struct BudgetEditor: View {
    @EnvironmentObject private var model: AppModel
    @Environment(\.dismiss) private var dismiss
    let categoryID: UUID
    let month: Date
    @State private var amount = ""
    @State private var existingLimit = false
    @State private var failure: String?
    var body: some View {
        NavigationStack {
            Form {
                PendingQuickExpenseNotice()
                Section {
                    TextField("Límite mensual en euros", text: $amount).keyboardType(.decimalPad).accessibilityIdentifier("budgetAmount")
                } footer: {
                    Text("Se repite cada mes desde \(monthTitle(month, calendar: model.ledger.calendar)). Los meses anteriores conservan su presupuesto.")
                }
                if existingLimit { Button("Quitar presupuesto", role: .destructive) { save(removing: true) }.accessibilityIdentifier("removeBudget") }
                if let failure { Text(failure).foregroundStyle(.red) }
            }.navigationTitle("Editar presupuesto")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Guardar") { save(removing: false) }.accessibilityIdentifier("saveBudget") }
            }
            .onAppear {
                do {
                    if let value = try model.ledger.budgetAmount(categoryID: categoryID, at: month) { amount = inputMoney(value); existingLimit = true }
                } catch { failure = error.localizedDescription }
            }
        }
    }
    private func save(removing: Bool) {
        do {
            let value: Int64? = removing ? nil : try Money.parse(amount)
            try model.commit { try $0.setBudget(categoryID: categoryID, amount: value, from: month) }
            dismiss()
        } catch { failure = error.localizedDescription }
    }
}
