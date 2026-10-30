import XCTest

final class FinanzasUITests: XCTestCase {
    func testFirstAccountExpenseIncomeAndSummary() throws {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.buttons["createAccount"].waitForExistence(timeout: 15))
        app.buttons["createAccount"].tap()
        let name = app.textFields["accountName"]
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        name.tap(); name.typeText("Cuenta principal")
        let initial = app.textFields["openingBalance"]
        initial.tap(); initial.typeText("1000")
        app.buttons["saveAccount"].tap()
        XCTAssertTrue(app.staticTexts["netWorthValue"].waitForExistence(timeout: 5))

        func add(amount: String, concept: String, income: Bool) {
            app.buttons["addMovement"].tap()
            if income { app.buttons["incomeType"].tap() }
            let amountField = app.textFields["movementAmount"]
            XCTAssertTrue(amountField.waitForExistence(timeout: 5))
            amountField.tap(); amountField.typeText(amount)
            let conceptField = app.textFields["movementConcept"]
            conceptField.tap(); conceptField.typeText(concept)
            app.buttons["saveMovement"].tap()
            XCTAssertTrue(app.buttons["addMovement"].waitForExistence(timeout: 5))
        }
        add(amount: "12.50", concept: "Compra de prueba", income: false)
        add(amount: "50", concept: "Ingreso de prueba", income: true)

        let worth = app.staticTexts["netWorthValue"]
        XCTAssertTrue(worth.waitForExistence(timeout: 5))
        XCTAssertTrue(worth.label.contains("1037,50") || worth.label.contains("1.037,50"), worth.label)
        let home = XCTAttachment(screenshot: app.screenshot())
        home.name = "Inicio-iPhone"; home.lifetime = .keepAlways; self.add(home)
        app.buttons["Resumen"].tap()
        XCTAssertTrue(app.staticTexts["monthlyExpenses"].waitForExistence(timeout: 5))
        let monthFormatter = DateFormatter()
        monthFormatter.locale = Locale(identifier: "es_ES")
        monthFormatter.dateFormat = "LLLL"
        let spanishMonth = monthFormatter.string(from: Date())
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS[cd] %@", spanishMonth)).firstMatch.exists,
                      "El selector de mes debe mostrarse en español")
        XCTAssertTrue(app.staticTexts["monthlyExpenses"].label.contains("12,50"))
        XCTAssertTrue(app.staticTexts["monthlyIncome"].label.contains("50,00"))
        let summary = XCTAttachment(screenshot: app.screenshot())
        summary.name = "Resumen-iPhone"; summary.lifetime = .keepAlways; self.add(summary)
    }
}
