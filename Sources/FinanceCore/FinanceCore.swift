import Foundation

public enum FinanceError: LocalizedError, Equatable {
    case invalid(String)
    public var errorDescription: String? { if case let .invalid(message) = self { return message }; return nil }
}

public enum Money {
    public static let maximum: Int64 = 1_000_000_000_000
    /// Native Shortcuts numeric fields use Double; validate their decimal representation without rounding.
    public static func parse(_ value: Double) throws -> Int64 {
        guard value.isFinite else { throw FinanceError.invalid("Introduce un importe válido y positivo.") }
        let decimal = String(value)
        // A numeric decimal dot must never be interpreted as a Spanish thousands separator.
        if let point = decimal.firstIndex(of: "."), decimal.distance(from: decimal.index(after: point), to: decimal.endIndex) > 2 {
            throw FinanceError.invalid("Usa como máximo dos decimales.")
        }
        return try parse(decimal)
    }
    /// Accepts Spanish grouping/decimal commas and ungrouped decimal dots. Never uses floating point.
    public static func parse(_ text: String) throws -> Int64 {
        let s = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !s.isEmpty, s.allSatisfy({ "0123456789.,".contains($0) }) else { throw FinanceError.invalid("Introduce un importe válido y positivo.") }
        var whole: String; var fraction = ""
        if s.contains(",") {
            let parts = s.components(separatedBy: ",")
            guard parts.count == 2 else { throw FinanceError.invalid("Importe inválido.") }
            whole = try ungroup(parts[0]); fraction = parts[1]
            guard (1...2).contains(fraction.count), fraction.allSatisfy({ $0.isASCII && $0.isNumber }) else { throw FinanceError.invalid("Usa como máximo dos decimales.") }
        } else {
            let parts = s.components(separatedBy: ".")
            if parts.count == 2 && (1...2).contains(parts[1].count) { whole = parts[0]; fraction = parts[1] }
            else { whole = try ungroup(s) }
        }
        guard !whole.isEmpty, whole.allSatisfy({ $0.isASCII && $0.isNumber }), let euros = Int64(whole), euros <= maximum / 100 else { throw FinanceError.invalid("El importe supera el límite permitido.") }
        let decimal = fraction.isEmpty ? 0 : Int64(fraction + (fraction.count == 1 ? "0" : ""))!
        let cents = euros * 100 + decimal
        guard cents > 0, cents <= maximum else { throw FinanceError.invalid("El importe debe ser positivo y estar dentro del límite.") }
        return cents
    }
    private static func ungroup(_ s: String) throws -> String {
        let groups = s.components(separatedBy: ".")
        if groups.count > 1 {
            guard (1...3).contains(groups[0].count), groups.dropFirst().allSatisfy({ $0.count == 3 }) else { throw FinanceError.invalid("Separadores de miles incorrectos.") }
        }
        return groups.joined()
    }
    public static func format(_ cents: Int64) -> String {
        let formatter = NumberFormatter(); formatter.locale = Locale(identifier: "es_ES"); formatter.numberStyle = .currency; formatter.currencyCode = "EUR"
        return formatter.string(from: NSDecimalNumber(value: cents).dividing(by: 100)) ?? "\(cents) céntimos"
    }
}

