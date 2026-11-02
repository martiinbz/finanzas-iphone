import SwiftUI
import UniformTypeIdentifiers
import FinanceCore

struct FinanceDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.json, .commaSeparatedText] }
    var data: Data
    init(data: Data) { self.data = data }
    init(configuration: ReadConfiguration) throws { data = configuration.file.regularFileContents ?? Data() }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: data) }
}
private struct ImportEnvelope: Decodable { let version: Int; let ledger: Ledger }
struct SettingsView: View {
    @EnvironmentObject private var model: AppModel
    @Environment(\.dismiss) private var dismiss
    @State private var exporting = false
    @State private var importing = false
    @State private var document = FinanceDocument(data: Data())
    @State private var exportType = UTType.json
    @State private var pendingImport: Data?
    @State private var confirmImport = false
    @State private var failure: String?
    @State private var restored = false
    @State private var confirmLogout = false
    @State private var confirmMigration = false
    @State private var loggingOut = false
    var body: some View {
        NavigationStack {
            List {
                PendingQuickExpenseNotice()
                Section("Tu cuenta") {
                    Text(model.user?.email ?? "").textSelection(.enabled)
                    LabeledContent("Estado", value: model.syncDescription)
                    if let date = model.confirmedAt {
                        LabeledContent("Último guardado en el servidor") { Text(date, format: .dateTime.day().month().year().hour().minute()) }
                    } else { Text("Todavía no hay un guardado confirmado en el servidor.").font(.caption).foregroundStyle(.secondary) }
                    Button("Sincronizar ahora", systemImage: "arrow.triangle.2.circlepath") { Task { await model.synchronize() } }
                    Text("Los cambios pendientes solo están en este dispositivo. Comprueba el estado antes de desinstalar la app.").font(.caption).foregroundStyle(.secondary)
                    Button("Cerrar sesión", role: .destructive) {
                        if model.isDirty { confirmLogout = true } else { logout(allowPending: false) }
                    }.disabled(loggingOut).accessibilityIdentifier("signOutButton")
                }
                if model.legacyAvailable {
                    Section("Libro de la versión local") {
                        Text("Hay un libro de la versión anterior en este dispositivo. Puedes asociarlo a esta cuenta de forma explícita.").font(.subheadline)
                        Button("Importar libro local anterior") { confirmMigration = true }
                    }
                }
                Section("Datos y copias de seguridad") {
                    Button("Exportar copia completa JSON", systemImage: "square.and.arrow.up") { export(csv: false) }.disabled(model.loadFailure != nil)
                    Button("Exportar movimientos CSV", systemImage: "tablecells") { export(csv: true) }.disabled(model.loadFailure != nil)
                    Button("Restaurar copia JSON", systemImage: "square.and.arrow.down") { importing = true }
                    Text("Guarda una copia JSON en Archivos antes de restaurar. La restauración reemplaza todas las cuentas, categorías y movimientos. El CSV sirve para consulta; no es una copia restaurable.").font(.caption).foregroundStyle(.secondary)
                }
                if model.loadFailure == nil { Section { NavigationLink("Gestionar categorías") { CategoriesView() } } }
                Section("Registro rápido con Atajos") {
                    Text("1. Abre Atajos y crea un atajo.\n2. Añade solo la acción Abrir nuevo gasto de Finanzas.\n3. En Ajustes → Accesibilidad → Tocar → Tocar atrás → Tocar dos veces, elige tu atajo.")
                    Text("Si tu atajo antiguo pregunta por importe, concepto o categoría, reemplaza esas preguntas por la única acción Abrir nuevo gasto. El registro se completa en la app.").font(.subheadline)
                    Text("También puedes abrir el formulario con misfinanzas://new-expense.").font(.caption).foregroundStyle(.secondary)
                    Text("Wallet · Experimental").font(.headline)
                    Text("Si tu iPhone ofrece una automatización de transacción de Wallet, comprueba qué campos entrega antes de conectarla a la acción. Wallet no proporciona aquí un historial bancario ni garantiza el importe. Revisa cada registro y evita ejecutar dos automatizaciones para el mismo pago.").font(.subheadline).foregroundStyle(.secondary)
                }
                Section("Privacidad") { Text("Tu libro se conserva en este iPhone y se sincroniza con el servidor bajo tu cuenta. No se comparte con otros usuarios. El servicio puede procesar su contenido: no es cifrado de extremo a extremo. Sin publicidad, seguimiento ni conexión bancaria. Las copias exportadas contienen tus datos financieros; guárdalas en un lugar privado.").font(.subheadline) }
                if let failure { Section { Text(failure).foregroundStyle(.red) } }
            }.navigationTitle("Ajustes")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Cerrar") { dismiss() } } }
            .confirmationDialog("¿Cerrar sesión con cambios pendientes?", isPresented: $confirmLogout, titleVisibility: .visible) {
                Button("Conservar pendientes aquí y cerrar sesión", role: .destructive) { logout(allowPending: true) }.accessibilityIdentifier("preservePendingSignOut")
                Button("Cancelar", role: .cancel) {}
            } message: { Text("Los cambios pendientes seguirán en este dispositivo para esta cuenta. Se pueden perder si desinstalas la app. Cancela y pulsa Sincronizar ahora si quieres guardarlos primero en el servidor.") }
            .confirmationDialog("¿Importar el libro local a esta cuenta?", isPresented: $confirmMigration, titleVisibility: .visible) {
                Button("Importar y reemplazar libro de la cuenta", role: .destructive) {
                    do { try model.importLegacy(); failure = nil } catch { failure = error.localizedDescription }
                }
                Button("Cancelar", role: .cancel) {}
            } message: { Text("Cuenta: \(model.user?.email ?? ""). Se reemplazará el libro actual de esta cuenta, incluido el remoto al sincronizar. No se mezclarán los datos. Exporta antes una copia de la cuenta si tiene movimientos. El archivo local original se conserva y queda asociado a este usuario.") }
            .fileExporter(isPresented: $exporting, document: document, contentType: exportType, defaultFilename: exportType == .json ? "Finanzas-copia" : "Finanzas-movimientos") { result in
                if case .failure(let error) = result { failure = error.localizedDescription }
            }
            .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in
                do {
                    let url = try result.get()
                    let access = url.startAccessingSecurityScopedResource()
                    defer { if access { url.stopAccessingSecurityScopedResource() } }
                    let values = try url.resourceValues(forKeys: [.fileSizeKey])
                    guard (values.fileSize ?? 0) <= 25_000_000 else { throw FinanceError.invalid("La copia supera el tamaño permitido.") }
                    let data = try Data(contentsOf: url)
                    guard data.count <= 25_000_000 else { throw FinanceError.invalid("La copia supera el tamaño permitido.") }
                    let decoder = JSONDecoder(); decoder.dateDecodingStrategy = .iso8601
                    let envelope = try decoder.decode(ImportEnvelope.self, from: data)
                    guard envelope.version == 1 else { throw FinanceError.invalid("Versión de copia no compatible.") }
                    try envelope.ledger.validate()
                    pendingImport = data; confirmImport = true; failure = nil
                } catch { failure = "No se pudo abrir la copia: \(error.localizedDescription)" }
            }
            .alert("¿Reemplazar todos los datos?", isPresented: $confirmImport) {
                Button("Cancelar", role: .cancel) { pendingImport = nil }
                Button("Reemplazar", role: .destructive) {
                    guard let data = pendingImport else { return }
                    do { try model.restore(data); restored = true; failure = nil } catch { failure = error.localizedDescription }
                    pendingImport = nil
                }
            } message: { Text("La copia ha superado la validación. Todos los datos actuales se reemplazarán. Asegúrate de haber exportado antes tu copia de seguridad.") }
            .alert("Copia restaurada", isPresented: $restored) { Button("Aceptar", role: .cancel) {} } message: { Text("Tus cuentas y movimientos ya están disponibles.") }
        }
    }
    private func logout(allowPending: Bool) {
        loggingOut = true
        Task {
            do { try await model.signOut(allowPending: allowPending) } catch { failure = error.localizedDescription }
            loggingOut = false
        }
    }
    private func export(csv: Bool) {
        do { let data = try (csv ? model.csv() : model.backup()); document = FinanceDocument(data: data); exportType = csv ? .commaSeparatedText : .json; exporting = true; failure = nil }
        catch { failure = error.localizedDescription }
    }
}
struct CategoriesView: View {
    @EnvironmentObject private var model: AppModel
    @EnvironmentObject private var presentations: FinancePresentations
    @State private var selected: FinanceCore.Category?
    @State private var creating = false
    @State private var deleting: FinanceCore.Category?
    @State private var failure: String?
    var body: some View {
        List {
            PendingQuickExpenseNotice()
            ForEach([EntryKind.expense, EntryKind.income]) { kind in
                Section(kind == .expense ? "Gastos" : "Ingresos") {
                    ForEach(model.ledger.categories.filter { $0.kind == kind }) { category in
                        Button { selected = category } label: { CategoryLabel(category: category) }.foregroundStyle(.primary).accessibilityIdentifier("category-" + category.name)
                            .swipeActions { Button("Eliminar", role: .destructive) { deleting = category } }
                    }
                }
            }
            Button("Nueva categoría", systemImage: "plus") { creating = true }
            if let failure { Text(failure).foregroundStyle(.red) }
        }.navigationTitle("Categorías")
        .sheet(item: $selected, onDismiss: presentations.didDismiss) { CategoryEditor(category: $0).financialSheet() }
        .sheet(isPresented: $creating, onDismiss: presentations.didDismiss) { CategoryEditor().financialSheet() }
        .confirmationDialog("¿Eliminar esta categoría?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }), titleVisibility: .visible) {
            Button("Eliminar", role: .destructive) { if let deleting { do { try model.commit { try $0.deleteCategory(deleting.id) }; failure = nil } catch { failure = error.localizedDescription } }; deleting = nil }
        } message: { Text("Las categorías utilizadas se conservan. Reasigna sus movimientos antes de eliminarlas.") }
    }
}
struct CategoryEditor: View {
    @EnvironmentObject private var model: AppModel
    @Environment(\.dismiss) private var dismiss
    private let original: FinanceCore.Category?
    @State private var name: String
    @State private var kind: EntryKind
    @State private var icon: CategoryIcon
    @State private var failure: String?
    init(category: FinanceCore.Category? = nil) {
        original = category
        _name = State(initialValue: category?.name ?? "")
        _kind = State(initialValue: category?.kind ?? .expense)
        _icon = State(initialValue: category?.resolvedIcon ?? .tag)
    }
    var body: some View {
        NavigationStack {
            Form {
                PendingQuickExpenseNotice()
                TextField("Nombre", text: $name).accessibilityIdentifier("categoryName")
                if original == nil { Picker("Tipo", selection: $kind) { Text("Gasto").tag(EntryKind.expense); Text("Ingreso").tag(EntryKind.income) } }
                Section("Icono") {
                    LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 3), spacing: 12) {
                        ForEach(CategoryIcon.allCases) { choice in
                            Button { icon = choice } label: {
                                VStack(spacing: 7) {
                                    Image(systemName: choice.rawValue).font(.title2)
                                    Text(choice.title).font(.caption).lineLimit(1).minimumScaleFactor(0.6)
                                }
                                .frame(maxWidth: .infinity, minHeight: 64)
                                .foregroundStyle(icon == choice ? Color.financeGreen : Color.primary)
                                .background(icon == choice ? Color.financeGreen.opacity(0.15) : Color.secondary.opacity(0.05), in: RoundedRectangle(cornerRadius: 10))
                                .overlay { RoundedRectangle(cornerRadius: 10).stroke(icon == choice ? Color.financeGreen : Color.clear, lineWidth: 2) }
                            }.buttonStyle(.plain)
                                .accessibilityLabel(choice.title).accessibilityIdentifier("icon-" + choice.rawValue)
                                .accessibilityAddTraits(icon == choice ? .isSelected : [])
                        }
                    }
                }
                if let failure { Text(failure).foregroundStyle(.red) }
            }.navigationTitle(original == nil ? "Nueva categoría" : "Editar categoría")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Guardar") {
                        do {
                            // Retain legacy nil icons on a rename; the presentation resolves nil to tag.
                            let savedIcon: CategoryIcon? = original != nil && icon == original?.resolvedIcon ? original?.icon : icon
                            let category = FinanceCore.Category(id: original?.id ?? UUID(), name: name.trimmingCharacters(in: .whitespacesAndNewlines), kind: kind, icon: savedIcon)
                            try model.commit { try $0.upsert(category) }; dismiss()
                        } catch { failure = error.localizedDescription }
                    }.accessibilityIdentifier("saveCategory")
                }
            }
        }
    }
}
