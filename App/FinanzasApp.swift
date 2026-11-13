import SwiftUI
import AppIntents
import UIKit
import FinanceCore
import FinanceSync

@main
struct FinanzasApp: App {
    @StateObject private var model = AppModel.shared
    var body: some Scene {
        WindowGroup {
            FinanceRootView()
                .environmentObject(model)
                .tint(.financeGreen)
                .environment(\.locale, Locale(identifier: "es_ES"))
                .environment(\.calendar, model.ledger.calendar)
                .environment(\.timeZone, model.ledger.calendar.timeZone)
        }
    }
}

struct FinanceRootView: View {
    @EnvironmentObject private var model: AppModel
    @Environment(\.scenePhase) private var scenePhase
    @State private var tab = 0
    @State private var adding = false
    @StateObject private var presentations = FinancePresentations()
    @State private var quickAdding = false
    @State private var quickSession = UUID()
    @State private var settings = false
    @State private var today = Date()
    var body: some View {
        Group {
            if model.passwordRecovery {
                PasswordRecoveryView()
            } else if model.user == nil {
                AuthenticationView()
            } else if !model.isReady {
                CloudLoadingView()
            } else if model.syncStatus == .conflict {
                SyncConflictView()
            } else {
                VStack(spacing: 0) {
                    TabView(selection: $tab) {
                        page("Inicio") { HomeView(today: today, onQuickExpense: requestQuickExpense) }.tabItem { Label("Inicio", systemImage: "house") }.tag(0)
                        page("Cuentas") { AccountsView(today: today) }.tabItem { Label("Cuentas", systemImage: "creditcard") }.tag(1)
                        page("Presupuestos") { BudgetsView() }.tabItem { Label("Presupuestos", systemImage: "chart.bar") }.tag(2)
                        page("Resumen") { SummaryView(today: today) }.tabItem { Label("Resumen", systemImage: "chart.pie") }.tag(3)
                    }
                    .toolbar(.hidden, for: .tabBar)
                navigationBar
                }
                .safeAreaInset(edge: .top, spacing: 0) {
                    if model.syncStatus != .synced {
                        Button { settings = true } label: {
                            Label(model.syncDescription, systemImage: "icloud")
                                .font(.caption).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal).padding(.vertical, 8)
                        }.buttonStyle(.plain).background(Color.financeGreen.opacity(0.08)).accessibilityLabel(model.syncDescription + ". Abrir ajustes")
                    }
                }
            }
        }
        .id(model.user?.id)
        .financialSheet(isPresented: $adding) { MovementEditor().environmentObject(model) }
        .financialSheet(isPresented: $quickAdding, quickExpense: true) { QuickExpenseView().id(quickSession).environmentObject(model) }
        .financialSheet(isPresented: $settings) { SettingsView().environmentObject(model) }
        .alert("No se pudo guardar", isPresented: Binding(get: { model.errorMessage != nil }, set: { if !$0 { model.errorMessage = nil } })) { Button("Aceptar") { model.errorMessage = nil } } message: { Text(model.errorMessage ?? "") }
        .onAppear { consumeQuickAdd() }
        .onChange(of: model.isReady) { _, ready in
            if ready { FinanceShortcuts.updateAppShortcutParameters() }
        }
        .onChange(of: model.ledger.categories) { _, _ in
            if model.isReady { FinanceShortcuts.updateAppShortcutParameters() }
        }
        .onOpenURL { url in
            guard url.scheme == "misfinanzas" else { return }
            if url.host == "auth" {
                presentations.cancelPending(); adding = false; quickAdding = false; settings = false
                Task { await model.handleAuthURL(url) }
            } else if url.host == "new-expense", model.user != nil, model.isReady, !model.passwordRecovery, model.syncStatus != .conflict {
                requestQuickExpense()
            }
        }
        .onChange(of: model.user?.id) { _, _ in presentations.reset(); adding = false; quickAdding = false; settings = false; tab = 0 }
        .onChange(of: model.passwordRecovery) { _, recovery in if recovery { presentations.reset(); adding = false; quickAdding = false; settings = false } }
        .onChange(of: model.syncStatus) { _, status in if status == .conflict { presentations.reset(); adding = false; quickAdding = false; settings = false } }
        .environmentObject(presentations)
        .onChange(of: presentations.readyRequest) { _, request in
            guard request != nil else { return }
            guard model.user != nil, model.isReady, !model.passwordRecovery, model.syncStatus != .conflict else { presentations.cancelPending(); return }
            openQuickExpense()
        }
        .onChange(of: model.quickAddRequested) { _, _ in consumeQuickAdd() }
        .onChange(of: scenePhase) { _, phase in if phase == .active { today = Date(); consumeQuickAdd() } }
        .task(id: scenePhase) {
            guard scenePhase == .active else { return }
            while !Task.isCancelled {
                await model.synchronize()
                do { try await Task.sleep(for: .seconds(30)) } catch { break }
            }
        }
    }
    private func consumeQuickAdd() {
        guard model.quickAddRequested else { return }
        model.quickAddRequested = false
        if model.user != nil, model.isReady, !model.passwordRecovery, model.syncStatus != .conflict { requestQuickExpense() }
    }
    private func requestQuickExpense() {
        guard !quickAdding else { return }
        presentations.requestQuickExpense()
    }
    private func openQuickExpense() {
        quickSession = UUID()
        quickAdding = true
    }
    private var navigationBar: some View {
        HStack(alignment: .center, spacing: 0) {
            navigationButton("Inicio", icon: "house", index: 0)
            navigationButton("Cuentas", icon: "creditcard", index: 1)
            Button { adding = true } label: {
                Image(systemName: "plus").font(.title2.bold()).foregroundStyle(Color(uiColor: .systemBackground))
                    .frame(width: 54, height: 54).background(Color.financeGreen.gradient, in: Circle())
            }
            .accessibilityLabel("Añadir movimiento").accessibilityIdentifier("addMovement")
            .frame(minWidth: 60, minHeight: 60)
            navigationButton("Presupuestos", icon: "chart.bar", index: 2)
            navigationButton("Resumen", icon: "chart.pie", index: 3)
        }
        .padding(.horizontal, 5).padding(.vertical, 6)
        .background(.regularMaterial)
        .overlay(alignment: .top) { Divider() }
    }
    private func navigationButton(_ title: String, icon: String, index: Int) -> some View {
        Button { tab = index } label: {
            VStack(spacing: 4) {
                Image(systemName: icon).font(.system(size: 20))
                Text(title).font(.caption2).multilineTextAlignment(.center)
            }
            .frame(maxWidth: .infinity, minHeight: 52)
            .foregroundStyle(tab == index ? Color.financeGreen : Color.secondary)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityLabel(title)
        .accessibilityAddTraits(tab == index ? .isSelected : [])
    }
    private func page<Content: View>(_ title: String, @ViewBuilder content: () -> Content) -> some View {
        NavigationStack { content().environmentObject(model).navigationTitle(title).toolbar(.hidden, for: .tabBar).toolbar { ToolbarItem(placement: .topBarTrailing) { Button { settings = true } label: { Image(systemName: "gearshape") }.accessibilityLabel("Ajustes") } } }
    }
}