public enum AccountType: String, Codable, CaseIterable, Identifiable { case bank, cash, investment; public var id: String { rawValue } }
public enum EntryKind: String, Codable, CaseIterable, Identifiable { case income, expense, transfer, valuation; public var id: String { rawValue } }
public struct Account: Codable, Equatable, Identifiable {
    public var id: UUID; public var name: String; public var type: AccountType; public var openingDate: Date; public var initialBalance: Int64; public var isArchived: Bool
    public init(id: UUID = UUID(), name: String, type: AccountType, openingDate: Date, initialBalance: Int64, isArchived: Bool = false) { self.id = id; self.name = name; self.type = type; self.openingDate = openingDate; self.initialBalance = initialBalance; self.isArchived = isArchived }
}
public struct Category: Codable, Equatable, Identifiable {
    public var id: UUID; public var name: String; public var kind: EntryKind; public var icon: CategoryIcon?
    public var resolvedIcon: CategoryIcon { icon ?? .tag }
    public init(id: UUID = UUID(), name: String, kind: EntryKind, icon: CategoryIcon? = nil) { self.id = id; self.name = name; self.kind = kind; self.icon = icon }
    public static var defaults: [Category] {
        let expenses = ["Alimentación", "Restaurantes", "Transporte", "Ocio", "Hogar", "Otros"]
        let incomes = ["Nómina", "Trabajo extra", "Dividendos", "Regalos", "Otros ingresos"]
        let icons: [CategoryIcon] = [.cart, .forkKnife, .car, .gamecontroller, .house, .tag, .briefcase, .laptopcomputer, .chartLineUptrend, .gift, .banknote]
        return (expenses + incomes).enumerated().map { index, name in
            Category(id: UUID(uuidString: String(format: "00000000-0000-0000-0000-%012d", index + 1))!, name: name, kind: index < expenses.count ? .expense : .income, icon: icons[index])
        }
    }
}
public struct Entry: Codable, Equatable, Identifiable {
    public var id: UUID; public var kind: EntryKind; public var amount: Int64; public var accountID: UUID; public var destinationAccountID: UUID?; public var categoryID: UUID?; public var date: Date; public var concept: String; public var note: String
    public init(id: UUID = UUID(), kind: EntryKind, amount: Int64, accountID: UUID, destinationAccountID: UUID? = nil, categoryID: UUID? = nil, date: Date, concept: String, note: String = "") { self.id = id; self.kind = kind; self.amount = amount; self.accountID = accountID; self.destinationAccountID = destinationAccountID; self.categoryID = categoryID; self.date = date; self.concept = concept; self.note = note }
}
public struct MonthlySummary: Equatable {
    public var income: Int64 = 0; public var expenses: Int64 = 0; public var expensesByCategory: [UUID: Int64] = [:]; public var entryCount: Int = 0
    public var balance: Int64 { income - expenses }
}
public struct WorthPoint: Equatable, Identifiable { public var date: Date; public var value: Int64; public var id: Date { date } }

