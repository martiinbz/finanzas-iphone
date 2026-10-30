import Foundation
import FinanceCore

public enum CloudSyncError: LocalizedError, Equatable {
    case revisionConflict, notReady, noActiveUser, pendingChanges, conflictRequiresResolution
    case invalid(String)
    public var errorDescription: String? {
        switch self {
        case .revisionConflict: return "El libro cambió en otro dispositivo. Elige qué versión conservar."
        case .notReady: return "Es necesario descargar el libro antes de registrar cambios."
        case .noActiveUser: return "Inicia sesión para acceder a tus finanzas."
        case .pendingChanges: return "Hay cambios pendientes. Sincronízalos o confirma que se conservan en este dispositivo."
        case .conflictRequiresResolution: return "Resuelve el conflicto antes de sincronizar."
        case let .invalid(message): return message
        }
    }
}

public struct LedgerDocument: Codable, Equatable {
    public var version: Int
    public var ledger: Ledger
    public init(version: Int = 1, ledger: Ledger) { self.version = version; self.ledger = ledger }
    public init(data: Data) throws {
        guard data.count <= 25_000_000 else { throw CloudSyncError.invalid("La copia supera el tamaño permitido.") }
        let decoder = JSONDecoder(); decoder.dateDecodingStrategy = .iso8601
        do { self = try decoder.decode(Self.self, from: data) }
        catch { throw CloudSyncError.invalid("No se puede leer el libro: formato incorrecto o archivo dañado.") }
        try validate()
    }
    public func data() throws -> Data {
        try validate()
        let encoder = JSONEncoder(); encoder.dateEncodingStrategy = .iso8601; encoder.outputFormatting = [.sortedKeys, .prettyPrinted]
        let result = try encoder.encode(self)
        guard result.count <= 25_000_000 else { throw CloudSyncError.invalid("La copia supera el tamaño permitido.") }
        return result
    }
    private func validate() throws {
        guard version == 1 else { throw CloudSyncError.invalid("Versión de libro no compatible.") }
        try ledger.validate()
    }
    fileprivate func canonicalized() throws -> Self { try Self(data: data()) }
}

public struct RemoteSnapshot: Codable, Equatable {
    public var document: LedgerDocument
    public var revision: Int64
    public var updatedAt: Date
    public init(document: LedgerDocument, revision: Int64, updatedAt: Date) { self.document = document; self.revision = revision; self.updatedAt = updatedAt }
    fileprivate func validated() throws -> Self {
        guard revision > 0, revision < Int64.max, updatedAt.timeIntervalSince1970.isFinite, abs(updatedAt.timeIntervalSince1970) <= 100_000_000_000 else { throw CloudSyncError.invalid("La revisión o fecha del servidor no es válida.") }
        return RemoteSnapshot(document: try document.canonicalized(), revision: revision, updatedAt: updatedAt)
    }
}

public protocol SnapshotRemote {
    func fetch(userID: UUID) async throws -> RemoteSnapshot?
    func save(userID: UUID, document: LedgerDocument, expectedRevision: Int64, requestID: UUID) async throws -> RemoteSnapshot
}

public enum SyncStatus: Equatable { case signedOut, loading, synced, pending, offline, error(String), conflict }

private struct PendingUpload: Codable {
    var document: LedgerDocument
    var generation: Int64
    var expectedRevision: Int64
    var requestID: UUID
}
private struct UserEnvelope: Codable {
    var version = 1
    var userID: UUID
    var document: LedgerDocument
    var remoteRevision: Int64
    var generation: Int64
    var acknowledgedGeneration: Int64
    var confirmedAt: Date?
    var verifiedRemote: Bool
    var pending: PendingUpload?
    var conflict: RemoteSnapshot?
    var legacyImported = false
    var isDirty: Bool { generation > acknowledgedGeneration || pending != nil }
    func validate(owner: UUID) throws {
        guard version == 1, userID == owner, verifiedRemote, remoteRevision >= 0, remoteRevision < Int64.max,
              generation >= 0, generation < Int64.max, acknowledgedGeneration >= 0, acknowledgedGeneration <= generation else { throw CloudSyncError.invalid("El estado local no es válido para este usuario.") }
        _ = try document.data()
        if let date = confirmedAt { guard date.timeIntervalSince1970.isFinite, abs(date.timeIntervalSince1970) <= 100_000_000_000 else { throw CloudSyncError.invalid("Fecha local de sincronización inválida.") } }
        if remoteRevision > 0 && confirmedAt == nil && !isDirty { throw CloudSyncError.invalid("Falta la confirmación del servidor en la copia local.") }
        if let pending {
            _ = try pending.document.data()
            guard pending.generation > acknowledgedGeneration, pending.generation <= generation, pending.expectedRevision == remoteRevision else { throw CloudSyncError.invalid("El envío pendiente local no es válido.") }
        }
        if let conflict { _ = try conflict.validated(); guard pending == nil else { throw CloudSyncError.invalid("El conflicto local contiene un envío incompatible.") } }
    }
}
private struct LegacyOwner: Codable { var userID: UUID }
private struct ConflictArchive: Codable {
    var version = 1
    var userID: UUID
    var localDocument: LedgerDocument
    var remote: RemoteSnapshot
    var resolvedAt: Date
    var choseLocal: Bool
}

