import SwiftUI

/// Defers external quick entry until the last financial presentation has actually dismissed.
@MainActor
final class FinancePresentations: ObservableObject {
    @Published private(set) var pendingQuickExpense = false
    @Published private(set) var readyRequest: UUID?
    private var sheets: [UUID: Bool] = [:]

    func register(_ id: UUID, quickExpense: Bool) { sheets[id] = quickExpense }
    func requestQuickExpense() {
        guard !sheets.values.contains(true) else { return }
        pendingQuickExpense = true
        if sheets.isEmpty { deliver() }
    }
    /// The owning sheet calls this with its exact token after its dismissal animation.
    func didDismiss(_ id: UUID) {
        sheets.removeValue(forKey: id)
        if sheets.isEmpty && pendingQuickExpense { deliver() }
    }
    /// An auth URL can fail or leave the same user active, so retain live sheet ownership.
    func cancelPending() { pendingQuickExpense = false; readyRequest = nil }
    /// Actual authentication boundaries remove the financial presentation tree.
    func reset() { cancelPending(); sheets.removeAll() }
    private func deliver() { pendingQuickExpense = false; readyRequest = UUID() }
}

private struct BooleanFinancialSheet<Sheet: View>: ViewModifier {
    @EnvironmentObject private var presentations: FinancePresentations
    @Binding var isPresented: Bool
    let quickExpense: Bool
    let sheetContent: () -> Sheet
    @State private var token = UUID()
    init(isPresented: Binding<Bool>, quickExpense: Bool, sheetContent: @escaping () -> Sheet) {
        _isPresented = isPresented; self.quickExpense = quickExpense; self.sheetContent = sheetContent
    }
    func body(content: Content) -> some View {
        content.sheet(isPresented: $isPresented, onDismiss: { presentations.didDismiss(token) }) {
            sheetContent().onAppear { presentations.register(token, quickExpense: quickExpense) }
        }
    }
}
private struct ItemFinancialSheet<Item: Identifiable, Sheet: View>: ViewModifier {
    @EnvironmentObject private var presentations: FinancePresentations
    @Binding var item: Item?
    let sheetContent: (Item) -> Sheet
    @State private var token = UUID()
    init(item: Binding<Item?>, sheetContent: @escaping (Item) -> Sheet) {
        _item = item; self.sheetContent = sheetContent
    }
    func body(content: Content) -> some View {
        content.sheet(item: $item, onDismiss: { presentations.didDismiss(token) }) { value in
            sheetContent(value).onAppear { presentations.register(token, quickExpense: false) }
        }
    }
}

/// A native form row keeps the pending notice clear of navigation controls.
struct PendingQuickExpenseNotice: View {
    @EnvironmentObject private var presentations: FinancePresentations
    var body: some View {
        if presentations.pendingQuickExpense {
            Text("Nuevo gasto pendiente. Guarda o cancela el formulario, o cierra esta pantalla, para continuar.")
                .font(.caption).padding(.vertical, 4)
                .listRowBackground(Color.financeGreen.opacity(0.1))
                .accessibilityIdentifier("pendingQuickExpense")
        }
    }
}
extension View {
    func financialSheet<Sheet: View>(isPresented: Binding<Bool>, quickExpense: Bool = false, @ViewBuilder content: @escaping () -> Sheet) -> some View {
        modifier(BooleanFinancialSheet(isPresented: isPresented, quickExpense: quickExpense, sheetContent: content))
    }
    func financialSheet<Item: Identifiable, Sheet: View>(item: Binding<Item?>, @ViewBuilder content: @escaping (Item) -> Sheet) -> some View {
        modifier(ItemFinancialSheet(item: item, sheetContent: content))
    }
}
