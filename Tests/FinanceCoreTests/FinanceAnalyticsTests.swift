import XCTest
@testable import FinanceCore

final class FinanceAnalyticsTests: XCTestCase {
    func testFullMonthColumnsAndLikeForLikeComparisonAreSeparate() throws {
        let ledger = try example()
        let values = try ledger.monthlyActivity(ending: date(11, 13), count: 2)
        XCTAssertEqual(values.map(\.summary.expenses), [62_000, 26_000])
        let comparison = try ledger.activityComparison(for: date(11, 13), today: date(11, 13))
        XCTAssertEqual(comparison.current.expenses, 26_000)
        XCTAssertEqual(comparison.previous.expenses, 24_000)
        XCTAssertEqual(comparison.day, 13)
        XCTAssertEqual(comparison.current.expensesByCategory.values.reduce(0, +), 26_000)
    }

    func testActivityBucketsRespectAccountAndIgnoreInternalMoves() throws {
        let ledger = try example()
        let totals = try ledger.activity(inMonth: date(11, 13), through: date(11, 13), group: .week,
                                         accountID: ledger.accounts[0].id)
        XCTAssertEqual(totals.map(\.summary.expenses), [0, 20_000])
        XCTAssertEqual(totals.map(\.summary.income), [50_000, 0])
        let split = try ledger.assetComposition(at: date(11, 13))
        XCTAssertEqual(split.available, 119_000)
        XCTAssertEqual(split.invested, 91_000)
    }

    func testSampledHistoryMatchesClosingBalancesAcrossTransfersAndValuations() throws {
        let ledger = try example()
        let end = date(11, 13)
        let points = try ledger.history(from: date(10, 1), through: end, maximumPoints: 8)
        XCTAssertLessThanOrEqual(points.count, 8)
        XCTAssertEqual(points.first?.date, ledger.calendar.startOfDay(for: date(10, 1)))
        XCTAssertEqual(points.last?.date, ledger.calendar.startOfDay(for: end))
        for point in points {
            XCTAssertEqual(point.value, try ledger.netWorth(at: point.date))
        }
    }

    private func date(_ month: Int, _ day: Int) -> Date {
        Calendar(identifier: .gregorian).date(from: DateComponents(timeZone: TimeZone(secondsFromGMT: 0),
            year: 2026, month: month, day: day, hour: 12))!
    }

    private func example() throws -> Ledger {
        let bank = Account(name: "Banco", type: .bank, openingDate: date(10, 1), initialBalance: 155_000)
        let investment = Account(name: "Cartera", type: .investment, openingDate: date(10, 1), initialBalance: 90_000)
        var ledger = Ledger(accounts: [bank, investment], timeZoneIdentifier: "GMT")
        let food = try XCTUnwrap(ledger.categories.first { $0.kind == .expense })
        let salary = try XCTUnwrap(ledger.categories.first { $0.kind == .income })
        for (m, d, value, account) in [(10, 8, 24_000, bank), (10, 25, 38_000, bank),
                                       (11, 13, 20_000, bank), (11, 13, 6_000, investment)] {
            try ledger.upsert(Entry(kind: .expense, amount: Int64(value), accountID: account.id,
                                    categoryID: food.id, date: date(m, d), concept: "Compra"))
        }
        try ledger.upsert(Entry(kind: .income, amount: 50_000, accountID: bank.id,
                                categoryID: salary.id, date: date(11, 1), concept: "Ingreso"))
        try ledger.upsert(Entry(kind: .transfer, amount: 4_000, accountID: bank.id, destinationAccountID: investment.id,
                                date: date(11, 8), concept: "Traspaso"))
        try ledger.upsert(Entry(kind: .valuation, amount: 97_000, accountID: investment.id,
                                date: date(11, 9), concept: "Valoración"))
        return ledger
    }
}
