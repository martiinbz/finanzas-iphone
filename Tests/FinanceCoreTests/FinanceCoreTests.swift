import XCTest
@testable import FinanceCore

final class FinanceCoreTests: XCTestCase {
    var cal: Calendar { var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(secondsFromGMT: 0)!; return c }
    func day(_ day: Int, month: Int = 1) -> Date { cal.date(from: DateComponents(year: 2026, month: month, day: day))! }
    func fixture() throws -> (Ledger, Account, Account) {
        var ledger = Ledger()
        let bank = Account(name: "Banco", type: .bank, openingDate: day(1), initialBalance: 100_00)
        let cash = Account(name: "Efectivo", type: .cash, openingDate: day(1), initialBalance: 0)
        try ledger.upsert(bank); try ledger.upsert(cash)
        return (ledger, bank, cash)
    }
    func testSpanishAmountsAndBounds() throws {
        XCTAssertEqual(try Money.parse("1.234,56"), 123456)
        XCTAssertEqual(try Money.parse("12,5"), 1250)
        XCTAssertEqual(try Money.parse(" 12.50 "), 1250)
        for value in ["", "0", "-1", "1,234", "NaN", "1.2.3", "99999999999999999999999"] { XCTAssertThrowsError(try Money.parse(value), value) }
    }
    func testIncomeExpenseAndTransferAreComputedTogether() throws {
        var (ledger, bank, cash) = try fixture()
        let expense = ledger.categories.first { $0.kind == .expense }!
        let income = ledger.categories.first { $0.kind == .income }!
        try ledger.upsert(Entry(kind: .income, amount: 50_00, accountID: bank.id, categoryID: income.id, date: day(2), concept: "Sueldo"))
        try ledger.upsert(Entry(kind: .expense, amount: 20_00, accountID: bank.id, categoryID: expense.id, date: day(3), concept: "Compra"))
        try ledger.upsert(Entry(kind: .transfer, amount: 10_00, accountID: bank.id, destinationAccountID: cash.id, date: day(4), concept: "Retirada"))
        XCTAssertEqual(try ledger.balance(accountID: bank.id, at: day(4), calendar: cal), 120_00)
        XCTAssertEqual(try ledger.netWorth(at: day(4), calendar: cal), 130_00)
        let summary = try ledger.summary(month: day(10), calendar: cal)
        XCTAssertEqual(summary.income, 50_00); XCTAssertEqual(summary.expenses, 20_00)
        XCTAssertEqual(summary.expensesByCategory[expense.id], 20_00)
    }
    func testValuationOverridesEarlierBackdatedEntriesAndRunsAtEndOfDay() throws {
        var (ledger, bank, _) = try fixture(); bank.type = .investment; try ledger.upsert(bank)
        let category = ledger.categories.first { $0.kind == .income }!
        try ledger.upsert(Entry(kind: .valuation, amount: 200_00, accountID: bank.id, date: day(10), concept: "Valor"))
        var entry = Entry(kind: .income, amount: 30_00, accountID: bank.id, categoryID: category.id, date: day(10), concept: "Ingreso")
        try ledger.upsert(entry)
        XCTAssertEqual(try ledger.balance(accountID: bank.id, at: day(10), calendar: cal), 200_00)
        entry.amount = 40_00; entry.date = day(5); try ledger.upsert(entry)
        XCTAssertEqual(try ledger.balance(accountID: bank.id, at: day(6), calendar: cal), 140_00)
        XCTAssertEqual(try ledger.balance(accountID: bank.id, at: day(11), calendar: cal), 200_00)
        entry.date = day(11); try ledger.upsert(entry)
        XCTAssertEqual(try ledger.balance(accountID: bank.id, at: day(11), calendar: cal), 240_00)
        try ledger.deleteEntry(entry.id)
        XCTAssertEqual(try ledger.balance(accountID: bank.id, at: day(11), calendar: cal), 200_00)
    }
    func testArchiveRetainsWorthAndHistoryStartsAtFirstOpening() throws {
        var (ledger, bank, _) = try fixture(); bank.isArchived = true; try ledger.upsert(bank)
        XCTAssertEqual(try ledger.netWorth(at: day(4), calendar: cal), 100_00)
        let history = try ledger.history(from: day(1, month: 12).addingTimeInterval(-366*86400), through: day(3), calendar: cal)
        XCTAssertEqual(history.count, 3); XCTAssertEqual(history.first?.value, 100_00)
    }
    func testMonthBoundariesAndNegativeBalance() throws {
        var (ledger, bank, _) = try fixture(); let category = ledger.categories.first { $0.kind == .expense }!
        try ledger.upsert(Entry(kind: .expense, amount: 150_00, accountID: bank.id, categoryID: category.id, date: day(31), concept: "Fin"))
        try ledger.upsert(Entry(kind: .expense, amount: 10_00, accountID: bank.id, categoryID: category.id, date: day(1, month: 2), concept: "Inicio"))
        XCTAssertEqual(try ledger.summary(month: day(1), calendar: cal).expenses, 150_00)
        XCTAssertEqual(try ledger.summary(month: day(1, month: 2), calendar: cal).expenses, 10_00)
        XCTAssertEqual(try ledger.balance(accountID: bank.id, at: day(1, month: 2), calendar: cal), -60_00)
    }
    func testInvalidMutationLeavesLedgerIntactAndUsedReferencesCannotBeDeleted() throws {
        var (ledger, bank, _) = try fixture(); let category = ledger.categories.first { $0.kind == .expense }!
        XCTAssertThrowsError(try ledger.upsert(Entry(kind: .expense, amount: 1, accountID: UUID(), categoryID: category.id, date: day(2), concept: "No")))
        XCTAssertThrowsError(try ledger.upsert(Entry(kind: .expense, amount: 1, accountID: bank.id, categoryID: category.id, date: day(1).addingTimeInterval(-86400), concept: "No")))
        XCTAssertTrue(ledger.entries.isEmpty)
        try ledger.upsert(Entry(kind: .expense, amount: 1, accountID: bank.id, categoryID: category.id, date: day(2), concept: "Sí"))
        XCTAssertThrowsError(try ledger.deleteCategory(category.id)); XCTAssertThrowsError(try ledger.deleteAccount(bank.id))
    }
    func testPersistenceRestoreValidationAndWriteRollback() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: folder) }
        let url = folder.appendingPathComponent("ledger.json"); let store = try FinanceStore(url: url)
        let account = Account(name: "A", type: .bank, openingDate: day(1), initialBalance: 5)
        try store.transaction { try $0.upsert(account) }
        XCTAssertEqual(try FinanceStore(url: url).ledger.accounts.count, 1)
        let backup = try store.backupData()
        XCTAssertThrowsError(try store.restore(Data("{}".utf8)))
        XCTAssertEqual(store.ledger.accounts.count, 1)
        try store.restore(backup)
        var object = try XCTUnwrap(JSONSerialization.jsonObject(with: backup) as? [String: Any])
        object["version"] = 999
        XCTAssertThrowsError(try store.restore(JSONSerialization.data(withJSONObject: object)))
        object["version"] = 1
        var graph = try XCTUnwrap(object["ledger"] as? [String: Any]); graph["accounts"] = [graph["accounts"] as! [Any]].flatMap { $0 } + (graph["accounts"] as! [Any]); object["ledger"] = graph
        XCTAssertThrowsError(try store.restore(JSONSerialization.data(withJSONObject: object)))
        try FileManager.default.removeItem(at: url)
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        XCTAssertThrowsError(try store.transaction { $0.accounts.removeAll() })
        XCTAssertEqual(store.ledger.accounts.count, 1)
    }
    func testCorruptFileIsReportedAndCSVNeutralizesFormulas() throws {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: url) }
        try Data("broken".utf8).write(to: url)
        XCTAssertThrowsError(try FinanceStore(url: url))
        try FileManager.default.removeItem(at: url)
        let store = try FinanceStore(url: url)
        try store.transaction { ledger in
            let account = Account(name: "Banco", type: .bank, openingDate: self.day(1), initialBalance: 0)
            try ledger.upsert(account)
            try ledger.upsert(Entry(kind: .income, amount: 1, accountID: account.id, categoryID: ledger.categories.first { $0.kind == .income }!.id, date: self.day(2), concept: "=SUM(1,2)", note: "Dijo \"hola\""))
        }
        let csv = try store.csv()
        XCTAssertTrue(csv.contains("'=SUM(1,2)")); XCTAssertTrue(csv.contains("Dijo \"\"hola\"\""))
    }
}