/// One instance is shared by the authenticated UI and its App Intents.
/// Local edits and their sync metadata are always written as one atomic envelope.
@MainActor
public final class UserLedgerSession {
    public let baseDirectory: URL
    public private(set) var userID: UUID?
    public private(set) var status: SyncStatus = .signedOut
    public var onChange: (() -> Void)?
    public var ledger: Ledger? { envelope?.document.ledger }
    public var isReady: Bool { userID != nil && envelope?.verifiedRemote == true }
    public var isDirty: Bool { envelope?.isDirty ?? false }
    public var confirmedAt: Date? { envelope?.confirmedAt }
    public var conflictRemote: RemoteSnapshot? { envelope?.conflict }
    private let remote: any SnapshotRemote
    private var envelope: UserEnvelope?
    private var epoch = UUID()
    private var inFlightEpoch: UUID?
    private var cacheLoadFailed = false
    public init(baseDirectory: URL, remote: any SnapshotRemote) { self.baseDirectory = baseDirectory; self.remote = remote }

    public func activate(userID newUser: UUID) throws {
        if userID != nil && userID != newUser && isDirty { throw CloudSyncError.pendingChanges }
        epoch = UUID(); inFlightEpoch = nil; cacheLoadFailed = false; envelope = nil; userID = newUser; status = .loading
        do {
            let url = stateURL(newUser)
            if FileManager.default.fileExists(atPath: url.path) {
                let data = try Data(contentsOf: url)
                guard data.count <= 100_000_000 else { throw CloudSyncError.invalid("La copia local supera el tamaño permitido.") }
                let decoder = JSONDecoder(); decoder.dateDecodingStrategy = .iso8601
                let state = try decoder.decode(UserEnvelope.self, from: data)
                try state.validate(owner: newUser); envelope = state
                status = state.conflict != nil ? .conflict : (state.isDirty ? .pending : .offline)
            }
            onChange?()
        } catch { cacheLoadFailed = true; status = .error(error.localizedDescription); onChange?(); throw error }
    }
    public func deactivate(allowPending: Bool = false) throws {
        if isDirty && !allowPending { throw CloudSyncError.pendingChanges }
        epoch = UUID(); inFlightEpoch = nil; cacheLoadFailed = false; envelope = nil; userID = nil; status = .signedOut; onChange?()
    }
    public func commit(_ mutation: (inout Ledger) throws -> Void) throws {
        guard let userID else { throw CloudSyncError.noActiveUser }
        guard var candidate = envelope, candidate.verifiedRemote else { throw CloudSyncError.notReady }
        var next = candidate.document.ledger; try mutation(&next)
        candidate.document = try LedgerDocument(ledger: next).canonicalized()
        candidate.generation = try increment(candidate.generation)
        try persist(candidate, owner: userID); publish(candidate)
    }
    public func backupData() throws -> Data {
        guard let envelope, isReady else { throw CloudSyncError.notReady }
        return try envelope.document.data()
    }
    public func restore(_ data: Data) throws {
        let document = try LedgerDocument(data: data)
        try commit { $0 = document.ledger }
    }
    public func csv() throws -> String {
        guard let ledger, isReady else { throw CloudSyncError.notReady }
        return try FinanceStore.csv(ledger: ledger)
    }

