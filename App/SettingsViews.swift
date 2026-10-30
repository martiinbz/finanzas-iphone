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
    var body: some View {
        NavigationStack {
            List {
                Section("Datos y copias de seguridad") {
                    Button("Exportar copia completa JSON", systemImage: "square.and.arrow.up") { export(csv: false) }.disabled(model.loadFailure != nil)
                    Button("Exportar movimientos CSV", systemImage: "tablecells") { export(csv: true) }.disabled(model.loadFailure != nil)
                    Button("Restaurar copia JSON", systemImage: "square.and.arrow.down") { importing = true }
                    Text("Guarda una copia JSON en Archivos antes de restaurar. La restauración reemplaza todas las cuentas, categorías y movimientos. El CSV sirve para consulta; no es una copia restaurable.").font(.caption).foregroundStyle(.secondary)
                }
                if model.loadFailure == nil { Section { NavigationLink("Gestionar categorías") { CategoriesView() } } }
                Section("Registro rápido con Atajos") {
                    Text("1. Abre Atajos y crea un atajo.\n2. Añade la acción de Finanzas para registrar un movimiento y elige tipo, cuenta y categoría. Usa «Preguntar cada vez» para importe y concepto.\n3. En Ajustes → Accesibilidad → Tocar → Tocar atrás → Tocar dos veces, elige tu atajo.")
                    Text("También puedes abrir el formulario de gasto con la acción Abrir URL y misfinanzas://new-expense.").font(.subheadline)
                    Text("Wallet · Experimental").font(.headline)
                    Text("Si tu iPhone ofrece una automatización de transacción de Wallet, comprueba qué campos entrega antes de conectarla a la acción. Wallet no proporciona aquí un historial bancario ni garantiza el importe. Revisa cada registro y evita ejecutar dos automatizaciones para el mismo pago.").font(.subheadline).foregroundStyle(.secondary)
                }
                Section("Privacidad") { Text("Datos locales en tu iPhone. Sin cuenta, publicidad ni conexión bancaria. Las copias exportadas contienen tus datos financieros: guárdalas en un lugar privado.").font(.subheadline) }
                if let failure { Section { Text(failure).foregroundStyle(.red) } }
            }.navigationTitle("Ajustes")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Cerrar") { dismiss() } } }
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
    private func export(csv: Bool) {
        do { let data = try (csv ? model.csv() : model.backup()); document = FinanceDocument(data: data); exportType = csv ? .commaSeparatedText : .json; exporting = true; failure = nil }
        catch { failure = error.localizedDescription }
    }
}
struct CategoriesView: View {
    @EnvironmentObject private var model: AppModel
    @State private var selected: FinanceCore.Category?
    @State private var creating = false
    @State private var deleting: FinanceCore.Category?
    @State private var failure: String?
    var body: some View {
        List {
            ForEach([EntryKind.expense, EntryKind.income]) { kind in
                Section(kind == .expense ? "Gastos" : "Ingresos") {
                    ForEach(model.ledger.categories.filter { $0.kind == kind }) { category in
                        Button(category.name) { selected = category }.foregroundStyle(.primary)
                            .swipeActions { Button("Eliminar", role: .destructive) { deleting = category } }
                    }
                }
            }
            Button("Nueva categoría", systemImage: "plus") { creating = true }
            if let failure { Text(failure).foregroundStyle(.red) }
        }.navigationTitle("Categorías")
        .sheet(item: $selected) { CategoryEditor(category: $0) }
        .sheet(isPresented: $creating) { CategoryEditor() }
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
    @State private var failure: String?
    init(category: FinanceCore.Category? = nil) { original = category; _name = State(initialValue: category?.name ?? ""); _kind = State(initialValue: category?.kind ?? .expense) }
    var body: some View {
        NavigationStack {
            Form {
                TextField("Nombre", text: $name)
                if original == nil { Picker("Tipo", selection: $kind) { Text("Gasto").tag(EntryKind.expense); Text("Ingreso").tag(EntryKind.income) } }
                if let failure { Text(failure).foregroundStyle(.red) }
            }.navigationTitle(original == nil ? "Nueva categoría" : "Renombrar categoría")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancelar") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Guardar") {
                        do { let category = FinanceCore.Category(id: original?.id ?? UUID(), name: name.trimmingCharacters(in: .whitespacesAndNewlines), kind: kind); try model.commit { try $0.upsert(category) }; dismiss() }
                        catch { failure = error.localizedDescription }
                    }
                }
            }
        }
    }
}

