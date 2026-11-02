import XCTest
import FinanceCore
import FinanceSync

final class BudgetDocumentTests: XCTestCase {
    func testVersionOneWithoutIconsOrBudgetsDecodesAndRoundTripsNewFields() throws {
        let id = UUID()
        let legacy = Data("{\"version\":1,\"ledger\":{\"accounts\":[],\"entries\":[],\"categories\":[{\"id\":\"\(id)\",\"name\":\"Old\",\"kind\":\"expense\"}]}}".utf8)
        var document = try LedgerDocument(data: legacy)
        XCTAssertEqual(document.version, 1); XCTAssertTrue(document.ledger.budgets.isEmpty)
        XCTAssertNil(document.ledger.categories[0].icon); XCTAssertEqual(document.ledger.categories[0].id, id)
        document.ledger.categories[0].icon = .cart
        try document.ledger.setBudget(categoryID: id, amount: 12345, from: Date(timeIntervalSince1970: 1_800_000_000))
        XCTAssertEqual(try LedgerDocument(data: document.data()), document)
        document.ledger.budgets[0].categoryID = UUID()
        XCTAssertThrowsError(try document.data())
    }
}