public struct Ledger: Codable, Equatable {
    public var accounts: [Account]; public var categories: [Category]; public var entries: [Entry]; public var budgets: [CategoryBudget]
    public private(set) var timeZoneIdentifier: String
    public var calendar: Calendar {
        var value = Calendar(identifier: .gregorian)
        value.timeZone = TimeZone(identifier: timeZoneIdentifier) ?? TimeZone(secondsFromGMT: 0)!
        return value
    }
    public init(accounts: [Account] = [], categories: [Category] = Category.defaults, entries: [Entry] = [], budgets: [CategoryBudget] = [], timeZoneIdentifier: String = TimeZone.current.identifier) {
        self.accounts = accounts; self.categories = categories; self.entries = entries; self.budgets = budgets; self.timeZoneIdentifier = timeZoneIdentifier
    }
    private enum CodingKeys: String, CodingKey { case accounts, categories, entries, budgets, timeZoneIdentifier }
    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        accounts = try container.decode([Account].self, forKey: .accounts)
        categories = try container.decode([Category].self, forKey: .categories)
        entries = try container.decode([Entry].self, forKey: .entries)
        budgets = try container.decodeIfPresent([CategoryBudget].self, forKey: .budgets) ?? []
        timeZoneIdentifier = try container.decodeIfPresent(String.self, forKey: .timeZoneIdentifier) ?? "GMT"
    }
    public func validate(calendar requestedCalendar: Calendar? = nil) throws {
        let calendar = requestedCalendar ?? self.calendar
        func require(_ condition: Bool, _ message: String) throws { if !condition { throw FinanceError.invalid(message) } }
        func textOK(_ s: String, limit: Int) -> Bool { !s.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && s.count <= limit }
        func dateOK(_ d: Date) -> Bool { d.timeIntervalSince1970.isFinite && abs(d.timeIntervalSince1970) <= 100_000_000_000 }
        try require(TimeZone(identifier: timeZoneIdentifier) != nil, "La zona horaria de la copia no es válida.")
        try require(accounts.count <= 10_000 && categories.count <= 10_000 && entries.count <= 100_000, "La copia supera el número de registros permitido.")
        try require(Set(accounts.map(\.id)).count == accounts.count && Set(categories.map(\.id)).count == categories.count && Set(entries.map(\.id)).count == entries.count, "Hay identificadores duplicados.")
        let accountMap = Dictionary(uniqueKeysWithValues: accounts.map { ($0.id, $0) }); let categoryMap = Dictionary(uniqueKeysWithValues: categories.map { ($0.id, $0) })
        for a in accounts { try require(textOK(a.name, limit: 100) && dateOK(a.openingDate) && a.initialBalance >= -Money.maximum && a.initialBalance <= Money.maximum, "La cuenta contiene datos inválidos.") }
        for c in categories { try require(textOK(c.name, limit: 100) && (c.kind == .income || c.kind == .expense), "Categoría inválida.") }
        try validateBudgets()
        var valuationDays: [UUID: Set<Date>] = [:]
        for e in entries {
            guard let a = accountMap[e.accountID] else { throw FinanceError.invalid("El movimiento hace referencia a una cuenta inexistente.") }
            try require(dateOK(e.date) && calendar.startOfDay(for: e.date) >= calendar.startOfDay(for: a.openingDate), "La fecha es anterior al inicio de la cuenta o no es válida.")
            try require(textOK(e.concept, limit: 300) && e.note.count <= 5_000, "Introduce un concepto y una nota de longitud válida.")
            try require(e.amount <= Money.maximum && e.amount >= -Money.maximum, "Importe fuera del límite permitido.")
            switch e.kind {
            case .income, .expense:
                try require(e.amount > 0 && e.destinationAccountID == nil, "El importe debe ser positivo.")
                try require(e.categoryID.flatMap { categoryMap[$0]?.kind } == e.kind, "Selecciona una categoría del tipo correcto.")
            case .transfer:
                guard let destination = e.destinationAccountID.flatMap({ accountMap[$0] }) else { throw FinanceError.invalid("Selecciona una cuenta de destino válida.") }
                try require(destination.id != a.id && e.amount > 0 && e.categoryID == nil, "La transferencia necesita dos cuentas distintas y un importe positivo.")
                try require(calendar.startOfDay(for: e.date) >= calendar.startOfDay(for: destination.openingDate), "La fecha es anterior al inicio de la cuenta de destino.")
            case .valuation:
                try require(e.destinationAccountID == nil && e.categoryID == nil, "La valoración no admite destino ni categoría.")
                let day = calendar.startOfDay(for: e.date)
                try require(!(valuationDays[a.id] ?? []).contains(day), "Solo se permite una valoración por cuenta y día.")
                valuationDays[a.id, default: []].insert(day)
            }
        }
    }
    private mutating func change(_ action: (inout Ledger) -> Void) throws { var candidate = self; action(&candidate); try candidate.validate(); self = candidate }
    public mutating func upsert(_ account: Account) throws { try change { ledger in if let i = ledger.accounts.firstIndex(where: { $0.id == account.id }) { ledger.accounts[i] = account } else { ledger.accounts.append(account) } } }
    public mutating func upsert(_ category: Category) throws { try change { ledger in if let i = ledger.categories.firstIndex(where: { $0.id == category.id }) { ledger.categories[i] = category } else { ledger.categories.append(category) } } }
    public mutating func upsert(_ entry: Entry) throws { try change { ledger in if let i = ledger.entries.firstIndex(where: { $0.id == entry.id }) { ledger.entries[i] = entry } else { ledger.entries.append(entry) } } }
    public mutating func deleteEntry(_ id: UUID) throws { try change { $0.entries.removeAll { $0.id == id } } }
    public mutating func deleteAccount(_ id: UUID) throws { try change { $0.accounts.removeAll { $0.id == id } } }
    public mutating func deleteCategory(_ id: UUID) throws { try change { ledger in ledger.categories.removeAll { $0.id == id }; ledger.budgets.removeAll { $0.categoryID == id } } }
    /// Valuations close the local calendar day; one valuation per account/day is allowed.
    public func balance(accountID: UUID, at date: Date = Date(), calendar requestedCalendar: Calendar? = nil) throws -> Int64 {
        try validate()
        return try computedBalance(accountID: accountID, at: date, calendar: requestedCalendar ?? calendar)
    }
    private func computedBalance(accountID: UUID, at date: Date, calendar: Calendar) throws -> Int64 {
        guard let account = accounts.first(where: { $0.id == accountID }) else { throw FinanceError.invalid("Cuenta inexistente.") }
        let day = calendar.startOfDay(for: date)
        guard calendar.startOfDay(for: account.openingDate) <= day else { return 0 }
        let relevant = entries.filter { ($0.accountID == accountID || $0.destinationAccountID == accountID) && calendar.startOfDay(for: $0.date) <= day }.sorted {
            let lhs = calendar.startOfDay(for: $0.date), rhs = calendar.startOfDay(for: $1.date)
            if lhs != rhs { return lhs < rhs }
            if ($0.kind == .valuation) != ($1.kind == .valuation) { return $1.kind == .valuation }
            if $0.date != $1.date { return $0.date < $1.date }; return $0.id.uuidString < $1.id.uuidString
        }
        var result = account.initialBalance
        for e in relevant {
            switch e.kind {
            case .income: result = try Self.add(result, e.amount)
            case .expense: result = try Self.add(result, -e.amount)
            case .transfer: result = try Self.add(result, e.accountID == accountID ? -e.amount : e.amount)
            case .valuation: result = e.amount
            }
        }
        return result
    }
    /// Archived accounts remain part of the owned assets, including historical queries.
    public func netWorth(at date: Date = Date(), calendar requestedCalendar: Calendar? = nil) throws -> Int64 {
        try validate()
        return try computedNetWorth(at: date, calendar: requestedCalendar ?? calendar)
    }
    private func computedNetWorth(at date: Date, calendar: Calendar) throws -> Int64 {
        try accounts.reduce(Int64(0)) { try Self.add($0, computedBalance(accountID: $1.id, at: date, calendar: calendar)) }
    }
    public func assetComposition(at date: Date) throws -> (available: Int64, invested: Int64) {
        try validate()
        var available: Int64 = 0
        var invested: Int64 = 0
        for account in accounts {
            let balance = try computedBalance(accountID: account.id, at: date, calendar: calendar)
            if account.type == .investment { invested = try Self.add(invested, balance) }
            else { available = try Self.add(available, balance) }
        }
        return (available, invested)
    }
    public func summary(month: Date, calendar requestedCalendar: Calendar? = nil) throws -> MonthlySummary {
        try validate()
        let calendar = requestedCalendar ?? self.calendar
        guard let interval = calendar.dateInterval(of: .month, for: month) else { throw FinanceError.invalid("Mes inválido.") }
        var result = MonthlySummary()
        for e in entries where e.date >= interval.start && e.date < interval.end {
            if e.kind == .income { result.income = try Self.add(result.income, e.amount); result.entryCount += 1 }
            if e.kind == .expense { result.expenses = try Self.add(result.expenses, e.amount); result.entryCount += 1; if let categoryID = e.categoryID { result.expensesByCategory[categoryID] = try Self.add(result.expensesByCategory[categoryID, default: 0], e.amount) } }
        }
        return result
    }
    public func history(from start: Date, through end: Date, calendar requestedCalendar: Calendar? = nil,
                        maximumPoints: Int = 36_601) throws -> [WorthPoint] {
        try validate()
        let calendar = requestedCalendar ?? self.calendar
        guard let first = accounts.map(\.openingDate).min() else { return [] }
        var date = max(calendar.startOfDay(for: start), calendar.startOfDay(for: first)); let last = calendar.startOfDay(for: end)
        guard date <= last else { return [] }
        guard let days = calendar.dateComponents([.day], from: date, to: last).day,
              maximumPoints >= 2 else { throw FinanceError.invalid("Periodo histórico inválido.") }
        let intervals = maximumPoints - 1
        let step = max(1, days / intervals + (days.isMultiple(of: intervals) ? 0 : 1))
        let openings = accounts.map { (day: calendar.startOfDay(for: $0.openingDate), account: $0) }
            .sorted { $0.day < $1.day }
        let changes = entries.map { (day: calendar.startOfDay(for: $0.date), entry: $0) }.sorted {
            if $0.day != $1.day { return $0.day < $1.day }
            if ($0.entry.kind == .valuation) != ($1.entry.kind == .valuation) { return $1.entry.kind == .valuation }
            return $0.entry.date < $1.entry.date
        }
        var openingIndex = 0
        var changeIndex = 0
        var balances: [UUID: Int64] = [:]
        var total: Int64 = 0
        var result: [WorthPoint] = []
        while true {
            while openingIndex < openings.count, openings[openingIndex].day <= date {
                let account = openings[openingIndex].account
                balances[account.id] = account.initialBalance
                total = try Self.add(total, account.initialBalance)
                openingIndex += 1
            }
            while changeIndex < changes.count, changes[changeIndex].day <= date {
                let entry = changes[changeIndex].entry
                switch entry.kind {
                case .income, .expense:
                    let delta = entry.kind == .income ? entry.amount : -entry.amount
                    balances[entry.accountID] = try Self.add(balances[entry.accountID, default: 0], delta)
                    total = try Self.add(total, delta)
                case .transfer:
                    if let destination = entry.destinationAccountID {
                        balances[entry.accountID] = try Self.add(balances[entry.accountID, default: 0], -entry.amount)
                        balances[destination] = try Self.add(balances[destination, default: 0], entry.amount)
                    }
                case .valuation:
                    total = try Self.add(total, entry.amount - balances[entry.accountID, default: 0])
                    balances[entry.accountID] = entry.amount
                }
                changeIndex += 1
            }
            result.append(WorthPoint(date: date, value: total))
            guard date < last, let next = calendar.date(byAdding: .day, value: step, to: date), next > date else { break }
            date = min(next, last)
        }
        return result
    }
    /// Difference between the closing target and balance including all same-day contributions.
    public func valuationAdjustment(entryID: UUID) throws -> Int64 {
        try validate()
        guard let valuation = entries.first(where: { $0.id == entryID }), valuation.kind == .valuation else {
            throw FinanceError.invalid("Selecciona una valoración existente.")
        }
        var previous = self
        previous.entries.removeAll { $0.id == entryID }
        let before = try previous.computedBalance(accountID: valuation.accountID, at: valuation.date, calendar: calendar)
        let (adjustment, overflow) = valuation.amount.subtractingReportingOverflow(before)
        guard !overflow else { throw FinanceError.invalid("El ajuste supera el límite de cálculo.") }
        return adjustment
    }
    private static func add(_ a: Int64, _ b: Int64) throws -> Int64 { let (value, overflow) = a.addingReportingOverflow(b); guard !overflow else { throw FinanceError.invalid("El saldo supera el límite de cálculo.") }; return value }
}

