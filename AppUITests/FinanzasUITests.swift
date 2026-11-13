import XCTest

final class FinanzasUITests: XCTestCase {
    override func setUp() {
        super.setUp()
        continueAfterFailure = false
    }

    private func launchFixture(routeTesting: Bool = false, intentTesting: Bool = false) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-UITesting"]
        app.launchEnvironment["FINANZAS_UI_TESTING"] = "1"
        if routeTesting { app.launchEnvironment["FINANZAS_UI_TEST_ROUTE"] = "1" }
        if intentTesting { app.launchEnvironment["FINANZAS_UI_TEST_PREFILLED_INTENT"] = "1" }
        app.launch()
        return app
    }

    private func signIn(_ app: XCUIApplication, email: String = "test-a@example.invalid") {
        let emailField = app.textFields["authEmail"]
        XCTAssertTrue(emailField.waitForExistence(timeout: 15))
        emailField.tap(); emailField.typeText(email)
        let password = app.secureTextFields["authPassword"]
        password.tap(); password.typeText("UITest-password-123")
        app.buttons["authSubmit"].tap()
        XCTAssertTrue(app.buttons["addMovement"].waitForExistence(timeout: 15))
    }

    func testFirstAccountExpenseIncomeAndSummary() throws {
        let app = launchFixture()
        XCTAssertFalse(app.buttons["addMovement"].exists, "No financial screens before sign-in")
        let login = XCTAttachment(screenshot: app.screenshot())
        login.name = "Acceso-iPhone"; login.lifetime = .keepAlways; self.add(login)
        signIn(app)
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
        XCTAssertTrue(app.staticTexts["Ingresos y gastos"].exists)
        let composition = app.staticTexts["Dónde está tu dinero"]
        for _ in 0..<6 {
            if composition.isHittable { break }
            app.swipeUp()
        }
        XCTAssertTrue(composition.isHittable)
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label CONTAINS %@", "Disponible")).firstMatch.exists)
        capture(app, "Resumen-ahorro-y-patrimonio")
    }

    func testSwitchingUsersKeepsFinancialDataPrivate() throws {
        let app = launchFixture()
        signIn(app)
        app.buttons["createAccount"].tap()
        let name = app.textFields["accountName"]
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        name.tap(); name.typeText("Cuenta privada de A")
        let balance = app.textFields["openingBalance"]
        balance.tap(); balance.typeText("1234")
        app.buttons["saveAccount"].tap()
        XCTAssertTrue(app.staticTexts["netWorthValue"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["netWorthValue"].label.contains("1234"))

        app.buttons["Ajustes"].tap()
        let logout = app.buttons["signOutButton"]
        XCTAssertTrue(logout.waitForExistence(timeout: 5))
        if !logout.isHittable { app.swipeUp() }
        logout.tap()
        let preserve = app.buttons["preservePendingSignOut"]
        if preserve.waitForExistence(timeout: 2) { preserve.tap() }
        XCTAssertTrue(app.textFields["authEmail"].waitForExistence(timeout: 10))
        XCTAssertFalse(app.staticTexts["netWorthValue"].exists)
        signIn(app, email: "test-b@example.invalid")
        XCTAssertTrue(app.buttons["createAccount"].waitForExistence(timeout: 10))
        XCTAssertFalse(app.staticTexts["Cuenta privada de A"].exists)
        XCTAssertTrue(app.staticTexts["netWorthValue"].label.contains("0,00"))
        let isolated = XCTAttachment(screenshot: app.screenshot())
        isolated.name = "Usuario-B-aislado"; isolated.lifetime = .keepAlways; self.add(isolated)
    }

    private func account(_ app: XCUIApplication) {
        signIn(app)
        app.buttons["createAccount"].tap()
        app.textFields["accountName"].tap(); app.textFields["accountName"].typeText("Diaria")
        app.textFields["openingBalance"].tap(); app.textFields["openingBalance"].typeText("1000")
        app.buttons["saveAccount"].tap()
        XCTAssertTrue(app.buttons["quickExpense"].waitForExistence(timeout: 5))
    }
    private func capture(_ app: XCUIApplication, _ name: String) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name; attachment.lifetime = .keepAlways; add(attachment)
    }
    private func quick(_ app: XCUIApplication, concept: String, amount: String = "15") {
        app.buttons["quickExpense"].tap()
        XCTAssertTrue(app.textFields["quickAmount"].waitForExistence(timeout: 5))
        app.textFields["quickAmount"].tap(); app.textFields["quickAmount"].typeText(amount)
        app.textFields["quickConcept"].tap(); app.textFields["quickConcept"].typeText(concept)
        app.buttons["saveQuickExpense"].tap()
        XCTAssertTrue(app.buttons["quickExpense"].waitForExistence(timeout: 5))
    }
    func testQuickExpenseCategoryDateAndSave() throws {
        let app = launchFixture(); account(app)
        app.buttons["quickExpense"].tap()
        XCTAssertTrue(app.textFields["quickAmount"].waitForExistence(timeout: 5))
        app.textFields["quickAmount"].tap(); app.textFields["quickAmount"].typeText("0")
        app.textFields["quickConcept"].tap(); app.textFields["quickConcept"].typeText("Cena rápida")
        app.buttons["saveQuickExpense"].tap()
        XCTAssertTrue(app.textFields["quickConcept"].exists, "Invalid amount retains input")
        XCTAssertTrue(app.staticTexts["quickFailure"].exists)
        app.textFields["quickAmount"].tap(); app.textFields["quickAmount"].typeText(XCUIKeyboardKey.delete.rawValue + "12.50")
        XCTAssertFalse(app.staticTexts["quickFailure"].exists, "Correcting input clears the stale error")
        app.buttons["quickCategory"].tap()
        XCTAssertFalse(app.buttons["Nómina"].exists)
        app.buttons["Restaurantes"].tap()
        XCTAssertTrue(app.datePickers["quickDate"].exists)
        let dateFormatter = DateFormatter()
        dateFormatter.dateFormat = "yyyy-MM-dd"
        XCTAssertEqual(app.datePickers["quickDate"].value as? String, dateFormatter.string(from: Date()))
        capture(app, "Registro-rapido-iPhone-1.2")
        app.buttons["saveQuickExpense"].tap()
        XCTAssertTrue(app.staticTexts["Cena rápida"].waitForExistence(timeout: 5))
        app.buttons["Resumen"].tap()
        XCTAssertTrue(app.staticTexts["monthlyExpenses"].label.contains("12,50"))
        capture(app, "Resumen-iPhone-1.2")
        app.buttons["Presupuestos"].tap()
        app.buttons["budget-Restaurantes"].tap()
        XCTAssertTrue(app.staticTexts["Cena rápida"].waitForExistence(timeout: 5))
        app.navigationBars.buttons.element(boundBy: 0).tap()
        app.buttons["Inicio"].tap()
        app.buttons["quickExpense"].tap()
        XCTAssertEqual(app.datePickers["quickDate"].value as? String, dateFormatter.string(from: Date()))
        XCTAssertEqual(app.textFields["quickAmount"].value as? String, "Importe en euros")
    }
    func testBudgetsExcessDetailAndRemoval() throws {
        let app = launchFixture(); account(app); quick(app, concept: "Compra presupuesto")
        app.buttons["Presupuestos"].tap()
        app.buttons["budget-Alimentación"].tap()
        XCTAssertTrue(app.staticTexts["Compra presupuesto"].waitForExistence(timeout: 5))
        app.buttons["editBudget"].tap()
        app.textFields["budgetAmount"].tap(); app.textFields["budgetAmount"].typeText("10")
        app.buttons["saveBudget"].tap()
        XCTAssertTrue(app.staticTexts["150 %"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'Exceso'")).firstMatch.exists)
        app.navigationBars.buttons.element(boundBy: 0).tap()
        capture(app, "Presupuestos-iPhone-1.2")
        app.buttons["budget-Alimentación"].tap(); app.buttons["editBudget"].tap()
        app.buttons["removeBudget"].tap()
        XCTAssertTrue(app.staticTexts["Sin presupuesto"].waitForExistence(timeout: 5))
    }
    func testCategoryIconPersistsAfterEditing() throws {
        let app = launchFixture(); account(app)
        app.buttons["Ajustes"].tap(); app.swipeUp(); app.buttons["Gestionar categorías"].tap()
        app.buttons["category-Alimentación"].tap()
        app.buttons["icon-heart"].tap(); app.buttons["saveCategory"].tap()
        app.buttons["category-Alimentación"].tap()
        XCTAssertTrue(app.buttons["icon-heart"].isSelected)
        capture(app, "Iconos-iPhone-1.2")
    }
    func testLastMovementStaysAboveNavigation() throws {
        let app = launchFixture(); account(app)
        for index in 0..<9 { quick(app, concept: "Fila navegación \(index)") }
        let homeLast = app.buttons["entry-Fila navegación 4"]
        for _ in 0..<6 { if homeLast.isHittable { break }; app.swipeUp() }
        XCTAssertTrue(homeLast.isHittable)
        XCTAssertLessThanOrEqual(homeLast.frame.maxY, app.buttons["addMovement"].frame.minY)
        capture(app, "Inicio-ultima-fila-iPhone-1.2")
        for _ in 0..<6 { if app.buttons["allMovements"].isHittable { break }; app.swipeDown() }
        app.buttons["allMovements"].tap()
        let last = app.buttons["entry-Fila navegación 0"]
        for _ in 0..<8 { if last.isHittable { break }; app.swipeUp() }
        XCTAssertTrue(last.isHittable)
        XCTAssertLessThanOrEqual(last.frame.maxY, app.buttons["addMovement"].frame.minY)
        capture(app, "Movimientos-ultima-fila-iPhone-1.2")
        last.tap()
        XCTAssertTrue(app.textFields["movementConcept"].waitForExistence(timeout: 5))
    }

    func testPrefilledRegistrarUsesCategoryUUIDAndRejectsRemovedAccount() throws {
        let app = launchFixture(intentTesting: true); account(app)
        app.buttons["nativeIntentFixture"].tap()
        let result = app.staticTexts["nativeIntentFixtureResult"]
        let success = NSPredicate(format: "label == %@", "UUID correcto; 12,50 €; cuenta inexistente rechazada sin escritura")
        expectation(for: success, evaluatedWith: result)
        waitForExpectations(timeout: 10)
        XCTAssertTrue(app.staticTexts["netWorthValue"].label.contains("987,50"))
    }

    func testInspectNativeShortcutsRegistrarAction() throws {
        let app = launchFixture(); account(app)
        let shortcuts = XCUIApplication(bundleIdentifier: "com.apple.shortcuts")
        defer {
            for target in [shortcuts, app, XCUIApplication(bundleIdentifier: "com.apple.springboard")] {
                for title in ["Cancel", "Cancelar"] {
                    let cancel = target.buttons[title].firstMatch
                    if cancel.exists && cancel.isHittable { cancel.tap() }
                }
            }
            shortcuts.terminate()
            app.activate()
        }
        shortcuts.launch()
        for _ in 0..<3 {
            let proceed = shortcuts.buttons["Continue"]
            if proceed.waitForExistence(timeout: 2) { proceed.tap() } else { break }
        }
        capture(shortcuts, "Atajos-nativo-inspeccion")
        let hierarchy = XCTAttachment(data: Data(shortcuts.debugDescription.utf8), uniformTypeIdentifier: "public.plain-text")
        hierarchy.name = "Atajos-hierarchy"; hierarchy.lifetime = .keepAlways; add(hierarchy)
        XCTAssertEqual(shortcuts.state, .runningForeground)
        let register = shortcuts.buttons["arrow.left.arrow.right"]
        if !register.waitForExistence(timeout: 35) {
            shortcuts.terminate(); shortcuts.launch()
        }
        guard register.waitForExistence(timeout: 20) else {
            throw XCTSkip("The simulator has not populated Apple's Shortcuts catalog; metadata is checked separately.")
        }
        if !register.isHittable { shortcuts.swipeUp() }
        shortcuts.staticTexts["Registrar movimiento"].tap()
        _ = app.textFields.firstMatch.waitForExistence(timeout: 10)
        capture(app, "Atajos-Registrar-movimiento-ejecutado")
        for (name, target) in [("Finanzas-native-prompt", app), ("Shortcuts-native-prompt", shortcuts),
                               ("Springboard-native-prompt", XCUIApplication(bundleIdentifier: "com.apple.springboard"))] {
            let snapshot = XCTAttachment(data: Data(target.debugDescription.utf8), uniformTypeIdentifier: "public.plain-text")
            snapshot.name = name; snapshot.lifetime = .keepAlways; add(snapshot)
        }
        let screen = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        screen.name = "Atajos-pantalla-completa"; screen.lifetime = .keepAlways; add(screen)
    }

    func testExternalQuickExpenseWaitsForDraftAndPreservesRepeatedRequest() throws {
        let app = launchFixture(routeTesting: true); account(app)
        app.buttons["addMovement"].tap()
        app.textFields["movementAmount"].tap(); app.textFields["movementAmount"].typeText("23")
        app.textFields["movementConcept"].tap(); app.textFields["movementConcept"].typeText("Borrador protegido")
        app.buttons["externalQuickRequest"].tap()
        XCTAssertTrue(app.staticTexts["pendingQuickExpense"].waitForExistence(timeout: 5))
        XCTAssertEqual(app.textFields["movementAmount"].value as? String, "23")
        XCTAssertEqual(app.textFields["movementConcept"].value as? String, "Borrador protegido")
        capture(app, "Gasto-pendiente-controles-iPhone-1.2")
        app.buttons["Cancelar"].tap()
        XCTAssertTrue(app.textFields["quickAmount"].waitForExistence(timeout: 5))
        app.textFields["quickAmount"].tap(); app.textFields["quickAmount"].typeText("17")
        app.textFields["quickConcept"].tap(); app.textFields["quickConcept"].typeText("Gasto protegido")
        app.buttons["externalQuickRequest"].tap()
        XCTAssertEqual(app.textFields["quickAmount"].value as? String, "17")
        XCTAssertEqual(app.textFields["quickConcept"].value as? String, "Gasto protegido")
        XCTAssertFalse(app.staticTexts["pendingQuickExpense"].exists)
    }
}
