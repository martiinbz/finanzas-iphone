import SwiftUI
import FinanceSync

struct AuthenticationView: View {
    @EnvironmentObject private var model: AppModel
    private enum Mode: String, CaseIterable { case login = "Iniciar sesión", register = "Crear cuenta", reset = "Recuperar contraseña" }
    @State private var mode = Mode.login
    @State private var email = ""
    @State private var password = ""
    @State private var confirmation = ""
    @State private var validation: String?
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Image(systemName: "leaf.fill").font(.largeTitle).foregroundStyle(Color.financeGreen).accessibilityHidden(true)
                    Text("Tus finanzas, en tu cuenta").font(.title2.bold())
                    Text("Guarda tus cuentas y movimientos privados y recupéralos al iniciar sesión en otro dispositivo.").foregroundStyle(.secondary)
                }
                Section(mode.rawValue) {
                    TextField("Correo electrónico", text: $email).textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled().accessibilityIdentifier("authEmail")
                    if mode != .reset {
                        SecureField("Contraseña", text: $password).textContentType(mode == .register ? .newPassword : .password).accessibilityIdentifier("authPassword")
                        if mode == .register {
                            SecureField("Confirmar contraseña", text: $confirmation).textContentType(.newPassword).accessibilityIdentifier("authConfirmPassword")
                            Text("Usa al menos 8 caracteres.").font(.caption).foregroundStyle(.secondary)
                        }
                    }
                    Button { submit() } label: {
                        HStack { Text(mode.rawValue); if model.authBusy { Spacer(); ProgressView() } }
                    }.disabled(model.authBusy).accessibilityIdentifier("authSubmit")
                    if let validation { Text(validation).foregroundStyle(.red) }
                    if let error = model.authError { Text(error).foregroundStyle(.red) }
                    if let notice = model.authNotice { Text(notice).foregroundStyle(.secondary) }
                }
                if model.pendingVerificationEmail != nil {
                    Section("Verifica tu correo") {
                        Text("Abre el enlace de verificación del correo para activar tu cuenta. Después vuelve a iniciar sesión.")
                        Button("Reenviar enlace") { Task { await model.resendVerification() } }.disabled(model.authBusy)
                    }
                }
                Section {
                    ForEach(Mode.allCases.filter { $0 != mode }, id: \.self) { target in Button(target.rawValue) { mode = target } }
                }
                Section { Text("La primera conexión necesita internet. El servicio almacena tu libro financiero bajo tu cuenta; no es cifrado de extremo a extremo. Sin publicidad ni seguimiento.").font(.caption).foregroundStyle(.secondary) }
            }.navigationTitle("Finanzas")
            .onChange(of: mode) { _, _ in clearSecrets(); validation = nil; model.authError = nil; model.authNotice = nil }
            .onDisappear { clearSecrets() }
        }
    }
    private func clearSecrets() { password = ""; confirmation = "" }
    private func submit() {
        let address = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard address.contains("@"), !address.contains(" ") else { validation = "Introduce un correo válido."; return }
        guard mode == .reset || !password.isEmpty else { validation = "Introduce tu contraseña."; return }
        if mode == .register {
            guard password.count >= 8 else { validation = "Usa al menos 8 caracteres."; return }
            guard password == confirmation else { validation = "Las contraseñas no coinciden."; return }
        }
        validation = nil
        let secret = password; let selectedMode = mode
        clearSecrets()
        Task {
            if selectedMode == .reset { await model.requestReset(email: address) }
            else { await model.authenticate(email: address, password: secret, register: selectedMode == .register) }
        }
    }
}