extension AccountType {
    var title: String { switch self { case .bank: "Banco"; case .cash: "Efectivo"; case .investment: "Inversión" } }
    var icon: String { switch self { case .bank: "building.columns"; case .cash: "banknote"; case .investment: "chart.line.uptrend.xyaxis" } }
}
extension EntryKind {
    var color: Color { switch self { case .expense: .red; case .income: .financeGreen; case .transfer, .valuation: .secondary } }
    var title: String { switch self { case .income: "Ingreso"; case .expense: "Gasto"; case .transfer: "Transferencia"; case .valuation: "Valoración" } }
    var icon: String { switch self { case .income: "arrow.down.left"; case .expense: "arrow.up.right"; case .transfer: "arrow.left.arrow.right"; case .valuation: "chart.line.uptrend.xyaxis" } }
}
func inputMoney(_ cents: Int64) -> String {
    let magnitude = abs(cents)
    return "\(cents < 0 ? "-" : "")\(magnitude / 100),\(String(format: "%02lld", magnitude % 100))"
}
func signedMoney(_ text: String) throws -> Int64 {
    let s = text.trimmingCharacters(in: .whitespacesAndNewlines)
    let negative = s.hasPrefix("-")
    let unsigned = negative ? String(s.dropFirst()) : s
    if ["0", "0,0", "0,00", "0.0", "0.00"].contains(unsigned) { return 0 }
    let amount = try Money.parse(unsigned)
    return negative ? -amount : amount
}
struct CalculatedMoney: View {
    let result: Result<Int64, Error>
    var identifier = ""
    var body: some View {
        switch result {
        case .success(let value): Text(Money.format(value)).accessibilityIdentifier(identifier)
        case .failure(let error): VStack(alignment: .leading) { Text("No disponible"); Text(error.localizedDescription).font(.caption) }.foregroundStyle(.red)
        }
    }
}
struct EntryRow: View {
    @EnvironmentObject private var model: AppModel
    let entry: Entry
    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: entry.categoryID.flatMap { id in model.ledger.categories.first { $0.id == id }?.resolvedIcon.rawValue } ?? entry.kind.icon).foregroundStyle(entry.kind.color).frame(width: 32, height: 32).background(Color.financeGreen.opacity(0.08), in: RoundedRectangle(cornerRadius: 10))
            VStack(alignment: .leading, spacing: 4) {
                Text(entry.concept).foregroundStyle(.primary)
                Text("\(model.ledger.accounts.first { $0.id == entry.accountID }?.name ?? "Cuenta") · \(entry.date.formatted(Date.FormatStyle(date: .abbreviated, time: .omitted, locale: Locale(identifier: "es_ES"), calendar: model.ledger.calendar, timeZone: model.ledger.calendar.timeZone)))").font(.caption).foregroundStyle(.secondary)
                Text(entry.kind.title + (entry.categoryID.flatMap { id in model.ledger.categories.first { $0.id == id }?.name }.map { " · " + $0 } ?? "")).font(.caption).foregroundStyle(.secondary)
                if entry.kind == .valuation {
                    HStack(spacing: 4) {
                        Text("Ajuste de valor:")
                        CalculatedMoney(result: Result { try model.ledger.valuationAdjustment(entryID: entry.id) })
                    }.font(.caption).foregroundStyle(.secondary)
                }
            }
            Spacer()
            Text((entry.kind == .expense ? "−" : entry.kind == .income ? "+" : "") + Money.format(entry.amount)).font(.subheadline.weight(.semibold)).foregroundStyle(entry.kind.color)
        }.padding(.vertical, 5)
    }
}
func percentageText(_ value: Double) -> String {
    value.formatted(.number.precision(.fractionLength(0)).locale(Locale(identifier: "es_ES")))
}
func monthTitle(_ date: Date, calendar: Calendar) -> String {
    var style = Date.FormatStyle().locale(Locale(identifier: "es_ES")).month(.wide).year()
    style.calendar = calendar
    style.timeZone = calendar.timeZone
    return date.formatted(style)
}
struct MonthPicker: View {
    @Environment(\.calendar) private var calendar
    @Binding var month: Date
    var body: some View {
        HStack {
            Button { move(-1) } label: { Image(systemName: "chevron.left") }.accessibilityLabel("Mes anterior")
            Spacer()
            Text(month.formatted(monthStyle)).font(.headline)
            Spacer()
            Button { move(1) } label: { Image(systemName: "chevron.right") }.accessibilityLabel("Mes siguiente")
        }
    }
    private var monthStyle: Date.FormatStyle {
        var style = Date.FormatStyle().locale(Locale(identifier: "es_ES")).month(.wide).year()
        style.calendar = calendar
        style.timeZone = calendar.timeZone
        return style
    }
    private func move(_ delta: Int) { if let value = calendar.date(byAdding: .month, value: delta, to: month) { month = value } }
}

extension Color {
    static let financeGreen = Color(uiColor: UIColor { traits in
        if traits.userInterfaceStyle == .dark {
            return UIColor(red: 135.0 / 255, green: 215.0 / 255, blue: 176.0 / 255, alpha: 1)
        }
        return UIColor(red: 22.0 / 255, green: 92.0 / 255, blue: 64.0 / 255, alpha: 1)
    })
}