extension FinanceCoreTests {
    func testValuationSupportsZeroAndSignedBalancesWithoutIncome() throws {
        var (ledger, bank, _) = try fixture()
        var value = Entry(kind: .valuation, amount: 0, accountID: bank.id, date: day(2), concept: "Cierre")
        try ledger.upsert(value)
        XCTAssertEqual(try ledger.balance(accountID: bank.id, at: day(2), calendar: cal), 0)
        value.amount = -20_00; try ledger.upsert(value)
        XCTAssertEqual(try ledger.balance(accountID: bank.id, at: day(2), calendar: cal), -20_00)
        XCTAssertEqual(try ledger.summary(month: day(2), calendar: cal).income, 0)
        value.id = UUID()
        XCTAssertThrowsError(try ledger.upsert(value))
        XCTAssertEqual(ledger.entries.count, 1)
    }
    func testAccountChangesAndTransferValidationAreTransactional() throws {
        var (ledger, bank, cash) = try fixture()
        let entry = Entry(kind: .transfer, amount: 10, accountID: bank.id, destinationAccountID: cash.id, date: day(2), concept: "Traslado")
        try ledger.upsert(entry)
        bank.openingDate = day(3)
        XCTAssertThrowsError(try ledger.upsert(bank))
        XCTAssertEqual(ledger.accounts.first { $0.id == bank.id }?.openingDate, day(1))
        var invalid = entry; invalid.destinationAccountID = bank.id
        XCTAssertThrowsError(try ledger.upsert(invalid))
        invalid = entry; invalid.amount = 0
        XCTAssertThrowsError(try ledger.upsert(invalid))
        invalid.amount = Money.maximum + 1
        XCTAssertThrowsError(try ledger.upsert(invalid))
        XCTAssertEqual(try ledger.netWorth(at: day(2), calendar: cal), 100_00)
    }
    func testCustomCategoriesCanRenameAndDeleteOnlyWhenUnused() throws {
        var (ledger, bank, _) = try fixture()
        var category = Category(name: "Personal", kind: .expense)
        try ledger.upsert(category)
        category.name = "Personal nuevo"; try ledger.upsert(category)
        XCTAssertEqual(ledger.categories.last?.name, "Personal nuevo")
        let entry = Entry(kind: .expense, amount: 10, accountID: bank.id, categoryID: category.id, date: day(2), concept: "Compra")
        try ledger.upsert(entry)
        category.kind = .income
        XCTAssertThrowsError(try ledger.upsert(category))
        try ledger.deleteEntry(entry.id); try ledger.deleteCategory(category.id)
        XCTAssertFalse(ledger.categories.contains { $0.id == category.id })
    }
    func testRestoreOrphanReferenceAndFailedWritePreserveOriginal() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: folder) }
        let url = folder.appendingPathComponent("ledger.json"); let store = try FinanceStore(url: url)
        let (ledger, _, _) = try fixture()
        try store.transaction { $0 = ledger }
        let backup = try store.backupData()
        var object = try XCTUnwrap(JSONSerialization.jsonObject(with: backup) as? [String: Any])
        var graph = try XCTUnwrap(object["ledger"] as? [String: Any])
        let formatter = ISO8601DateFormatter()
        let orphan: [String: Any] = ["id": UUID().uuidString, "kind": "income", "amount": 1, "accountID": UUID().uuidString, "categoryID": ledger.categories.first { $0.kind == .income }!.id.uuidString, "date": formatter.string(from: day(2)), "concept": "No", "note": ""]
        graph["entries"] = [orphan]
        object["ledger"] = graph
        XCTAssertThrowsError(try store.restore(JSONSerialization.data(withJSONObject: object)))
        XCTAssertEqual(store.ledger, ledger)
        try FileManager.default.removeItem(at: url)
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        XCTAssertThrowsError(try store.restore(backup))
        XCTAssertEqual(store.ledger, ledger)
    }
    func testCalendarMonthUsesDeviceTimezoneAndHistoryCarriesForward() throws {
        var timezoneCalendar = cal; timezoneCalendar.timeZone = TimeZone(secondsFromGMT: 2 * 3600)!
        var (ledger, bank, _) = try fixture()
        let atBoundary = day(31).addingTimeInterval(23 * 3600)
        let category = ledger.categories.first { $0.kind == .income }!
        try ledger.upsert(Entry(kind: .income, amount: 10, accountID: bank.id, categoryID: category.id, date: atBoundary, concept: "Zona horaria"))
        XCTAssertEqual(try ledger.summary(month: day(15), calendar: timezoneCalendar).income, 0)
        XCTAssertEqual(try ledger.summary(month: day(15, month: 2), calendar: timezoneCalendar).income, 10)
        let points = try ledger.history(from: day(1, month: 2), through: day(3, month: 2), calendar: timezoneCalendar)
        XCTAssertEqual(points.map(\.value), [100_10, 100_10, 100_10])
    }
}