struct PasswordRecoveryView: View {
    @EnvironmentObject private var model: AppModel
    @State private var password = ""
    @State private var confirmation = ""
    @State private var validation: String?
    @State private var confirmCancel = false
    var body: some View {
        NavigationStack {
            Form {
                Section("Elige una contraseña nueva") {
                    SecureField("Nueva contraseña", text: $password).textContentType(.newPassword).accessibilityIdentifier("authPassword")
                    SecureField("Confirmar contraseña", text: $confirmation).textContentType(.newPassword).accessibilityIdentifier("authConfirmPassword")
                    Text("Usa al menos 8 caracteres.").font(.caption).foregroundStyle(.secondary)
                    Button("Guardar contraseña") {
                        guard password.count >= 8 else { validation = "Usa al menos 8 caracteres."; return }
                        guard password == confirmation else { validation = "Las contraseñas no coinciden."; return }
                        let secret = password; password = ""; confirmation = ""; validation = nil
                        Task { await model.changePassword(secret) }
                    }.disabled(model.authBusy).accessibilityIdentifier("authSubmit")
                    if model.authBusy { ProgressView() }
                    if let validation { Text(validation).foregroundStyle(.red) }
                    if let error = model.authError { Text(error).foregroundStyle(.red) }
                }
                Button("Cancelar y cerrar sesión", role: .cancel) {
                    if model.isDirty { confirmCancel = true }
                    else { Task { do { try await model.signOut() } catch { validation = error.localizedDescription } } }
                }
            }.navigationTitle("Cambiar contraseña")
            .confirmationDialog("¿Conservar cambios pendientes aquí y cerrar sesión?", isPresented: $confirmCancel, titleVisibility: .visible) {
                Button("Conservar aquí y cerrar sesión", role: .destructive) { Task { do { try await model.signOut(allowPending: true) } catch { validation = error.localizedDescription } } }
                Button("Cancelar", role: .cancel) {}
            } message: { Text("Los cambios sin sincronizar seguirán asociados a esta cuenta en el dispositivo. Se pueden perder al desinstalar la app.") }
            .onDisappear { password = ""; confirmation = "" }
        }
    }
}

struct CloudLoadingView: View {
    @EnvironmentObject private var model: AppModel
    @State private var failure: String?
    var body: some View {
        ContentUnavailableView {
            Label(model.loadFailure == nil ? "Abriendo tu libro" : "No se pudo abrir tu libro", systemImage: "icloud")
        } description: {
            Text(model.loadFailure ?? "Descargando y comprobando los datos de tu cuenta. La primera conexión necesita internet.")
            if let failure { Text(failure).foregroundStyle(.red) }
            Text(model.user?.email ?? "").font(.caption)
        } actions: {
            if model.loadFailure == nil { ProgressView() }
            Button("Volver a intentar") { model.reload() }
            Button("Cerrar sesión") { Task { do { try await model.signOut() } catch { failure = error.localizedDescription } } }
        }
    }
}

struct SyncConflictView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var presentations: FinancePresentations
    @State private var choice: Bool?
    @State private var confirm = false
    @State private var busy = false
    @State private var failure: String?
    @State private var settings = false
    var body: some View {
        NavigationStack {
            List {
                Section {
                    Label("Conflicto entre dispositivos", systemImage: "exclamationmark.icloud").font(.headline)
                    Text("Hay dos versiones distintas de tu libro. Ambas se conservan antes de resolver el conflicto. Elige cuál usar; no se mezclarán automáticamente.")
                    Text(model.user?.email ?? "").font(.caption).foregroundStyle(.secondary)
                }
                Section {
                    Button("Conservar la versión de este dispositivo") { choice = true; confirm = true }
                    Button("Usar la versión del servidor") { choice = false; confirm = true }
                }.disabled(busy)
                if busy { ProgressView("Resolviendo…") }
                if let failure { Text(failure).foregroundStyle(.red) }
            }.navigationTitle("Resolver conflicto")
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Ajustes") { settings = true } } }
            .sheet(isPresented: $settings, onDismiss: presentations.didDismiss) { SettingsView().financialSheet() }
            .confirmationDialog("¿Usar esta versión?", isPresented: $confirm, titleVisibility: .visible) {
                Button(choice == true ? "Conservar versión local" : "Usar versión del servidor", role: .destructive) {
                    guard let choice else { return }; busy = true
                    Task {
                        do { try await model.resolveConflict(useLocal: choice) } catch { failure = error.localizedDescription }
                        busy = false
                    }
                }
            } message: { Text(choice == true ? "La versión local sustituirá a la versión del servidor. Las dos versiones anteriores se conservarán como copias de conflicto." : "La versión del servidor sustituirá a la versión local. Las dos versiones anteriores se conservarán como copias de conflicto.") }
        }
    }
}
