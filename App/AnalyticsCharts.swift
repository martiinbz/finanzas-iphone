import SwiftUI
import Charts
import FinanceCore
import UIKit

struct AnalyticsCard<Content: View>: View {
    let title: String
    @ViewBuilder var content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title).font(.headline).accessibilityAddTraits(.isHeader)
            content
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.analyticsCard, in: RoundedRectangle(cornerRadius: 18))
    }
}

extension Color {
    static let analyticsBackground = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? UIColor(red: 0.047, green: 0.094, blue: 0.125, alpha: 1) : .systemGroupedBackground
    })
    static let analyticsCard = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? UIColor(red: 0.067, green: 0.129, blue: 0.169, alpha: 1) : .secondarySystemGroupedBackground
    })
    static let analyticsExpense = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark ? UIColor(red: 1, green: 0.58, blue: 0.62, alpha: 1) : .systemRed
    })
}

func analyticsDate(_ date: Date, calendar: Calendar, format: String) -> String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "es_ES")
    formatter.calendar = calendar
    formatter.timeZone = calendar.timeZone
    formatter.dateFormat = format
    return formatter.string(from: date)
}

func signedMoney(_ amount: Int64) -> String {
    if amount == 0 { return Money.format(0) }
    return (amount > 0 ? "+" : "−") + Money.format(abs(amount))
}

func signedPercentage(_ value: Double) -> String {
    let rounded = (value * 10).rounded() / 10
    let digits = abs(rounded).formatted(.number.precision(.fractionLength(0...1)).locale(Locale(identifier: "es_ES")))
    return (rounded > 0 ? "+" : rounded < 0 ? "−" : "") + digits + " %"
}

private enum WorthRange: String, CaseIterable {
    case week = "1S", month = "1M", sixMonths = "6M", year = "1A", all = "Todo"

    var title: String {
        switch self {
        case .week: "1 semana"
        case .month: "1 mes"
        case .sixMonths: "6 meses"
        case .year: "1 año"
        case .all: "Todo el historial"
        }
    }

    func start(ledger: Ledger, today: Date) -> Date {
        let calendar = ledger.calendar
        switch self {
        case .week: return calendar.date(byAdding: .day, value: -6, to: today) ?? today
        case .month: return calendar.date(byAdding: .month, value: -1, to: today) ?? today
        case .sixMonths: return calendar.date(byAdding: .month, value: -6, to: today) ?? today
        case .year: return calendar.date(byAdding: .year, value: -1, to: today) ?? today
        case .all: return ledger.accounts.map(\.openingDate).min() ?? today
        }
    }
}

struct WorthTrendChart: View {
    let ledger: Ledger
    let today: Date
    @State private var range = WorthRange.month
    @State private var selectedDate: Date?
    private var calendar: Calendar { ledger.calendar }

