import SwiftUI
import FinanceCore

/// A single app-process writer is shared by the UI and foreground App Intents.
@MainActor
final class AppModel: ObservableObject {
    static let shared = AppModel()

    @Published private(set) var ledger = Ledger()
    @Published private(set) var loadFailure: String?
    @Published var errorMessage: String?
    @Published var quickAddRequested = false
    private var storage: FinanceStore?
    private var storageURL: URL?

    private init() { reload() }

    func reload() {
        do {
            let directory = try FileManager.default.url(
                for: .applicationSupportDirectory,
                in: .userDomainMask,
                appropriateFor: nil,
                create: true
            ).appendingPathComponent("Finanzas", isDirectory: true)
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            let url = directory.appendingPathComponent("ledger.json")
            storageURL = url
            let loaded = try FinanceStore(url: url)
            storage = loaded
            ledger = loaded.ledger
            loadFailure = nil
        } catch {
            storage = nil
            loadFailure = error.localizedDescription
        }
    }

    func commit(_ change: (inout Ledger) throws -> Void) throws {
        guard let storage else { throw AppStorageError.unavailable }
        try storage.transaction(change)
        ledger = storage.ledger
    }

    @discardableResult
    func attempt(_ change: (inout Ledger) throws -> Void) -> Bool {
        do { try commit(change); return true }
        catch { errorMessage = error.localizedDescription; return false }
    }

    func backup() throws -> Data {
        guard let storage else { throw AppStorageError.unavailable }
        return try storage.backupData()
    }

    func csv() throws -> Data {
        guard let storage else { throw AppStorageError.unavailable }
        return Data(try storage.csv().utf8)
    }

    func restore(_ data: Data) throws {
        if let storage {
            try storage.restore(data)
            ledger = storage.ledger
            return
        }
        // Validate the replacement first. Never remove or reset the corrupt original.
        guard let url = storageURL else { throw AppStorageError.unavailable }
        let temporary = url.deletingLastPathComponent().appendingPathComponent("restore-\(UUID().uuidString).json")
        defer { try? FileManager.default.removeItem(at: temporary) }
        let replacement = try FinanceStore(url: temporary)
        try replacement.restore(data)
        let normalized = try replacement.backupData()
        if FileManager.default.fileExists(atPath: url.path) {
            let preserved = url.deletingLastPathComponent().appendingPathComponent("ledger-preservado-\(UUID().uuidString).json")
            try FileManager.default.copyItem(at: url, to: preserved)
        }
        try normalized.write(to: url, options: .atomic)
        let restored = try FinanceStore(url: url)
        storage = restored
        ledger = restored.ledger
        loadFailure = nil
    }
}

enum AppStorageError: LocalizedError {
    case unavailable
    var errorDescription: String? {
        "No se pueden abrir los datos. Conserva una copia del archivo original y vuelve a intentarlo."
    }
}
