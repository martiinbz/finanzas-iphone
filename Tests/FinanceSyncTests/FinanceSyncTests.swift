import XCTest
import FinanceCore
@testable import FinanceSync

actor FakeSnapshotRemote: SnapshotRemote {
    var snapshots: [UUID: RemoteSnapshot] = [:]
    var fetchFailure = false
    var holdNextSave = false
    var saveGate: CheckedContinuation<Void, Never>?
    var saveWaiters: [CheckedContinuation<Void, Never>] = []
    var saveStarted = false
    var failAfterSaving = false
    var calls: [(UUID, UUID)] = []
    var results: [UUID: RemoteSnapshot] = [:]
    func setFetchFailure(_ value: Bool) { fetchFailure = value }
    func seed(_ user: UUID, _ snapshot: RemoteSnapshot) { snapshots[user] = snapshot }
    func suspendNextSave() { holdNextSave = true; saveStarted = false }
    func loseNextAcknowledgement() { failAfterSaving = true }
    func savedCalls() -> [(UUID, UUID)] { calls }
    func waitForSave() async {
        if saveStarted { return }
        await withCheckedContinuation { saveWaiters.append($0) }
    }
    func releaseSave() { saveGate?.resume(); saveGate = nil }
    func fetch(userID: UUID) async throws -> RemoteSnapshot? {
        if fetchFailure { throw URLError(.notConnectedToInternet) }
        return snapshots[userID]
    }
    func save(userID: UUID, document: LedgerDocument, expectedRevision: Int64, requestID: UUID) async throws -> RemoteSnapshot {
        calls.append((userID, requestID)); saveStarted = true
        for waiter in saveWaiters { waiter.resume() }; saveWaiters.removeAll()
        if holdNextSave { holdNextSave = false; await withCheckedContinuation { saveGate = $0 } }
        if let cached = results[requestID] { return cached }
        guard (snapshots[userID]?.revision ?? 0) == expectedRevision else { throw CloudSyncError.revisionConflict }
        let saved = RemoteSnapshot(document: document, revision: expectedRevision + 1, updatedAt: Date(timeIntervalSince1970: 1_800_000_000))
        snapshots[userID] = saved; results[requestID] = saved
        if failAfterSaving { failAfterSaving = false; throw URLError(.networkConnectionLost) }
        return saved
    }
}

private struct SavedConflict: Decodable { var localDocument: LedgerDocument; var remote: RemoteSnapshot }

