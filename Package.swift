// swift-tools-version: 5.9
import PackageDescription
let package = Package(
    name: "FinanceCore",
    platforms: [.iOS(.v17), .macOS(.v13)],
    products: [
        .library(name: "FinanceCore", targets: ["FinanceCore"]),
        .library(name: "FinanceSync", targets: ["FinanceSync"])
    ],
    targets: [
        .target(name: "FinanceCore"),
        .target(name: "FinanceSync", dependencies: ["FinanceCore"]),
        .testTarget(name: "FinanceCoreTests", dependencies: ["FinanceCore"]),
        .testTarget(name: "FinanceSyncTests", dependencies: ["FinanceSync", "FinanceCore"])
    ]
)
