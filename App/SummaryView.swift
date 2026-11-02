import SwiftUI
import FinanceCore

struct SummaryView: View {
    @EnvironmentObject private var model: AppModel
    @State private var month = Date()
    var body: some View {
        List {
            MonthPicker(month: $month)
            switch Result(catching: { try model.ledger.summary(month: month) }) {
            case .failure(let error): Text("No disponible: \(error.localizedDescription)").foregroundStyle(.red)
            case .success(let summary):
                Section {
                    VStack(alignment: .leading, spacing: 10) {
                        Label("Ingresos del mes", systemImage: "arrow.down.left").font(.subheadline)
                        Text(Money.format(summary.income)).font(.largeTitle.bold()).minimumScaleFactor(0.6).accessibilityIdentifier("monthlyIncome")
                    }.foregroundStyle(Color.financeGreen).padding(.vertical, 8)
                    HStack {
                        Label("Gastos", systemImage: "arrow.up.right").font(.subheadline)
                        Spacer()
                        Text(Money.format(summary.expenses)).font(.headline).accessibilityIdentifier("monthlyExpenses")
                    }.foregroundStyle(.red)
                    LabeledContent("Balance", value: Money.format(summary.balance)).font(.headline)
                    Text("Ingresos menos gastos. Excluye transferencias y valoraciones.").font(.caption).foregroundStyle(.secondary)
                }
                Section("Comparación con el mes anterior") {
                    if let previousMonth = model.ledger.calendar.date(byAdding: .month, value: -1, to: month) {
                        switch Result(catching: { try model.ledger.summary(month: previousMonth) }) {
                        case .success(let previous):
                            change("Ingresos", current: summary.income, previous: previous.income, color: .financeGreen)
                            change("Gastos", current: summary.expenses, previous: previous.expenses, color: .red)
                        case .failure(let error): Text("No disponible: \(error.localizedDescription)").foregroundStyle(.red)
                        }
                    }
                }
                Section("Gastos por categoría") {
                    if summary.expensesByCategory.isEmpty { Text("No hay gastos este mes.").foregroundStyle(.secondary) }
                    else {
                        let categories = model.ledger.categories.filter { summary.expensesByCategory[$0.id] != nil }.sorted { (summary.expensesByCategory[$0.id] ?? 0) > (summary.expensesByCategory[$1.id] ?? 0) }
                        ForEach(categories) { category in
                            let amount = summary.expensesByCategory[category.id] ?? 0
                            let fraction = summary.expenses > 0 ? Double(amount) / Double(summary.expenses) : 0
                            VStack(alignment: .leading, spacing: 10) {
                                CategoryLabel(category: category).font(.subheadline.weight(.semibold))
                                HStack {
                                    Text(Money.format(amount)).font(.subheadline)
                                    Spacer()
                                    Text("\(Int((fraction * 100).rounded())) %").font(.caption).foregroundStyle(.secondary)
                                }
                                ProgressView(value: fraction).tint(.red)
                                    .accessibilityLabel("Proporción de gastos en " + category.name)
                                    .accessibilityValue("\(Int((fraction * 100).rounded())) por ciento")
                            }.padding(.vertical, 6)
                        }
                    }
                }
            }
        }
    }
    private func change(_ title: String, current: Int64, previous: Int64, color: Color) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text(title).foregroundStyle(color)
                Spacer()
                Text((current >= previous ? "+" : "−") + Money.format(abs(current - previous))).font(.subheadline.weight(.semibold))
            }
            if previous > 0 {
                let percent = (Double(current) / Double(previous) - 1) * 100
                Text("\(percent >= 0 ? "+" : "")\(Int(percent.rounded())) % respecto al mes anterior").font(.caption).foregroundStyle(.secondary)
            } else { Text("Mes anterior: " + Money.format(previous)).font(.caption).foregroundStyle(.secondary) }
        }.padding(.vertical, 3)
    }
}