@MainActor
final class FinanceSyncTests: XCTestCase {
    var folder: URL!
    override func setUp() async throws {
        folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    }
    override func tearDown() async throws { try? FileManager.default.removeItem(at: folder) }
    func account(_ name: String = "Banco") -> Account { Account(name: name, type: .bank, openingDate: Date(timeIntervalSince1970: 1_700_000_000), initialBalance: 100_00) }
    func document(_ name: String) throws -> LedgerDocument { var ledger = Ledger(); try ledger.upsert(account(name)); return LedgerDocument(ledger: ledger) }
    func stateURL(_ user: UUID) -> URL { folder.appendingPathComponent("Users").appendingPathComponent(user.uuidString).appendingPathComponent("state.json") }
    func testFreshSessionRequiresSuccessfulDownloadBeforeEditingOrUploading() async throws {
        let remote = FakeSnapshotRemote(); await remote.setFetchFailure(true)
        let session = UserLedgerSession(baseDirectory: folder, remote: remote); let user = UUID()
        try session.activate(userID: user)
        XCTAssertFalse(session.isReady); XCTAssertNil(session.ledger)
        XCTAssertThrowsError(try session.commit { try $0.upsert(self.account()) })
        await session.synchronize()
        XCTAssertFalse(session.isReady); XCTAssertNil(session.ledger)
        let calls = await remote.savedCalls(); XCTAssertTrue(calls.isEmpty)
        await remote.setFetchFailure(false); await session.synchronize()
        XCTAssertTrue(session.isReady); XCTAssertFalse(session.isDirty)
        XCTAssertEqual(session.status, .synced); XCTAssertNotNil(session.confirmedAt)
    }
    func testPerUserIsolationAndVerifiedCacheAvailableOffline() async throws {
        let remote = FakeSnapshotRemote(); let a = UUID(); let b = UUID()
        await remote.seed(a, RemoteSnapshot(document: try document("A"), revision: 3, updatedAt: Date()))
        let session = UserLedgerSession(baseDirectory: folder, remote: remote)
        try session.activate(userID: a); await session.synchronize()
        XCTAssertEqual(session.ledger?.accounts.first?.name, "A")
        try session.commit { try $0.upsert(self.account("Pendiente")) }
        XCTAssertThrowsError(try session.deactivate())
        try session.deactivate(allowPending: true)
        try session.activate(userID: b)
        XCTAssertNil(session.ledger); await session.synchronize()
        XCTAssertEqual(session.ledger?.accounts.count, 0)
        try session.deactivate(); await remote.setFetchFailure(true)
        try session.activate(userID: a)
        XCTAssertTrue(session.isReady); XCTAssertTrue(session.isDirty)
        XCTAssertEqual(session.ledger?.accounts.count, 2)
        await session.synchronize()
        XCTAssertTrue(session.isDirty); XCTAssertTrue(session.isReady)
    }
    func testAtomicWriteFailureDoesNotPublishLedgerOrDirtyMetadata() async throws {
        let remote = FakeSnapshotRemote(); let user = UUID()
        let session = UserLedgerSession(baseDirectory: folder, remote: remote)
        try session.activate(userID: user); await session.synchronize()
        let before = session.ledger
        try FileManager.default.removeItem(at: stateURL(user))
        try FileManager.default.createDirectory(at: stateURL(user), withIntermediateDirectories: true)
        XCTAssertThrowsError(try session.commit { try $0.upsert(self.account()) })
        XCTAssertEqual(session.ledger, before); XCTAssertFalse(session.isDirty)
    }
    func testEditsDuringUploadRemainDirtyUntilNextAcknowledgement() async throws {
        let remote = FakeSnapshotRemote(); let session = UserLedgerSession(baseDirectory: folder, remote: remote)
        try session.activate(userID: UUID()); await session.synchronize()
        try session.commit { try $0.upsert(self.account("Primera")) }
        await remote.suspendNextSave()
        let upload = Task { await session.synchronize() }
        await remote.waitForSave()
        try session.commit { try $0.upsert(self.account("Segunda")) }
        await remote.releaseSave(); await upload.value
        XCTAssertEqual(session.ledger?.accounts.count, 2); XCTAssertTrue(session.isDirty)
        XCTAssertEqual(session.status, .pending)
        await session.synchronize(); XCTAssertFalse(session.isDirty)
        let user = try XCTUnwrap(session.userID)
        let server = try await remote.fetch(userID: user)
        XCTAssertEqual(server?.document.ledger.accounts.count, 2)
    }
    func testOldSessionUploadCannotModifyNewUser() async throws {
        let remote = FakeSnapshotRemote(); let session = UserLedgerSession(baseDirectory: folder, remote: remote)
        let first = UUID(); let second = UUID()
        try session.activate(userID: first); await session.synchronize()
        try session.commit { try $0.upsert(self.account("Primero")) }
        await remote.suspendNextSave(); let upload = Task { await session.synchronize() }
        await remote.waitForSave()
        try session.deactivate(allowPending: true); try session.activate(userID: second)
        await session.synchronize(); XCTAssertEqual(session.userID, second)
        await remote.releaseSave(); await upload.value
        XCTAssertEqual(session.userID, second); XCTAssertEqual(session.ledger?.accounts.count, 0)
        XCTAssertFalse(session.isDirty)
    }
    func testLostAcknowledgementRetriesStableRequestAcrossRestart() async throws {
        let remote = FakeSnapshotRemote(); let user = UUID()
        var session = UserLedgerSession(baseDirectory: folder, remote: remote)
        try session.activate(userID: user); await session.synchronize()
        try session.commit { try $0.upsert(self.account()) }; await remote.loseNextAcknowledgement()
        await session.synchronize(); XCTAssertTrue(session.isDirty)
        session = UserLedgerSession(baseDirectory: folder, remote: remote)
        try session.activate(userID: user); await session.synchronize()
        XCTAssertFalse(session.isDirty); XCTAssertEqual(session.ledger?.accounts.count, 1)
        let calls = await remote.savedCalls()
        XCTAssertEqual(calls[calls.count - 1].1, calls[calls.count - 2].1)
    }
    func testConflictPersistsBothVersionsAndSupportsExplicitRemoteChoice() async throws {
        let remote = FakeSnapshotRemote(); let user = UUID()
        let session = UserLedgerSession(baseDirectory: folder, remote: remote)
        try session.activate(userID: user); await session.synchronize()
        try session.commit { try $0.upsert(self.account("Local")) }
        await remote.seed(user, RemoteSnapshot(document: try document("Remoto"), revision: 2, updatedAt: Date()))
        await session.synchronize()
        XCTAssertEqual(session.status, .conflict); XCTAssertEqual(session.ledger?.accounts.first?.name, "Local")
        XCTAssertEqual(session.conflictRemote?.document.ledger.accounts.first?.name, "Remoto")
        let originalLocal = try LedgerDocument(data: session.backupData())
        let originalRemote = try XCTUnwrap(session.conflictRemote)
        let reopened = UserLedgerSession(baseDirectory: folder, remote: remote)
        try reopened.activate(userID: user)
        XCTAssertEqual(reopened.status, .conflict)
        try await reopened.resolveConflict(useLocal: false)
        let archiveFolder = folder.appendingPathComponent("Users").appendingPathComponent(user.uuidString).appendingPathComponent("Conflicts")
        let archives = try FileManager.default.contentsOfDirectory(at: archiveFolder, includingPropertiesForKeys: nil)
        XCTAssertEqual(archives.count, 1)
        let decoder = JSONDecoder(); decoder.dateDecodingStrategy = .iso8601
        let archived = try decoder.decode(SavedConflict.self, from: Data(contentsOf: XCTUnwrap(archives.first)))
        XCTAssertEqual(archived.localDocument, originalLocal)
        XCTAssertEqual(archived.remote.document, originalRemote.document)
        XCTAssertEqual(reopened.ledger?.accounts.first?.name, "Remoto"); XCTAssertFalse(reopened.isDirty)
    }
    func testExplicitLocalConflictChoiceUsesLatestServerRevision() async throws {
        let remote = FakeSnapshotRemote(); let user = UUID()
        let session = UserLedgerSession(baseDirectory: folder, remote: remote)
        try session.activate(userID: user); await session.synchronize()
        try session.commit { try $0.upsert(self.account("Local")) }
        await remote.seed(user, RemoteSnapshot(document: try document("Remoto"), revision: 2, updatedAt: Date()))
        await session.synchronize(); try await session.resolveConflict(useLocal: true)
        XCTAssertEqual(session.status, .synced); XCTAssertEqual(session.ledger?.accounts.first?.name, "Local")
        let server = try await remote.fetch(userID: user)
        XCTAssertEqual(server?.revision, 3); XCTAssertEqual(server?.document.ledger.accounts.first?.name, "Local")
    }
    func testInvalidRemoteDocumentNeverBecomesUsable() async throws {
        let remote = FakeSnapshotRemote(); let user = UUID()
        var invalid = Ledger(); var a = account(); a.initialBalance = Int64.min; invalid.accounts = [a]
        await remote.seed(user, RemoteSnapshot(document: LedgerDocument(ledger: invalid), revision: 1, updatedAt: Date()))
        let session = UserLedgerSession(baseDirectory: folder, remote: remote)
        try session.activate(userID: user); await session.synchronize()
        XCTAssertFalse(session.isReady); XCTAssertNil(session.ledger)
        let calls = await remote.savedCalls(); XCTAssertTrue(calls.isEmpty)
    }
    func testRestoreIsValidatedAtomicAndPendingAndCSVIsFormulaSafe() async throws {
        let remote = FakeSnapshotRemote(); let session = UserLedgerSession(baseDirectory: folder, remote: remote)
        try session.activate(userID: UUID()); await session.synchronize()
        let doc = try document("=SUM(1,2)")
        try session.restore(doc.data()); XCTAssertTrue(session.isDirty)
        let backup = try LedgerDocument(data: session.backupData())
        XCTAssertEqual(backup.ledger.accounts.first?.name, "=SUM(1,2)")
        let before = session.ledger
        XCTAssertThrowsError(try session.restore(Data("{}".utf8))); XCTAssertEqual(session.ledger, before)
        try session.commit { ledger in
            let a = ledger.accounts[0]
            let category = ledger.categories.first { $0.kind == .income }!
            try ledger.upsert(Entry(kind: .income, amount: 1, accountID: a.id, categoryID: category.id, date: a.openingDate, concept: "=SUM(1,2)"))
        }
        XCTAssertTrue(try session.csv().contains("'=SUM(1,2)"))
    }
    func testLegacyImportPreservesSourceAndBindsExactlyOneOwner() async throws {
        let remote = FakeSnapshotRemote(); let source = folder.appendingPathComponent("ledger.json")
        let legacy = try document("Antiguo").data(); try legacy.write(to: source)
        let first = UUID(); let second = UUID()
        let session = UserLedgerSession(baseDirectory: folder, remote: remote)
        try session.activate(userID: first); await session.synchronize()
        XCTAssertTrue(session.legacyImportAvailable)
        try session.importLegacy(); XCTAssertTrue(session.isDirty)
        XCTAssertEqual(session.ledger?.accounts.first?.name, "Antiguo")
        XCTAssertEqual(try Data(contentsOf: source), legacy)
        try session.importLegacy(); XCTAssertEqual(session.ledger?.accounts.count, 1)
        try session.deactivate(allowPending: true); try session.activate(userID: second); await session.synchronize()
        XCTAssertFalse(session.legacyImportAvailable); XCTAssertThrowsError(try session.importLegacy())
        XCTAssertEqual(session.ledger?.accounts.count, 0)
    }
    func testDocumentRejectsUnsupportedVersionAndInvalidGraph() throws {
        XCTAssertThrowsError(try LedgerDocument(version: 2, ledger: Ledger()).data())
        var invalid = Ledger(); invalid.accounts = [account(), account()]; invalid.accounts[1].id = invalid.accounts[0].id
        XCTAssertThrowsError(try LedgerDocument(ledger: invalid).data())
        let document = try document("Normal")
        XCTAssertEqual(try LedgerDocument(data: document.data()), document)
    }
}

