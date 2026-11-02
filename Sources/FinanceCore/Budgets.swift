import Foundation

/// Persisted values are SF Symbol names, independent of the presentation framework.
public enum CategoryIcon: String, Codable, CaseIterable, Identifiable {
    case tag, cart, car, bus, bicycle, house, heart, cross, book, graduationcap
    case gift, banknote, briefcase, laptopcomputer, gamecontroller, airplane, suitcase
    case tshirt, pawprint, leaf
    case forkKnife = "fork.knife"
    case cupAndSaucer = "cup.and.saucer"
    case chartLineUptrend = "chart.line.uptrend.xyaxis"
    case creditcard = "creditcard"
    public var id: String { rawValue }
}

/// A recurring monthly limit effective from `month`; nil ends the limit from that month.
public struct CategoryBudget: Codable, Equatable, Identifiable {
    public var id: UUID
    public var categoryID: UUID
    public var month: Date
    public var amount: Int64?
    public init(id: UUID = UUID(), categoryID: UUID, month: Date, amount: Int64?) {
        self.id = id; self.categoryID = categoryID; self.month = month; self.amount = amount
    }
}

public struct CategoryBudgetProgress: Equatable {
    public var categoryID: UUID
    public var spent: Int64
    public var limit: Int64?
    /// Percentage points, deliberately uncapped (150 means 150%).
    public var percentage: Double? { limit.map { Double(spent) / Double($0) * 100 } }
    public var remaining: Int64? { limit.map { $0 - spent } }
}

extension Ledger {
    private func budgetMonth(_ date: Date) throws -> Date {
        guard date.timeIntervalSince1970.isFinite, abs(date.timeIntervalSince1970) <= 100_000_000_000,
              let month = calendar.dateInterval(of: .month, for: date)?.start else {
            throw FinanceError.invalid("Mes de presupuesto inválido.")
        }
        return month
    }

    func validateBudgets() throws {
        guard budgets.count <= 10_000, Set(budgets.map(\.id)).count == budgets.count else {
            throw FinanceError.invalid("Hay demasiados presupuestos o identificadores duplicados.")
        }
        let expenseIDs = Set(categories.filter { $0.kind == .expense }.map(\.id))
        var months: [UUID: Set<Date>] = [:]
        for rule in budgets {
            guard expenseIDs.contains(rule.categoryID),
                  rule.amount.map({ $0 > 0 && $0 <= Money.maximum }) ?? true,
                  try budgetMonth(rule.month) == rule.month,
                  months[rule.categoryID, default: []].insert(rule.month).inserted else {
                throw FinanceError.invalid("El presupuesto debe tener una categoría de gasto, mes único e importe válido.")
            }
        }
    }

    /// Replaces a rule in the same month, retaining its identity and every earlier rule.
    public mutating func setBudget(categoryID: UUID, amount: Int64?, from date: Date) throws {
        try validate()
        let month = try budgetMonth(date)
        var candidate = self
        if let index = candidate.budgets.firstIndex(where: { $0.categoryID == categoryID && $0.month == month }) {
            candidate.budgets[index].amount = amount
        } else {
            candidate.budgets.append(CategoryBudget(categoryID: categoryID, month: month, amount: amount))
        }
        try candidate.validate()
        self = candidate
    }

    private func effectiveBudget(categoryID: UUID, month: Date) -> Int64? {
        budgets.filter { $0.categoryID == categoryID && $0.month <= month }.max { $0.month < $1.month }?.amount
    }

    public func budgetAmount(categoryID: UUID, at date: Date) throws -> Int64? {
        try validate()
        guard categories.contains(where: { $0.id == categoryID && $0.kind == .expense }) else {
            throw FinanceError.invalid("Selecciona una categoría de gasto existente.")
        }
        return effectiveBudget(categoryID: categoryID, month: try budgetMonth(date))
    }

    /// Includes every expense category in ledger order, without rolling unused amounts forward.
    public func budgetProgress(month date: Date) throws -> [CategoryBudgetProgress] {
        let month = try budgetMonth(date)
        let totals = try summary(month: month)
        return categories.filter { $0.kind == .expense }.map {
            CategoryBudgetProgress(categoryID: $0.id, spent: totals.expensesByCategory[$0.id, default: 0], limit: effectiveBudget(categoryID: $0.id, month: month))
        }
    }
}