extension FinanceCoreTests {
    func testChangingDeviceTimezoneDoesNotCorruptStoredCalendarDays() throws {
        let originalZone = NSTimeZone.default
        NSTimeZone.default = TimeZone(secondsFromGMT: 0)!
        defer { NSTimeZone.default = originalZone }
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: folder) }
        let url = folder.appendingPathComponent("ledger.json")
        let store = try FinanceStore(url: url)
        try store.transaction { ledger in
            let account = Account(name: "Inversión", type: .investment, openingDate: self.day(1), initialBalance: 0)
            try ledger.upsert(account)
            try ledger.upsert(Entry(kind: .valuation, amount: 100, accountID: account.id, date: self.day(1).addingTimeInterval(23.5 * 3600), concept: "Primera"))
            try ledger.upsert(Entry(kind: .valuation, amount: 200, accountID: account.id, date: self.day(2).addingTimeInterval(0.5 * 3600), concept: "Segunda"))
        }
        let backup = try store.backupData()
        NSTimeZone.default = TimeZone(identifier: "Europe/Madrid")!
        let reopened = try FinanceStore(url: url)
        XCTAssertEqual(try reopened.ledger.netWorth(at: day(1)), 100)
        XCTAssertNoThrow(try reopened.restore(backup))
        XCTAssertEqual(reopened.ledger, store.ledger)
    }
    func testOversizedEncodedBackupNeverReplacesPersistedLedger() throws {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: folder) }
        let url = folder.appendingPathComponent("ledger.json")
        let store = try FinanceStore(url: url)
        let (original, bank, _) = try fixture()
        try store.transaction { $0 = original }
        let categoryID = original.categories.first { $0.kind == .income }!.id
        let entries: [Entry] = (0..<5_000).map { _ in Entry(kind: .income, amount: 1, accountID: bank.id, categoryID: categoryID, date: day(2), concept: "Entrada", note: String(repeating: "x", count: 5_000)) }
        var rejected = false
        do { try store.transaction { $0.entries = entries } } catch { rejected = true }
        XCTAssertTrue(rejected)
        guard rejected else { return }
        XCTAssertEqual(store.ledger, original)
        XCTAssertEqual(try FinanceStore(url: url).ledger, original)
    }
    func testCalculationsRejectRawInvalidGraphsBeforeArithmetic() throws {
        let account = Account(name: "Inválida", type: .bank, openingDate: day(1), initialBalance: Int64.min)
        let ledger = Ledger(accounts: [account])
        XCTAssertThrowsError(try ledger.balance(accountID: account.id, at: day(2)))
        XCTAssertThrowsError(try ledger.netWorth(at: day(2)))
        XCTAssertThrowsError(try ledger.summary(month: day(2)))
    }
}


extension FinanceCoreTests {
    func testValuationAdjustmentSeparatesInvestmentChangeFromContributions() throws {
        var (ledger, bank, cash) = try fixture()
        bank.type = .investment; try ledger.upsert(bank)
        var transfer = Entry(kind: .transfer, amount: 50_00, accountID: cash.id, destinationAccountID: bank.id, date: day(2), concept: "Aportación")
        try ledger.upsert(transfer)
        let valuation = Entry(kind: .valuation, amount: 160_00, accountID: bank.id, date: day(3), concept: "Valor")
        try ledger.upsert(valuation)
        XCTAssertEqual(try ledger.valuationAdjustment(entryID: valuation.id), 10_00)
        transfer.amount = 60_00; try ledger.upsert(transfer)
        XCTAssertEqual(try ledger.valuationAdjustment(entryID: valuation.id), 0)
        XCTAssertThrowsError(try ledger.valuationAdjustment(entryID: transfer.id))
    }
}