    /// Performs at most one upload; edits made during that upload remain pending.
    public func synchronize() async {
        guard let owner = userID, !cacheLoadFailed else { return }
        let ticket = epoch
        guard inFlightEpoch != ticket else { return }
        if envelope?.conflict != nil { status = .conflict; onChange?(); return }
        inFlightEpoch = ticket; status = .loading; onChange?()
        defer { if epoch == ticket { inFlightEpoch = nil } }
        do {
            // An uncertain previous upload must retry its immutable request ID before fetching.
            if envelope?.pending != nil { try await upload(owner: owner, ticket: ticket); return }
            let fetched = try await remote.fetch(userID: owner)
            guard active(owner, ticket) else { return }
            let snapshot = try fetched?.validated()
            if var current = envelope {
                if let snapshot, snapshot.revision < current.remoteRevision { throw CloudSyncError.invalid("El servidor devolvió una revisión anterior a la copia local.") }
                if snapshot == nil && current.remoteRevision > 0 { throw CloudSyncError.invalid("No se ha encontrado el libro remoto previamente confirmado. No se reemplazará automáticamente.") }
                if current.isDirty {
                    if let snapshot, snapshot.revision != current.remoteRevision { try preserveConflict(snapshot, owner: owner); return }
                } else if let snapshot {
                    current.document = snapshot.document; current.remoteRevision = snapshot.revision; current.confirmedAt = snapshot.updatedAt
                    current.pending = nil; current.conflict = nil
                    try persist(current, owner: owner); publish(current); return
                } else {
                    current.generation = try increment(current.generation)
                    try persist(current, owner: owner); publish(current)
                }
            } else if let snapshot {
                let state = UserEnvelope(userID: owner, document: snapshot.document, remoteRevision: snapshot.revision, generation: 0, acknowledgedGeneration: 0, confirmedAt: snapshot.updatedAt, verifiedRemote: true)
                try persist(state, owner: owner); publish(state); return
            } else {
                // Only an authenticated successful absence response can initialize a fresh book.
                let state = UserEnvelope(userID: owner, document: try LedgerDocument(ledger: Ledger()).canonicalized(), remoteRevision: 0, generation: 1, acknowledgedGeneration: 0, confirmedAt: nil, verifiedRemote: true)
                try persist(state, owner: owner); publish(state)
            }
            try await upload(owner: owner, ticket: ticket)
        } catch { if active(owner, ticket) { report(error) } }
    }

    public func resolveConflict(useLocal: Bool) async throws {
        guard let owner = userID else { throw CloudSyncError.noActiveUser }
        guard var candidate = envelope, let conflict = candidate.conflict else { throw CloudSyncError.conflictRequiresResolution }
        let snapshot = try conflict.validated()
        try archiveConflict(local: candidate.document, remote: snapshot, owner: owner, choseLocal: useLocal)
        candidate.pending = nil; candidate.conflict = nil; candidate.remoteRevision = snapshot.revision
        if useLocal {
            if candidate.generation <= candidate.acknowledgedGeneration { candidate.generation = try increment(candidate.generation) }
        } else {
            candidate.document = snapshot.document; candidate.generation = try increment(candidate.generation)
            candidate.acknowledgedGeneration = candidate.generation; candidate.confirmedAt = snapshot.updatedAt
        }
        try persist(candidate, owner: owner); publish(candidate)
        if useLocal { await synchronize() }
    }