private struct Backup: Codable { var version: Int; var ledger: Ledger }
/// Writes a complete candidate atomically before updating the in-memory ledger.
/// The app shares a single instance between its screens and App Intents.
public final class FinanceStore {
    public let url: URL
    public private(set) var ledger: Ledger
    private let lock = NSRecursiveLock()
    public init(url: URL) throws {
        self.url = url
        if FileManager.default.fileExists(atPath: url.path) { ledger = try Self.decode(Data(contentsOf: url)) }
        else { ledger = Ledger() }
    }
    public func transaction(_ mutation: (inout Ledger) throws -> Void) throws {
        lock.lock(); defer { lock.unlock() }
        var candidate = ledger; try mutation(&candidate); try candidate.validate()
        try save(candidate); ledger = candidate
    }
    public func backupData() throws -> Data { lock.lock(); defer { lock.unlock() }; return try Self.encode(ledger) }
    public func restore(_ data: Data) throws {
        lock.lock(); defer { lock.unlock() }
        let candidate = try Self.decode(data); try save(candidate); ledger = candidate
    }
    private func save(_ candidate: Ledger) throws {
        let data = try Self.encode(candidate)
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try data.write(to: url, options: .atomic)
    }
    private static func encode(_ ledger: Ledger) throws -> Data {
        try ledger.validate(); let encoder = JSONEncoder(); encoder.dateEncodingStrategy = .iso8601; encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        let data = try encoder.encode(Backup(version: 1, ledger: ledger))
        guard data.count <= 25_000_000 else { throw FinanceError.invalid("La copia supera el tamaño permitido.") }
        return data
    }
    private static func decode(_ data: Data) throws -> Ledger {
        guard data.count <= 25_000_000 else { throw FinanceError.invalid("La copia supera el tamaño permitido.") }
        let decoder = JSONDecoder(); decoder.dateDecodingStrategy = .iso8601
        let backup: Backup
        do { backup = try decoder.decode(Backup.self, from: data) } catch { throw FinanceError.invalid("No se puede leer la copia. El archivo está dañado o no tiene el formato esperado.") }
        guard backup.version == 1 else { throw FinanceError.invalid("Versión de copia no compatible.") }
        try backup.ledger.validate(); return backup.ledger
    }
    public func csv() throws -> String {
        lock.lock(); defer { lock.unlock() }; return try Self.csv(ledger: ledger)
    }
    public static func csv(ledger: Ledger) throws -> String {
        try ledger.validate()
        func cell(_ text: String) -> String {
            let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
            let safe = trimmed.first.map { "=+-@".contains($0) } == true || text.first == "\t" || text.first == "\r" ? "'" + text : text
            return "\"" + safe.replacingOccurrences(of: "\"", with: "\"\"") + "\""
        }
        let formatter = ISO8601DateFormatter(); formatter.formatOptions = [.withFullDate]; formatter.timeZone = ledger.calendar.timeZone
        var rows = [["ID", "Fecha", "Tipo", "Importe EUR", "Cuenta", "Destino", "Categoría", "Concepto", "Nota"].map(cell).joined(separator: ",")]
        for e in ledger.entries.sorted(by: { $0.date == $1.date ? $0.id.uuidString < $1.id.uuidString : $0.date < $1.date }) {
            let magnitude = e.amount < 0 ? -e.amount : e.amount
            let amount = "\(e.amount < 0 ? "-" : "")\(magnitude / 100).\(String(format: "%02lld", magnitude % 100))"
            rows.append([e.id.uuidString, formatter.string(from: e.date), e.kind.rawValue, amount, ledger.accounts.first { $0.id == e.accountID }?.name ?? "", ledger.accounts.first { $0.id == e.destinationAccountID }?.name ?? "", ledger.categories.first { $0.id == e.categoryID }?.name ?? "", e.concept, e.note].map(cell).joined(separator: ","))
        }
        return rows.joined(separator: "\r\n") + "\r\n"
    }
}

