import Foundation

public enum ActivityGrouping: CaseIterable {
    case day, week, month
}

public struct ActivityPeriod: Identifiable {
    public let start: Date
    public let end: Date
    public var summary: MonthlySummary
    public var id: Date { start }
    public var savingsRate: Double? {
        guard summary.income > 0 else { return nil }
        return Double(summary.balance) / Double(summary.income) * 100
    }
}

public struct ActivityComparison {
    public let current: MonthlySummary
    public let previous: MonthlySummary
    public let previousMonth: Date
    public let day: Int?
    public let previousDay: Int?

    public var expenseChange: Double? {
        guard previous.expenses > 0 else { return nil }
        return Double(current.expenses - previous.expenses) / Double(previous.expenses) * 100
    }
}

extension Ledger {
    public func monthlyActivity(ending month: Date, count: Int = 6, accountID: UUID? = nil) throws -> [ActivityPeriod] {
        try validate()
        let calendar = self.calendar
        let last = try monthInterval(month)
        guard (1...120).contains(count),
              let first = calendar.date(byAdding: .month, value: 1 - count, to: last.start) else {
            throw FinanceError.invalid("Periodo mensual inválido.")
        }
        var periods: [ActivityPeriod] = []
        var start = first
        while start < last.end {
            let interval = try monthInterval(start)
            periods.append(ActivityPeriod(start: start, end: interval.end, summary: MonthlySummary()))
            start = interval.end
        }
        return aggregate(periods, accountID: accountID) { entry in
            guard entry.date >= first && entry.date < last.end else { return nil }
            return calendar.dateComponents([.month], from: first, to: entry.date).month
        }
    }

    public func activity(inMonth month: Date, through today: Date, group: ActivityGrouping,
                         accountID: UUID? = nil) throws -> [ActivityPeriod] {
        try validate()
        let calendar = self.calendar
        let interval = try monthInterval(month)
        let limit = min(interval.end, nextDay(after: today))
        guard limit > interval.start else { return [] }
        let stride = group == .day ? 1 : 7
        var periods: [ActivityPeriod] = []
        var start = interval.start
        while start < limit {
            let end = group == .month ? limit : min(limit, calendar.date(byAdding: .day, value: stride, to: start) ?? limit)
            periods.append(ActivityPeriod(start: start, end: end, summary: MonthlySummary()))
            start = end
        }
        return aggregate(periods, accountID: accountID) { entry in
            guard entry.date >= interval.start && entry.date < limit else { return nil }
            if group == .month { return 0 }
            return calendar.dateComponents([.day], from: interval.start, to: entry.date).day.map { $0 / stride }
        }
    }

    public func activityComparison(for month: Date, today: Date, accountID: UUID? = nil) throws -> ActivityComparison {
        try validate()
        let calendar = self.calendar
        let current = try monthInterval(month)
        guard let preceding = calendar.date(byAdding: .month, value: -1, to: current.start) else {
            throw FinanceError.invalid("Mes anterior inválido.")
        }
        let previous = try monthInterval(preceding)
        let sameMonth = calendar.isDate(month, equalTo: today, toGranularity: .month)
        let day = sameMonth ? calendar.component(.day, from: today) : nil
        let previousDay = day.map { min($0, calendar.range(of: .day, in: .month, for: preceding)?.count ?? $0) }
        let previousEnd = previousDay.flatMap { calendar.date(byAdding: .day, value: $0, to: previous.start) } ?? previous.end
        let currentEnd = day == nil ? current.end : min(current.end, nextDay(after: today))
        let values = aggregate([
            ActivityPeriod(start: previous.start, end: previousEnd, summary: MonthlySummary()),
            ActivityPeriod(start: current.start, end: currentEnd, summary: MonthlySummary())
        ], accountID: accountID) { entry in
            if entry.date >= previous.start && entry.date < previousEnd { return 0 }
            if entry.date >= current.start && entry.date < currentEnd { return 1 }
            return nil
        }
        return ActivityComparison(current: values[1].summary, previous: values[0].summary,
                                  previousMonth: preceding, day: day, previousDay: previousDay)
    }

    private func monthInterval(_ date: Date) throws -> DateInterval {
        guard let interval = calendar.dateInterval(of: .month, for: date) else {
            throw FinanceError.invalid("Mes inválido.")
        }
        return interval
    }

    private func nextDay(after date: Date) -> Date {
        calendar.dateInterval(of: .day, for: date)?.end ?? date
    }

    private func aggregate(_ periods: [ActivityPeriod], accountID: UUID?,
                           index: (Entry) -> Int?) -> [ActivityPeriod] {
        var result = periods
        // Validation bounds both entry count and individual amounts, so sums fit Int64.
        for entry in entries where accountID == nil || entry.accountID == accountID {
            guard entry.kind == .income || entry.kind == .expense,
                  let i = index(entry), result.indices.contains(i) else { continue }
            result[i].summary.entryCount += 1
            if entry.kind == .income {
                result[i].summary.income += entry.amount
            } else {
                result[i].summary.expenses += entry.amount
                if let category = entry.categoryID {
                    result[i].summary.expensesByCategory[category, default: 0] += entry.amount
                }
            }
        }
        return result
    }
}