extension FinanceSyncTests {
    func testConflictDuringFirstCreationCanKeepLocalWithoutPriorConfirmation() async throws {
        let remote = FakeSnapshotRemote(); let user = UUID()
        let session = UserLedgerSession(baseDirectory: folder, remote: remote)
        try session.activate(userID: user)
        await remote.suspendNextSave()
        let initial = Task { await session.synchronize() }
        await remote.waitForSave()
        try session.commit { try $0.upsert(self.account("Local")) }
        await remote.seed(user, RemoteSnapshot(document: try document("Otro dispositivo"), revision: 1, updatedAt: Date()))
        await remote.releaseSave(); await initial.value
        XCTAssertEqual(session.status, .conflict)
        try await session.resolveConflict(useLocal: true)
        XCTAssertEqual(session.status, .synced)
        XCTAssertEqual(session.ledger?.accounts.first?.name, "Local")
    }
    func testCorruptLegacyOwnerFailsClosedAndCorruptCacheDoesNotReset() async throws {
        let remote = FakeSnapshotRemote(); let user = UUID()
        let session = UserLedgerSession(baseDirectory: folder, remote: remote)
        try session.activate(userID: user); await session.synchronize()
        try document("Antiguo").data().write(to: folder.appendingPathComponent("ledger.json"))
        try Data("broken".utf8).write(to: folder.appendingPathComponent("legacy-owner.json"))
        XCTAssertFalse(session.legacyImportAvailable)
        XCTAssertThrowsError(try session.importLegacy())
        XCTAssertEqual(session.ledger?.accounts.count, 0)
        try session.deactivate()
        try Data("broken".utf8).write(to: stateURL(user))
        XCTAssertThrowsError(try session.activate(userID: user))
        XCTAssertFalse(session.isReady); XCTAssertNil(session.ledger)
        await session.synchronize()
        XCTAssertFalse(session.isReady)
        XCTAssertEqual(try Data(contentsOf: stateURL(user)), Data("broken".utf8))
    }
    func testConcurrentSynchronizeCallsUseOnlyOneUpload() async throws {
        let remote = FakeSnapshotRemote(); let session = UserLedgerSession(baseDirectory: folder, remote: remote)
        try session.activate(userID: UUID()); await session.synchronize()
        try session.commit { try $0.upsert(self.account()) }
        let before = await remote.savedCalls().count
        await remote.suspendNextSave()
        let first = Task { await session.synchronize() }
        await remote.waitForSave(); await session.synchronize()
        let during = await remote.savedCalls().count
        XCTAssertEqual(during, before + 1)
        await remote.releaseSave(); await first.value
        XCTAssertFalse(session.isDirty)
    }
}