    private func upload(owner: UUID, ticket: UUID) async throws {
        guard active(owner, ticket), var current = envelope else { return }
        if current.pending == nil {
            guard current.isDirty else { publish(current); return }
            current.pending = PendingUpload(document: current.document, generation: current.generation, expectedRevision: current.remoteRevision, requestID: UUID())
            try persist(current, owner: owner); publish(current)
        }
        guard let pending = current.pending else { return }
        let response: RemoteSnapshot
        do {
            response = try await remote.save(userID: owner, document: pending.document, expectedRevision: pending.expectedRevision, requestID: pending.requestID)
        } catch CloudSyncError.revisionConflict {
            let fetched = try await remote.fetch(userID: owner)
            guard active(owner, ticket) else { return }
            guard let fetched else { throw CloudSyncError.invalid("No se puede recuperar la versión remota en conflicto.") }
            try preserveConflict(fetched.validated(), owner: owner); return
        }
        guard active(owner, ticket), var latest = envelope else { return }
        let saved = try response.validated()
        guard saved.revision == pending.expectedRevision + 1, saved.document == pending.document else { throw CloudSyncError.invalid("La confirmación del servidor no coincide con el envío. Se conservan los cambios pendientes.") }
        guard latest.pending?.requestID == pending.requestID else { return }
        latest.remoteRevision = saved.revision; latest.confirmedAt = saved.updatedAt
        latest.acknowledgedGeneration = pending.generation; latest.pending = nil
        try persist(latest, owner: owner); publish(latest)
    }
    private func preserveConflict(_ snapshot: RemoteSnapshot, owner: UUID) throws {
        guard var candidate = envelope else { throw CloudSyncError.notReady }
        candidate.conflict = snapshot; candidate.pending = nil
        try persist(candidate, owner: owner); publish(candidate)
    }
    private func archiveConflict(local: LedgerDocument, remote snapshot: RemoteSnapshot, owner: UUID, choseLocal: Bool) throws {
        let archive = ConflictArchive(userID: owner, localDocument: local, remote: snapshot, resolvedAt: Date(), choseLocal: choseLocal)
        let encoder = JSONEncoder(); encoder.dateEncodingStrategy = .iso8601; encoder.outputFormatting = [.sortedKeys]
        let data = try encoder.encode(archive)
        guard data.count <= 100_000_000 else { throw CloudSyncError.invalid("Las copias del conflicto superan el tamaño permitido.") }
        let folder = stateURL(owner).deletingLastPathComponent().appendingPathComponent("Conflicts", isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try data.write(to: folder.appendingPathComponent(UUID().uuidString + ".json"), options: .atomic)
    }
    private func active(_ owner: UUID, _ ticket: UUID) -> Bool { owner == userID && ticket == epoch }
    private func increment(_ generation: Int64) throws -> Int64 {
        guard generation < Int64.max - 1 else { throw CloudSyncError.invalid("Se ha alcanzado el límite de revisiones locales.") }
        return generation + 1
    }
    private func publish(_ state: UserEnvelope) {
        envelope = state; status = state.conflict != nil ? .conflict : (state.isDirty ? .pending : .synced); onChange?()
    }
    private func report(_ error: Error) {
        let ns = error as NSError
        let offlineCodes = [NSURLErrorNotConnectedToInternet, NSURLErrorNetworkConnectionLost, NSURLErrorTimedOut, NSURLErrorCannotConnectToHost, NSURLErrorCannotFindHost, NSURLErrorDNSLookupFailed]
        status = ns.domain == NSURLErrorDomain && offlineCodes.contains(ns.code) ? .offline : .error(error.localizedDescription)
        onChange?()
    }
    private func stateURL(_ owner: UUID) -> URL { baseDirectory.appendingPathComponent("Users", isDirectory: true).appendingPathComponent(owner.uuidString, isDirectory: true).appendingPathComponent("state.json") }
    private func persist(_ state: UserEnvelope, owner: UUID) throws {
        try state.validate(owner: owner)
        let encoder = JSONEncoder(); encoder.dateEncodingStrategy = .iso8601; encoder.outputFormatting = [.sortedKeys]
        let data = try encoder.encode(state)
        guard data.count <= 100_000_000 else { throw CloudSyncError.invalid("La copia local supera el tamaño permitido.") }
        let url = stateURL(owner)
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try data.write(to: url, options: .atomic)
    }

    private var legacyURL: URL { baseDirectory.appendingPathComponent("ledger.json") }
    private var legacyOwnerURL: URL { baseDirectory.appendingPathComponent("legacy-owner.json") }
    private func readLegacyOwner() throws -> UUID? {
        guard FileManager.default.fileExists(atPath: legacyOwnerURL.path) else { return nil }
        let data = try Data(contentsOf: legacyOwnerURL)
        guard data.count <= 1_024 else { throw CloudSyncError.invalid("El propietario de la migración local no es válido.") }
        do { return try JSONDecoder().decode(LegacyOwner.self, from: data).userID }
        catch { throw CloudSyncError.invalid("No se puede verificar el propietario de la migración local.") }
    }
    public var legacyImportAvailable: Bool {
        guard let owner = userID, isReady, envelope?.legacyImported == false, FileManager.default.fileExists(atPath: legacyURL.path) else { return false }
        do { let bound = try readLegacyOwner(); return bound == nil || bound == owner } catch { return false }
    }
    /// Caller obtains explicit confirmation; the unchanged source remains a separate backup.
    public func importLegacy() throws {
        guard let owner = userID else { throw CloudSyncError.noActiveUser }
        guard var candidate = envelope, isReady else { throw CloudSyncError.notReady }
        let bound = try readLegacyOwner()
        guard bound == nil || bound == owner else { throw CloudSyncError.invalid("El libro local ya está asociado a otro usuario.") }
        if candidate.legacyImported { return }
        let document = try LedgerDocument(data: Data(contentsOf: legacyURL))
        // Bind before state replacement: interrupted imports can only retry for this owner.
        if bound == nil {
            let data = try JSONEncoder().encode(LegacyOwner(userID: owner))
            try data.write(to: legacyOwnerURL, options: .atomic)
        }
        candidate.document = try document.canonicalized(); candidate.generation = try increment(candidate.generation); candidate.legacyImported = true
        try persist(candidate, owner: owner); publish(candidate)
    }
}

