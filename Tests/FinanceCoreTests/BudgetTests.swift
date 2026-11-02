import XCTest
@testable import FinanceCore

final class BudgetTests: XCTestCase {
    func date(_ year: Int = 2026, _ month: Int, _ day: Int = 1, zone: String = "Europe/Madrid") -> Date {
        var calendar = Calendar(identifier: .gregorian); calendar.timeZone = TimeZone(identifier: zone)!
        return calendar.date(from: DateComponents(year: year, month: month, day: day))!
    }
    func fixture() -> Ledger { Ledger(timeZoneIdentifier: "Europe/Madrid") }
    func testIconsHaveStableSymbolsAndLegacyFallback() throws {
        let id = UUID()
        let data = Data("{\"id\":\"\(id)\",\"name\":\"Old\",\"kind\":\"expense\"}".utf8)
        let old = try JSONDecoder().decode(Category.self, from: data)
        XCTAssertEqual(old.id, id); XCTAssertNil(old.icon); XCTAssertEqual(old.resolvedIcon, .tag)
        XCTAssertTrue(CategoryIcon.allCases.count >= 20)
        XCTAssertEqual(Set(CategoryIcon.allCases.map(\.rawValue)).count, CategoryIcon.allCases.count)
        XCTAssertTrue(CategoryIcon.allCases.contains { $0.rawValue == "fork.knife" })
        XCTAssertTrue(CategoryIcon.allCases.contains { $0.rawValue == "cup.and.saucer" })
        XCTAssertTrue(Category.defaults.allSatisfy { $0.icon != nil })
        XCTAssertEqual(Category.defaults.first?.id.uuidString, "00000000-0000-0000-0000-000000000001")
        for icon in CategoryIcon.allCases {
            XCTAssertEqual(icon.id, icon.rawValue)
            XCTAssertEqual(try JSONDecoder().decode(CategoryIcon.self, from: JSONEncoder().encode(icon)), icon)
        }
    }
    func testRecurringBudgetCrossesYearAndPreservesEarlierMonths() throws {
        var ledger = fixture(); let id = ledger.categories[0].id
        try ledger.setBudget(categoryID: id, amount: 100_00, from: date(2026, 12, 19))
        XCTAssertEqual(ledger.budgets[0].month, date(2026, 12))
        XCTAssertNil(try ledger.budgetAmount(categoryID: id, at: date(2026, 11)))
        XCTAssertEqual(try ledger.budgetAmount(categoryID: id, at: date(2027, 1)), 100_00)
        try ledger.setBudget(categoryID: id, amount: 200_00, from: date(2027, 1, 20))
        let ruleID = ledger.budgets.last!.id
        try ledger.setBudget(categoryID: id, amount: 300_00, from: date(2027, 1, 29))
        XCTAssertEqual(ledger.budgets.count, 2); XCTAssertEqual(ledger.budgets.last?.id, ruleID)
        XCTAssertEqual(try ledger.budgetAmount(categoryID: id, at: date(2026, 12)), 100_00)
        XCTAssertEqual(try ledger.budgetAmount(categoryID: id, at: date(2027, 2)), 300_00)
        try ledger.setBudget(categoryID: id, amount: nil, from: date(2027, 2))
        XCTAssertNil(try ledger.budgetAmount(categoryID: id, at: date(2028, 1)))
        XCTAssertEqual(try ledger.budgetAmount(categoryID: id, at: date(2027, 1)), 300_00)
    }
    func testProgressCountsOnlyMonthlyExpensesAndDoesNotRollOver() throws {
        var ledger = fixture(); let expense = ledger.categories[0]; let income = ledger.categories.first { $0.kind == .income }!
        let bank = Account(name: "Bank", type: .bank, openingDate: date(2026, 1), initialBalance: 0)
        let cash = Account(name: "Cash", type: .cash, openingDate: date(2026, 1), initialBalance: 0)
        try ledger.upsert(bank); try ledger.upsert(cash)
        try ledger.setBudget(categoryID: expense.id, amount: 100, from: date(2026, 1))
        for entry in [
            Entry(kind: .expense, amount: 150, accountID: bank.id, categoryID: expense.id, date: date(2026, 2), concept: "Over"),
            Entry(kind: .expense, amount: 20, accountID: bank.id, categoryID: expense.id, date: date(2026, 1, 31), concept: "Before"),
            Entry(kind: .expense, amount: 80, accountID: bank.id, categoryID: expense.id, date: date(2026, 3), concept: "After"),
            Entry(kind: .income, amount: 500, accountID: bank.id, categoryID: income.id, date: date(2026, 2), concept: "Income"),
            Entry(kind: .transfer, amount: 500, accountID: bank.id, destinationAccountID: cash.id, date: date(2026, 2), concept: "Transfer"),
            Entry(kind: .valuation, amount: 999, accountID: bank.id, date: date(2026, 2), concept: "Value")
        ] { try ledger.upsert(entry) }
        let progress = try ledger.budgetProgress(month: date(2026, 2, 12))
        XCTAssertEqual(progress.count, ledger.categories.filter { $0.kind == .expense }.count)
        let row = try XCTUnwrap(progress.first { $0.categoryID == expense.id })
        XCTAssertEqual(row.spent, 150); XCTAssertEqual(row.limit, 100); XCTAssertEqual(row.percentage, 150); XCTAssertEqual(row.remaining, -50)
        let empty = try XCTUnwrap(progress.first { $0.categoryID != expense.id })
        XCTAssertEqual(empty.spent, 0); XCTAssertNil(empty.limit); XCTAssertNil(empty.percentage); XCTAssertNil(empty.remaining)
        XCTAssertEqual(try ledger.budgetProgress(month: date(2026, 3)).first?.remaining, 20)
    }
    func testBudgetValidationAndMutationsAreAtomic() throws {
        var ledger = fixture(); let id = ledger.categories[0].id
        try ledger.setBudget(categoryID: id, amount: Money.maximum, from: date(2026, 1))
        let original = ledger
        for amount in [Int64.min, -1, 0, Money.maximum + 1] {
            XCTAssertThrowsError(try ledger.setBudget(categoryID: id, amount: amount, from: date(2026, 1)))
            XCTAssertEqual(ledger, original)
        }
        for invalidID in [UUID(), ledger.categories.first { $0.kind == .income }!.id] {
            XCTAssertThrowsError(try ledger.setBudget(categoryID: invalidID, amount: 1, from: date(2026, 1)))
            XCTAssertThrowsError(try ledger.budgetAmount(categoryID: invalidID, at: date(2026, 1)))
        }
        let badDates = [Date(timeIntervalSince1970: .nan), Date(timeIntervalSince1970: .infinity), Date(timeIntervalSince1970: 100_000_000_001)]
        for invalidDate in badDates {
            XCTAssertThrowsError(try ledger.setBudget(categoryID: id, amount: 1, from: invalidDate))
            XCTAssertThrowsError(try ledger.budgetAmount(categoryID: id, at: invalidDate))
            XCTAssertThrowsError(try ledger.budgetProgress(month: invalidDate))
        }
        XCTAssertEqual(ledger, original)
        var invalid = original; invalid.budgets.append(invalid.budgets[0]); XCTAssertThrowsError(try invalid.validate())
        invalid.budgets[1].id = UUID(); XCTAssertThrowsError(try invalid.validate())
        invalid.budgets[1].month = date(2026, 2); invalid.budgets[1].id = invalid.budgets[0].id; XCTAssertThrowsError(try invalid.validate())
        invalid = original; invalid.budgets[0].month = date(2026, 1, 2); XCTAssertThrowsError(try invalid.validate())
        invalid = original; invalid.budgets[0].categoryID = UUID(); XCTAssertThrowsError(try invalid.validate())
        invalid = original; invalid.budgets[0].amount = 0; XCTAssertThrowsError(try invalid.validate())
        invalid = original; invalid.accounts = [Account(name: "Bad", type: .bank, openingDate: date(2026, 1), initialBalance: Int64.min)]
        XCTAssertThrowsError(try invalid.budgetProgress(month: date(2026, 1)))
        XCTAssertThrowsError(try invalid.budgetAmount(categoryID: id, at: date(2026, 1)))
        let before = invalid; XCTAssertThrowsError(try invalid.setBudget(categoryID: id, amount: 1, from: date(2026, 2))); XCTAssertEqual(invalid, before)
    }
    func testDeleteUnusedCategoryRemovesRulesButUsedCategoryIsProtected() throws {
        var ledger = fixture(); let category = ledger.categories[0]
        try ledger.setBudget(categoryID: category.id, amount: 10, from: date(2026, 1))
        let bank = Account(name: "Bank", type: .bank, openingDate: date(2026, 1), initialBalance: 0)
        try ledger.upsert(bank)
        let entry = Entry(kind: .expense, amount: 1, accountID: bank.id, categoryID: category.id, date: date(2026, 1), concept: "Used")
        try ledger.upsert(entry); let before = ledger
        XCTAssertThrowsError(try ledger.deleteCategory(category.id)); XCTAssertEqual(ledger, before)
        try ledger.deleteEntry(entry.id); try ledger.deleteCategory(category.id)
        XCTAssertTrue(ledger.budgets.isEmpty); XCTAssertFalse(ledger.categories.contains { $0.id == category.id })
    }
    func testRuleLimitAndPersistedCalendarNormalization() throws {
        var ledger = fixture(); let id = ledger.categories[0].id
        let instant = date(2026, 2).addingTimeInterval(-1800)
        try ledger.setBudget(categoryID: id, amount: 1, from: instant)
        XCTAssertEqual(ledger.budgets[0].month, date(2026, 1))
        ledger.budgets = (0..<10_001).map { CategoryBudget(categoryID: id, month: ledger.calendar.date(byAdding: .month, value: $0, to: date(2026, 1))!, amount: 1) }
        XCTAssertThrowsError(try ledger.validate())
        ledger.budgets.removeLast(); XCTAssertNoThrow(try ledger.validate())
    }
}
