import SwiftUI
import FinanceCore
import FinanceSync

/// One authenticated writer is shared by foreground UI and App Intents.
@MainActor
final class AppModel: ObservableObject {
    static let shared = AppModel()
    @Published private(set) var ledger = Ledger()
    @Published private(set) var user: CloudUser?
    @Published private(set) var isReady = false
    @Published private(set) var isDirty = false
    @Published private(set) var syncStatus: SyncStatus = .signedOut
    @Published private(set) var confirmedAt: Date?
    @Published private(set) var legacyAvailable = false
    @Published private(set) var loadFailure: String?
    @Published var errorMessage: String?
    @Published var authError: String?
    @Published var authNotice: String?
    @Published var authBusy = false
    @Published var pendingVerificationEmail: String?
    @Published var passwordRecovery = false
    @Published var quickAddRequested = false
    private let service = CloudAccountService.shared
    private var session: UserLedgerSession?
    private var epoch = UUID()
    private var didRestoreAuthentication = false
    /// A pending system prompt must not survive signing out and back into the same account.
    var shortcutSessionID: UUID { epoch }
    private var debounce: Task<Void, Never>?

    private init() {
        do {
            var directory = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true).appendingPathComponent("Finanzas", isDirectory: true)
            #if DEBUG
            if service.isUITesting {
                directory = FileManager.default.temporaryDirectory.appendingPathComponent("FinanzasUITests", isDirectory: true).appendingPathComponent(UUID().uuidString, isDirectory: true)
            }
            #endif
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            session = UserLedgerSession(baseDirectory: directory, remote: service.makeRemote())
            session?.onChange = { [weak self] in self?.publishSession() }
        } catch { loadFailure = error.localizedDescription }
        service.observe { [weak self] user, recovery in self?.receive(user, recovery: recovery) }
    }

    private func receive(_ next: CloudUser?, recovery: Bool) {
        didRestoreAuthentication = true
        passwordRecovery = recovery || (passwordRecovery && next?.id == user?.id && next != nil)
        guard next?.id != user?.id else { user = next; return }
        epoch = UUID(); debounce?.cancel(); debounce = nil
        quickAddRequested = false; errorMessage = nil; authError = nil
        try? session?.deactivate(allowPending: true)
        user = next; ledger = Ledger(); isReady = false; isDirty = false; confirmedAt = nil; legacyAvailable = false
        guard let next else { syncStatus = .signedOut; loadFailure = nil; passwordRecovery = false; return }
        guard let session else { loadFailure = "No se puede preparar el almacenamiento local. Vuelve a abrir la app."; return }
        do { try session.activate(userID: next.id); publishSession(); scheduleSync(immediate: true) }
        catch { loadFailure = error.localizedDescription; publishSession() }
    }
    /// App Intents can start the process before the Keychain session is published.
    func prepareForShortcut() async throws {
        let clock = ContinuousClock()
        let deadline = clock.now + .seconds(6)
        while !didRestoreAuthentication || (user != nil && !isReady && loadFailure == nil && !passwordRecovery) {
            guard clock.now < deadline else { throw AppStorageError.unavailable }
            try await Task.sleep(for: .milliseconds(50))
        }
        try Task.checkCancellation()
    }
    private func publishSession() {
        guard let session, session.userID == user?.id, user != nil else { return }
        isReady = session.isReady; isDirty = session.isDirty; syncStatus = session.status
        confirmedAt = session.confirmedAt; legacyAvailable = session.legacyImportAvailable
        ledger = session.ledger ?? Ledger()
        if case .error(let message) = session.status { loadFailure = isReady ? nil : message }
        else if !isReady && session.status == .offline { loadFailure = "Sin conexión. Conéctate para descargar el libro de esta cuenta por primera vez." }
        else { loadFailure = nil }
    }
    var syncDescription: String {
        switch syncStatus {
        case .signedOut: "Sesión cerrada"
        case .loading: "Sincronizando…"
        case .synced: "Sincronizado"
        case .pending: "Cambios pendientes"
        case .offline: isDirty ? "Sin conexión · cambios pendientes" : "Sin conexión"
        case .error(let message): "Error al sincronizar: \(message)"
        case .conflict: "Conflicto entre dispositivos"
        }
    }
    func reload() { scheduleSync(immediate: true) }
    func synchronize() async {
        guard let session, let user, session.userID == user.id else { return }
        await session.synchronize()
    }
    private func scheduleSync(immediate: Bool = false) {
        debounce?.cancel()
        let ticket = epoch
        debounce = Task { [weak self] in
            if !immediate { try? await Task.sleep(for: .milliseconds(800)) }
            guard !Task.isCancelled, let self, self.epoch == ticket else { return }
            await self.synchronize()
        }
    }
    func commit(_ change: (inout Ledger) throws -> Void) throws {
        guard user != nil, isReady, let session else { throw AppStorageError.unavailable }
        try session.commit(change); scheduleSync()
    }
    @discardableResult func attempt(_ change: (inout Ledger) throws -> Void) -> Bool {
        do { try commit(change); return true } catch { errorMessage = error.localizedDescription; return false }
    }
    func backup() throws -> Data { guard user != nil, let session else { throw AppStorageError.unavailable }; return try session.backupData() }
    func csv() throws -> Data { guard user != nil, let session else { throw AppStorageError.unavailable }; return Data(try session.csv().utf8) }
    func restore(_ data: Data) throws { guard user != nil, isReady, let session else { throw AppStorageError.unavailable }; try session.restore(data); scheduleSync() }
    func importLegacy() throws { guard user != nil, let session else { throw AppStorageError.unavailable }; try session.importLegacy(); scheduleSync() }
    func resolveConflict(useLocal: Bool) async throws {
        guard user != nil, let session else { throw AppStorageError.unavailable }
        try await session.resolveConflict(useLocal: useLocal)
    }
    func signOut(allowPending: Bool = false) async throws {
        guard let session else { throw AppStorageError.unavailable }
        try session.deactivate(allowPending: allowPending)
        epoch = UUID(); debounce?.cancel(); quickAddRequested = false
        user = nil; ledger = Ledger(); isReady = false; isDirty = false; confirmedAt = nil; legacyAvailable = false; syncStatus = .signedOut; passwordRecovery = false
        do { try await service.signOut() }
        catch { receive(service.currentUser, recovery: false); throw error }
    }
    func authenticate(email: String, password: String, register: Bool) async {
        guard !authBusy else { return }
        authBusy = true; authError = nil; authNotice = nil
        defer { authBusy = false }
        do {
            if register {
                let verification = try await service.signUp(email: email, password: password)
                if verification { pendingVerificationEmail = email; authNotice = "Si el registro puede completarse, recibirás un correo para verificar tu cuenta. Revisa también el correo no deseado." }
            } else { try await service.signIn(email: email, password: password) }
        } catch { authError = register ? "No se pudo completar el registro. Revisa los campos o inténtalo de nuevo más tarde." : "No se pudo iniciar sesión. Revisa tus datos y la conexión." }
    }
    func requestReset(email: String) async {
        guard !authBusy else { return }; authBusy = true; authError = nil; authNotice = nil
        defer { authBusy = false }
        do { try await service.requestPasswordReset(email: email); authNotice = "Si existe una cuenta para ese correo, recibirás un enlace para cambiar la contraseña." }
        catch { authError = "No se pudo enviar la solicitud. Comprueba la conexión e inténtalo de nuevo." }
    }
    func resendVerification() async {
        guard !authBusy, let email = pendingVerificationEmail else { return }; authBusy = true; authError = nil
        defer { authBusy = false }
        do { try await service.resendVerification(email: email); authNotice = "Si corresponde, recibirás un nuevo enlace de verificación." }
        catch { authError = "No se pudo enviar la solicitud. Inténtalo de nuevo más tarde." }
    }
    func changePassword(_ password: String) async {
        guard !authBusy else { return }; authBusy = true; authError = nil
        defer { authBusy = false }
        do { try await service.updatePassword(password); passwordRecovery = false; authNotice = "Contraseña actualizada." }
        catch { authError = "No se pudo actualizar la contraseña. Abre un enlace de recuperación válido e inténtalo de nuevo." }
    }
    func handleAuthURL(_ url: URL) async {
        do { try await service.handleAuthURL(url) }
        catch { authError = "El enlace no es válido o ha caducado. Solicita uno nuevo." }
    }
}

enum AppStorageError: LocalizedError {
    case unavailable
    var errorDescription: String? { "Inicia sesión y espera a que se abra tu libro antes de registrar cambios." }
}
