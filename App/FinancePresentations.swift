import SwiftUI

/// Defers an external quick-entry request until every financial sheet has finished dismissing.
@MainActor
final class FinancePresentations: ObservableObject {
    @Published private(set) var pendingQuickExpense = false
    @Published private(set) var readyRequest: UUID?
    private var sheets: [UUID: Bool] = [:]

    func register(_ id: UUID, quickExpense: Bool) { sheets[id] = quickExpense }
    func unregister(_ id: UUID) { sheets.removeValue(forKey: id) }
    func requestQuickExpense() {
        // Repeated requests must leave an existing quick-entry draft intact.
        guard !sheets.values.contains(true) else { return }
        pendingQuickExpense = true
        if sheets.isEmpty { deliver() }
    }
    /// Called from SwiftUI's sheet onDismiss, after the presentation animation completes.
    func didDismiss() {
        if sheets.isEmpty && pendingQuickExpense { deliver() }
    }
    func cancelPending() { pendingQuickExpense = false; readyRequest = nil }
    private func deliver() { pendingQuickExpense = false; readyRequest = UUID() }
}

private struct FinancialSheetModifier: ViewModifier {
    @EnvironmentObject private var presentations: FinancePresentations
    @State private var registrationID = UUID()
    var quickExpense: Bool
    func body(content: Content) -> some View {
        content
            .onAppear { presentations.register(registrationID, quickExpense: quickExpense) }
            .onDisappear { presentations.unregister(registrationID) }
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
    func financialSheet(quickExpense: Bool = false) -> some View {
        modifier(FinancialSheetModifier(quickExpense: quickExpense))
    }
}