    var body: some View {
        AnalyticsCard(title: "Evolución del patrimonio") {
            Picker("Periodo del patrimonio", selection: $range) {
                ForEach(WorthRange.allCases, id: \.self) { range in
                    Text(range.rawValue).accessibilityLabel(range.title).tag(range)
                }
            }.pickerStyle(.segmented)
            switch Result(catching: { try ledger.history(from: range.start(ledger: ledger, today: today), through: today, maximumPoints: 366) }) {
            case .success(let points):
                if let first = points.first, let last = points.last {
                    let delta = last.value - first.value
                    let rate = first.value > 0 ? " · " + signedPercentage(Double(delta) / Double(first.value) * 100) : ""
                    Text(signedMoney(delta) + rate)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(delta < 0 ? Color.analyticsExpense : .financeGreen)
                    let selection = selectedDate.flatMap { date in points.min { abs($0.date.timeIntervalSince(date)) < abs($1.date.timeIntervalSince(date)) } }
                    if let selection {
                        Text(analyticsDate(selection.date, calendar: calendar, format: "d MMM yyyy") + " · " + Money.format(selection.value))
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    Chart {
                        ForEach(points) { point in
                            LineMark(x: .value("Fecha", point.date), y: .value("Euros", Double(point.value) / 100))
                                .foregroundStyle(Color.financeGreen)
                            if points.count == 1 {
                                PointMark(x: .value("Fecha", point.date), y: .value("Euros", Double(point.value) / 100))
                                    .foregroundStyle(Color.financeGreen)
                            }
                        }
                        if let selection {
                            RuleMark(x: .value("Fecha seleccionada", selection.date)).foregroundStyle(.secondary.opacity(0.35))
                            PointMark(x: .value("Fecha", selection.date), y: .value("Euros", Double(selection.value) / 100))
                                .foregroundStyle(Color.financeGreen)
                        }
                    }
                    .chartXSelection(value: $selectedDate)
                    .chartYAxis { AxisMarks(position: .leading, values: .automatic(desiredCount: 4)) }
                    .chartXAxis { AxisMarks(values: .automatic(desiredCount: 4)) }
                    .chartYScale(domain: .automatic(includesZero: false))
                    .frame(height: 155)
                    .accessibilityLabel("Evolución del patrimonio")
                    .onChange(of: range) { _, _ in selectedDate = nil }
                } else {
                    Text("Todavía no hay historial para este periodo.").foregroundStyle(.secondary)
                }
            case .failure(let error):
                Text(error.localizedDescription).foregroundStyle(.secondary)
            }
        }
    }
}

struct MonthlyExpenseChart: View {
    let ledger: Ledger
    let today: Date
    @State private var selectedDate: Date?
    private var calendar: Calendar { ledger.calendar }

    var body: some View {
        AnalyticsCard(title: "Gasto por mes") {
            switch Result(catching: {
                (try ledger.monthlyActivity(ending: today), try ledger.activityComparison(for: today, today: today))
            }) {
            case .success(let (months, comparison)):
                let selected = selectedDate.flatMap { date in months.first { $0.start <= date && date < $0.end } } ?? months.last
                if let selected {
                    HStack(alignment: .firstTextBaseline) {
                        Text(Money.format(selected.summary.expenses)).font(.title2.bold()).monospacedDigit()
                        Text(analyticsDate(selected.start, calendar: calendar, format: "LLLL yyyy").capitalized)
                            .font(.caption).foregroundStyle(.secondary)
                    }
                }
                Chart(months) { month in
                    BarMark(x: .value("Mes", month.start, unit: .month), y: .value("Euros", Double(month.summary.expenses) / 100))
                        .foregroundStyle(Color.analyticsExpense.opacity(month.id == selected?.id ? 1 : 0.45))
                        .cornerRadius(4)
                }
                .chartXSelection(value: $selectedDate)
                .chartXAxis {
                    AxisMarks(values: months.map(\.start)) { value in
                        AxisValueLabel {
                            if let date = value.as(Date.self) { Text(analyticsDate(date, calendar: calendar, format: "MMM")) }
                        }
                    }
                }
                .chartYAxis { AxisMarks(position: .leading, values: .automatic(desiredCount: 4)) }
                .frame(height: 145)
                .accessibilityLabel("Gasto total por mes")
                if let day = comparison.day, let previousDay = comparison.previousDay,
                   comparison.current.expenses > 0 || comparison.previous.expenses > 0 {
                    let change = comparison.expenseChange.map(signedPercentage) ??
                        signedMoney(comparison.current.expenses - comparison.previous.expenses)
                    let previous = analyticsDate(comparison.previousMonth, calendar: calendar, format: "MMM")
                    Text("\(change) hasta el día \(day) frente al \(previousDay) de \(previous)")
                        .font(.caption).foregroundStyle(.secondary)
                }
            case .failure(let error):
                Text(error.localizedDescription).foregroundStyle(.secondary)
            }
        }
    }
}
