import Foundation
import Supabase
import FinanceSync

struct CloudUser: Equatable {
    let id: UUID
    let email: String
}

@MainActor
final class CloudAccountService {
    static let shared = CloudAccountService()
    private let client: SupabaseClient
    private var observation: Task<Void, Never>?
    private var handler: (@MainActor (CloudUser?, Bool) -> Void)?

    #if DEBUG
    private var fixtureUser: CloudUser?
    private let fixtureRemote = FixtureSnapshotRemote()
    var isUITesting: Bool {
        ProcessInfo.processInfo.arguments.contains("-UITesting") &&
        ProcessInfo.processInfo.environment["FINANZAS_UI_TESTING"] == "1"
    }
    #else
    var isUITesting: Bool { false }
    #endif

    private init() {
        let encoder = JSONEncoder(); encoder.dateEncodingStrategy = .iso8601
        let decoder = JSONDecoder(); decoder.dateDecodingStrategy = .iso8601
        client = SupabaseClient(
            supabaseURL: CloudConfiguration.projectURL,
            supabaseKey: CloudConfiguration.publishableKey,
            options: SupabaseClientOptions(
                db: .init(encoder: encoder, decoder: decoder),
                auth: .init(
                    storage: KeychainLocalStorage(service: "com.martiinbz.finanzas.auth"),
                    redirectToURL: CloudConfiguration.authRedirectURL,
                    storageKey: "finanzas-oflerogsjjpjputcspcc-session",
                    flowType: .pkce,
                    emitLocalSessionAsInitialSession: true
                )
            )
        )
    }

    var currentUser: CloudUser? {
        #if DEBUG
        if isUITesting { return fixtureUser }
        #endif
        return client.auth.currentSession.map { Self.user($0.user) }
    }

    func observe(_ handler: @escaping @MainActor (CloudUser?, Bool) -> Void) {
        self.handler = handler
        observation?.cancel()
        #if DEBUG
        if isUITesting { handler(fixtureUser, false); return }
        #endif
        observation = Task { [weak self] in
            guard let self else { return }
            for await (event, session) in client.auth.authStateChanges {
                guard !Task.isCancelled else { return }
                handler(session.map { Self.user($0.user) }, event == .passwordRecovery)
            }
        }
    }

    func makeRemote() -> any SnapshotRemote {
        #if DEBUG
        if isUITesting { return fixtureRemote }
        #endif
        return SupabaseSnapshotRemote(client: client)
    }

    func signIn(email: String, password: String) async throws {
        #if DEBUG
        if isUITesting {
            let id = email.lowercased() == "test-b@example.invalid"
                ? UUID(uuidString: "e1000000-0000-0000-0000-000000000002")!
                : UUID(uuidString: "e1000000-0000-0000-0000-000000000001")!
            fixtureUser = CloudUser(id: id, email: email)
            handler?(fixtureUser, false)
            return
        }
        #endif
        _ = try await client.auth.signIn(email: email, password: password)
    }

    func signUp(email: String, password: String) async throws -> Bool {
        #if DEBUG
        if isUITesting { return true }
        #endif
        let response = try await client.auth.signUp(email: email, password: password,
                                                   redirectTo: CloudConfiguration.authRedirectURL)
        return response.session == nil
    }

    func resendVerification(email: String) async throws {
        #if DEBUG
        if isUITesting { return }
        #endif
        try await client.auth.resend(email: email, type: .signup,
                                     emailRedirectTo: CloudConfiguration.authRedirectURL)
    }

    func requestPasswordReset(email: String) async throws {
        #if DEBUG
        if isUITesting { return }
        #endif
        try await client.auth.resetPasswordForEmail(email, redirectTo: CloudConfiguration.recoveryRedirectURL)
    }

    func updatePassword(_ password: String) async throws {
        #if DEBUG
        if isUITesting { return }
        #endif
        _ = try await client.auth.update(user: UserAttributes(password: password))
    }

    func signOut() async throws {
        #if DEBUG
        if isUITesting { fixtureUser = nil; handler?(nil, false); return }
        #endif
        // SDK removes the local Keychain session before attempting network revocation.
        try await client.auth.signOut(scope: .local)
    }

    func handleAuthURL(_ url: URL) async throws {
        guard url.scheme == "misfinanzas", url.host == "auth",
              ["/callback", "/recovery"].contains(url.path) else { return }
        let session = try await client.auth.session(from: url)
        handler?(Self.user(session.user), url.path == "/recovery")
    }

    private static func user(_ value: User) -> CloudUser {
        CloudUser(id: value.id, email: value.email ?? "")
    }
}

// This backend is not compiled into the Release IPA. XCTest explicitly enables it on launch.
#if DEBUG
private actor FixtureSnapshotRemote: SnapshotRemote {
    private var rows: [UUID: RemoteSnapshot] = [:]
    private var requests: [UUID: UUID] = [:]
    func fetch(userID: UUID) async throws -> RemoteSnapshot? { rows[userID] }
    func save(userID: UUID, document: LedgerDocument, expectedRevision: Int64,
              requestID: UUID) async throws -> RemoteSnapshot {
        if requests[userID] == requestID, let row = rows[userID] { return row }
        guard (rows[userID]?.revision ?? 0) == expectedRevision else { throw CloudSyncError.revisionConflict }
        let row = RemoteSnapshot(document: document, revision: expectedRevision + 1, updatedAt: Date())
        rows[userID] = row; requests[userID] = requestID
        return row
    }
}
#endif
