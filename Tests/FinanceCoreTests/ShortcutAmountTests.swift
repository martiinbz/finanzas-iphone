import XCTest
import FinanceCore

final class ShortcutAmountTests: XCTestCase {
    func testNativeNumericInputConvertsExactlyToCents() throws {
        XCTAssertEqual(try Money.parse(0.01), 1)
        XCTAssertEqual(try Money.parse(12.50), 1_250)
        XCTAssertEqual(try Money.parse(1_234.56), 123_456)
        XCTAssertEqual(try Money.parse(10_000_000_000.0), Money.maximum)
    }

    func testNativeNumericInputRejectsInvalidAmountsWithoutRounding() {
        for amount: Double in [.nan, .infinity, -.infinity, 0, -1, 0.001, 1.234, 0.0000001,
                               10_000_000_000.01, .greatestFiniteMagnitude] {
            XCTAssertThrowsError(try Money.parse(amount), "Must reject \(amount)")
        }
    }
}
