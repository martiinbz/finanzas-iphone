import SwiftUI
import Charts
import FinanceCore

struct HomeView: View {
    @EnvironmentObject private var model: AppModel
    let today: Date
    @State private var months = 1
    @State private var creatingAccount = false
    @State private var selectedEntry: Entry?
    private var history: Result<[WorthPoint], Error> { Result { try model.ledger.history(from: model.ledger.calendar.date(byAdding: .month, value: -months, to: today) ?? today, through: today) } }
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("PATRIMONIO TOTAL").font(.caption.weight(.semibold)).tracking(2).foregroundStyle(.secondary)
                    CalculatedMoney(result: Result { try model.ledger.netWorth(at: today) }, identifier: "netWorthValue").font(.largeTitle.bold()).minimumScaleFactor(0.6)
                    if model.ledger.accounts.contains(where: { $0.isArchived }) {
                        Text("Incluye todas tus cuentas, también las archivadas.").font(.caption).foregroundStyle(.secondary)
                    }
                }
                if model.ledger.accounts.isEmpty {
                    ContentUnavailableView {
                        Label("Tu dinero, con claridad", systemImage: "leaf")
                    } description: { Text("Crea tu primera cuenta con su saldo actual para empezar.") } actions: {
                        Button("Crear cuenta") { creatingAccount = true }.buttonStyle(.borderedProminent).accessibilityIdentifier("createAccount")
                    }
                } else {
                    Picker("Periodo", selection: $months) { Text("1M").tag(1); Text("6M").tag(6); Text("1A").tag(12) }.pickerStyle(.segmented)
                    switch history {
                    case .success(let points):
                        if let first = points.first, let last = points.last {
                            Text("Variación: \(Money.format(last.value - first.value))").font(.subheadline).foregroundStyle(.secondary)
                            Chart(points) { point in
                                LineMark(x: .value("Fecha", point.date), y: .value("Euros", Double(point.value) / 100)).foregroundStyle(Color.financeGreen).interpolationMethod(.linear)
                                if points.count == 1 { PointMark(x: .value("Fecha", point.date), y: .value("Euros", Double(point.value) / 100)).foregroundStyle(Color.financeGreen) }
                            }.frame(height: 170).chartYAxis { AxisMarks(position: .leading) }.accessibilityLabel("Evolución del patrimonio")
                        } else { Text("Todavía no hay historia para este periodo.").foregroundStyle(.secondary) }
                    case .failure(let error): Text("No disponible: \(error.localizedDescription)").foregroundStyle(.red)
                    }
                }
                MonthlyTotals(month: today)
                Text("Últimos movimientos").font(.title3.bold())
                if model.ledger.entries.isEmpty { Text("Tus movimientos aparecerán aquí.").foregroundStyle(.secondary) }
                ForEach(Array(model.ledger.entries.sorted { $0.date > $1.date }.prefix(5))) { entry in
                    Button { selectedEntry = entry } label: { EntryRow(entry: entry) }.buttonStyle(.plain)
                }
            }.padding()
        }.background(Color.financeGreen.opacity(0.025))
        .sheet(isPresented: $creatingAccount) { AccountEditor() }
        .sheet(item: $selectedEntry) { MovementEditor(entry: $0) }
    }
}
struct MonthlyTotals: View {
    @EnvironmentObject private var model: AppModel
    let month: Date
    var body: some View {
        switch Result(catching: { try model.ledger.summary(month: month) }) {
        case .success(let summary):
            HStack(alignment: .top, spacing: 16) {
                total("Ingresos del mes", value: summary.income, id: "monthlyIncome", icon: "arrow.down.left")
                total("Gastos del mes", value: summary.expenses, id: "monthlyExpenses", icon: "arrow.up.right")
            }
        case .failure(let error): Text("No disponible: \(error.localizedDescription)").foregroundStyle(.red)
        }
    }
    private func total(_ title: String, value: Int64, id: String, icon: String) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Label(title, systemImage: icon).font(.caption).foregroundStyle(.secondary)
            Text(Money.format(value)).font(.title3.bold()).accessibilityIdentifier(id)
        }.frame(maxWidth: .infinity, alignment: .leading).padding().background(Color.financeGreen.opacity(0.07), in: RoundedRectangle(cornerRadius: 18))
    }
}
struct SummaryView: View {
    @EnvironmentObject private var model: AppModel
    @State private var month = Date()
    var body: some View {
        List {
            MonthPicker(month: $month)
            switch Result(catching: { try model.ledger.summary(month: month) }) {
            case .failure(let error): Text("No disponible: \(error.localizedDescription)").foregroundStyle(.red)
            case .success(let summary):
                Section("Este mes") {
                    LabeledContent("Ingresos") { Text(Money.format(summary.income)).accessibilityIdentifier("monthlyIncome") }
                    LabeledContent("Gastos") { Text(Money.format(summary.expenses)).accessibilityIdentifier("monthlyExpenses") }
                    LabeledContent("Balance", value: Money.format(summary.balance))
                    Text("El balance excluye transferencias y valoraciones.").font(.caption).foregroundStyle(.secondary)
                }
                Section("Comparación con el mes anterior") {
                    if let previousMonth = model.ledger.calendar.date(byAdding: .month, value: -1, to: month) {
                        switch Result(catching: { try model.ledger.summary(month: previousMonth) }) {
                        case .success(let previous):
                            LabeledContent("Variación de ingresos", value: Money.format(summary.income - previous.income))
                            LabeledContent("Variación de gastos", value: Money.format(summary.expenses - previous.expenses))
                        case .failure(let error): Text("No disponible: \(error.localizedDescription)").foregroundStyle(.red)
                        }
                    }
                }
                Section("Gastos por categoría") {
                    if summary.expensesByCategory.isEmpty { Text("No hay gastos este mes.").foregroundStyle(.secondary) }
                    else {
                        let categories = model.ledger.categories.filter { summary.expensesByCategory[$0.id] != nil }.sorted { (summary.expensesByCategory[$0.id] ?? 0) > (summary.expensesByCategory[$1.id] ?? 0) }
                        Chart(categories) { category in
                            BarMark(x: .value("Euros", Double(summary.expensesByCategory[category.id] ?? 0) / 100), y: .value("Categoría", category.name)).foregroundStyle(Color.financeGreen.gradient)
                        }.frame(height: max(150, CGFloat(categories.count) * 38)).accessibilityLabel("Gastos por categoría")
                        ForEach(categories) { category in LabeledContent(category.name, value: Money.format(summary.expensesByCategory[category.id] ?? 0)) }
                    }
                }
            }
        }
    }
}
