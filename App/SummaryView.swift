import SwiftUI
import Charts
import FinanceCore

private struct CategoryChange: Identifiable {
    let category: FinanceCore.Category
    let change: Int64
    var id: UUID { category.id }
}

struct SummaryView: View {
    @EnvironmentObject private var model: AppModel
    let today: Date
    @State private var month = Date()
    @State private var accountID: UUID?
    @State private var grouping = ActivityGrouping.week
    @State private var savingsAsRate = false
    @State private var selectedCategory: FinanceCore.Category?
    private var ledger: Ledger { model.ledger }
    private var calendar: Calendar { ledger.calendar }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                MonthPicker(month: $month)
                if !ledger.accounts.isEmpty {
                    Picker("Cuenta", selection: $accountID) {
                        Text("Todas las cuentas").tag(nil as UUID?)
                        ForEach(ledger.accounts) { account in
                            Text(account.name).tag(Optional(account.id))
                        }
                    }
                    .pickerStyle(.menu)
                    .accessibilityIdentifier("analyticsAccountFilter")
                }
                switch Result(catching: { try ledger.activityComparison(for: month, today: today, accountID: accountID) }) {
                case .success(let comparison):
                    totals(comparison.current)
                    activityCard
                    categories(comparison.current)
                    categoryChanges(comparison)
                    savingsCard
                    compositionCard
                case .failure(let error):
                    Text(error.localizedDescription).foregroundStyle(.secondary)
                }
            }
            .padding()
        }
        .background(Color.analyticsBackground)
        .onChange(of: ledger.accounts.map(\.id)) { _, ids in
            if let accountID, !ids.contains(accountID) { self.accountID = nil }
        }
        .financialSheet(item: $selectedCategory) { category in
            NavigationStack {
                List {
                    let entries = ledger.entries.filter {
                        $0.categoryID == category.id && (accountID == nil || $0.accountID == accountID) &&
                        calendar.isDate($0.date, equalTo: month, toGranularity: .month) &&
                        (!calendar.isDate(month, equalTo: today, toGranularity: .month) ||
                         calendar.startOfDay(for: $0.date) <= calendar.startOfDay(for: today))
                    }.sorted { $0.date > $1.date }
                    if entries.isEmpty { Text("Sin movimientos en el mes seleccionado.").foregroundStyle(.secondary) }
                    ForEach(entries) { EntryRow(entry: $0) }
                }
                .navigationTitle(category.name)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar { Button("Cerrar") { selectedCategory = nil } }
            }
        }
    }

    private func totals(_ summary: MonthlySummary) -> some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 8) { metrics(summary) }
            VStack(spacing: 8) { metrics(summary) }
        }
    }

    @ViewBuilder
    private func metrics(_ summary: MonthlySummary) -> some View {
        metric("Ingresos", amount: summary.income, color: .financeGreen, identifier: "monthlyIncome")
        metric("Gastos", amount: summary.expenses, color: .analyticsExpense, identifier: "monthlyExpenses")
        metric("Ahorro neto", amount: summary.balance, color: .primary, identifier: "monthlyBalance")
    }

    private func metric(_ title: String, amount: Int64, color: Color, identifier: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.caption).foregroundStyle(.secondary)
            Text(Money.format(amount)).font(.headline).monospacedDigit().foregroundStyle(color)
                .accessibilityIdentifier(identifier)
        }
        .fixedSize(horizontal: true, vertical: false)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(10)
        .background(Color.analyticsCard, in: RoundedRectangle(cornerRadius: 12))
    }

    private var activityCard: some View {
        AnalyticsCard(title: "Ingresos y gastos") {
            Picker("Agrupar movimientos", selection: $grouping) {
                Text("Día").tag(ActivityGrouping.day)
                Text("Semana").tag(ActivityGrouping.week)
                Text("Mes").tag(ActivityGrouping.month)
            }
            .pickerStyle(.segmented)
            switch Result(catching: {
                if grouping == .month { return try ledger.monthlyActivity(ending: month, accountID: accountID) }
                return try ledger.activity(inMonth: month, through: today, group: grouping, accountID: accountID)
            }) {
            case .success(let periods):
                if periods.allSatisfy({ $0.summary.entryCount == 0 }) {
                    Text("Sin ingresos ni gastos en este periodo.").foregroundStyle(.secondary)
                } else {
                    activityChart(periods)
                }
            case .failure(let error):
                Text(error.localizedDescription).foregroundStyle(.secondary)
            }
        }
    }

    private func activityChart(_ periods: [ActivityPeriod]) -> some View {
        let labels = periods.map(activityLabel)
        let tickStride = max(1, (periods.count + 5) / 6)
        let ticks = stride(from: 0, to: periods.count, by: tickStride).map { labels[$0] }
        return Chart(periods) { period in
            let label = activityLabel(period)
            BarMark(x: .value("Periodo", label), y: .value("Euros", Double(period.summary.income) / 100), stacking: .unstacked)
                .foregroundStyle(by: .value("Tipo", "Ingresos"))
                .position(by: .value("Tipo", "Ingresos"))
            BarMark(x: .value("Periodo", label), y: .value("Euros", Double(period.summary.expenses) / 100), stacking: .unstacked)
                .foregroundStyle(by: .value("Tipo", "Gastos"))
                .position(by: .value("Tipo", "Gastos"))
        }
        .chartXScale(domain: labels)
        .chartForegroundStyleScale(["Ingresos": Color.financeGreen, "Gastos": Color.analyticsExpense])
        .chartXAxis {
            AxisMarks(values: ticks) { value in
                AxisGridLine()
                AxisValueLabel {
                    if let label = value.as(String.self) { Text(label) }
                }
            }
        }
        .chartYAxis { AxisMarks(position: .leading, values: .automatic(desiredCount: 4)) }
        .frame(height: 155)
        .accessibilityLabel("Ingresos y gastos por periodo")
    }

    private func activityLabel(_ period: ActivityPeriod) -> String {
        if grouping == .month { return analyticsDate(period.start, calendar: calendar, format: "MMM") }
        let first = calendar.component(.day, from: period.start)
        guard grouping == .week,
              let lastDate = calendar.date(byAdding: .day, value: -1, to: period.end) else { return String(first) }
        let last = calendar.component(.day, from: lastDate)
        return first == last ? String(first) : "\(first)–\(last)"
    }

    private func categories(_ summary: MonthlySummary) -> some View {
        AnalyticsCard(title: "Gastos por categoría") {
            let categories = ledger.categories.filter { summary.expensesByCategory[$0.id] != nil }.sorted {
                summary.expensesByCategory[$0.id, default: 0] > summary.expensesByCategory[$1.id, default: 0]
            }
            if categories.isEmpty {
                Text("Sin gastos en el mes seleccionado.").foregroundStyle(.secondary)
            }
            ForEach(categories) { category in
                let amount = summary.expensesByCategory[category.id, default: 0]
                let fraction = Double(amount) / Double(summary.expenses)
                Button { selectedCategory = category } label: {
                    VStack(alignment: .leading, spacing: 7) {
                        HStack {
                            CategoryLabel(category: category)
                            Spacer()
                            Text(Money.format(amount)).monospacedDigit()
                            Text(percentageText(fraction * 100) + " %").font(.caption).foregroundStyle(.secondary)
                        }.font(.subheadline)
                        ProgressView(value: fraction).tint(Color.analyticsExpense)
                    }.padding(.vertical, 5)
                }.buttonStyle(.plain)
            }
        }
    }

    private func categoryChanges(_ comparison: ActivityComparison) -> some View {
        AnalyticsCard(title: "Variación por categoría") {
            let incomeChange = comparison.current.income - comparison.previous.income
            let expenseChange = comparison.current.expenses - comparison.previous.expenses
            if let day = comparison.day, let previousDay = comparison.previousDay {
                let previous = analyticsDate(comparison.previousMonth, calendar: calendar, format: "MMM")
                Text("Hasta el día \(day) frente al \(previousDay) de \(previous)")
                    .font(.caption).foregroundStyle(.secondary)
            } else {
                Text("Frente al mes anterior").font(.caption).foregroundStyle(.secondary)
            }
            HStack {
                Text("Ingresos " + signedMoney(incomeChange)).foregroundStyle(Color.financeGreen)
                Spacer()
                Text("Gastos " + signedMoney(expenseChange)).foregroundStyle(Color.analyticsExpense)
            }.font(.subheadline.monospacedDigit())
            let differences = ledger.categories.compactMap { category -> CategoryChange? in
                let delta = comparison.current.expensesByCategory[category.id, default: 0]
                    - comparison.previous.expensesByCategory[category.id, default: 0]
                return delta == 0 ? nil : CategoryChange(category: category, change: delta)
            }.sorted { abs($0.change) > abs($1.change) }
            if let maximum = differences.first.map({ abs($0.change) }) {
                ForEach(Array(differences.prefix(5))) { item in
                    let color = item.change > 0 ? Color.analyticsExpense : .financeGreen
                    Button { selectedCategory = item.category } label: {
                        VStack(alignment: .leading, spacing: 5) {
                            HStack {
                                Text(item.category.name)
                                Spacer()
                                Text(signedMoney(item.change)).monospacedDigit().foregroundStyle(color)
                            }.font(.subheadline)
                            ProgressView(value: Double(abs(item.change)), total: Double(maximum)).tint(color)
                        }.padding(.vertical, 5)
                    }.buttonStyle(.plain)
                }
            } else {
                Text("Sin cambios de gasto por categoría.").foregroundStyle(.secondary)
            }
        }
    }

    private var savingsCard: some View {
        AnalyticsCard(title: "Evolución del ahorro") {
            switch Result(catching: { try ledger.monthlyActivity(ending: month, accountID: accountID) }) {
            case .success(let periods):
                if let latest = periods.last, latest.summary.entryCount > 0 {
                    let rate = latest.savingsRate.map { " · " + percentageText($0) + " % de los ingresos" } ?? ""
                    Text(signedMoney(latest.summary.balance) + rate).font(.subheadline.weight(.semibold))
                }
                if periods.allSatisfy({ $0.summary.entryCount == 0 }) {
                    Text("Sin movimientos para calcular el ahorro.").foregroundStyle(.secondary)
                } else {
                    Picker("Medida de ahorro", selection: $savingsAsRate) {
                        Text("Euros").tag(false)
                        Text("% de ingresos").tag(true)
                    }.pickerStyle(.segmented)
                    if savingsAsRate && periods.allSatisfy({ $0.savingsRate == nil }) {
                        Text("El porcentaje se calcula en meses con ingresos.").foregroundStyle(.secondary)
                    } else {
                        savingsChart(periods)
                    }
                }
            case .failure(let error):
                Text(error.localizedDescription).foregroundStyle(.secondary)
            }
        }
    }

    private func savingsChart(_ periods: [ActivityPeriod]) -> some View {
        Chart(periods) { period in
            if let value = savingsAsRate ? period.savingsRate : Double(period.summary.balance) / 100 {
                BarMark(x: .value("Mes", period.start, unit: .month),
                        y: .value(savingsAsRate ? "Porcentaje" : "Euros", value))
                    .foregroundStyle(value < 0 ? Color.analyticsExpense : .financeGreen)
                    .cornerRadius(4)
            }
        }
        .chartXScale(domain: periods[0].start...periods[periods.count - 1].end)
        .chartXAxis {
            AxisMarks(values: periods.map(\.start)) { value in
                AxisValueLabel {
                    if let date = value.as(Date.self) { Text(analyticsDate(date, calendar: calendar, format: "MMM")) }
                }
            }
        }
        .chartYAxis {
            AxisMarks(position: .leading, values: .automatic(desiredCount: 4)) { value in
                AxisGridLine()
                AxisValueLabel {
                    if let number = value.as(Double.self) {
                        Text(percentageText(number) + (savingsAsRate ? " %" : ""))
                    }
                }
            }
        }
        .frame(height: 136)
        .accessibilityLabel(savingsAsRate ? "Porcentaje de ahorro por mes" : "Ahorro neto por mes")
    }

    private var compositionCard: some View {
        AnalyticsCard(title: "Dónde está tu dinero") {
            Text("Saldos actuales de todas las cuentas").font(.caption).foregroundStyle(.secondary)
            switch Result(catching: { try ledger.assetComposition(at: today) }) {
            case .success(let split):
                let total = split.available + split.invested
                if split.available >= 0, split.invested >= 0, total > 0 {
                    GeometryReader { geometry in
                        HStack(spacing: 0) {
                            Color.blue.frame(width: geometry.size.width * CGFloat(Double(split.available) / Double(total)))
                            Color.purple
                        }
                        .clipShape(Capsule())
                    }
                    .frame(height: 10)
                    .accessibilityHidden(true)
                }
                Label("Disponible  " + Money.format(split.available), systemImage: "circle.fill")
                    .foregroundStyle(.blue).font(.subheadline.monospacedDigit())
                Label("Invertido  " + Money.format(split.invested), systemImage: "circle.fill")
                    .foregroundStyle(.purple).font(.subheadline.monospacedDigit())
            case .failure(let error):
                Text(error.localizedDescription).foregroundStyle(.secondary)
            }
        }
    }
}
