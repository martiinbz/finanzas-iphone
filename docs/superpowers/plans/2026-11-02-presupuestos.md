# Finanzas 1.2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Implement the approved budgets, category icons, quick expense form and layout improvements without losing existing private books.

**Architecture:** Extend the portable ledger with optional category icons and effective-month recurring budget rules. Keep all persistence inside the existing private snapshot; SwiftUI screens derive their statistics from the ledger. The existing task-owned feature checkout is reused.

**Tech Stack:** Swift/Foundation, SwiftUI, Charts, AppIntents, Supabase, XCTest, GitHub Actions macOS.

---

### Task 1: Portable budgets and icon migration

Files: `Sources/FinanceCore/FinanceCore.swift`, new `Sources/FinanceCore/Budgets.swift`, new `Tests/FinanceCoreTests/BudgetTests.swift`, `Tests/FinanceSyncTests/FinanceSyncTests.swift`.

- [x] Write tests for decoding old category/ledger JSON, recurring budgets across December/January, changing from a month without modifying the past, removing a limit, over-budget percentage, expenses-only totals, invalid/duplicate rules, icon and budget roundtrip through LedgerDocument.
- [x] Commit tests and run `gh workflow run build-ios.yml --ref feat/personal-finance -f core_only=true`. Confirm red because the new types/API are absent (41427934556).
- [x] Implement `CategoryIcon: String, Codable, CaseIterable, Identifiable`, optional `Category.icon`, `Category.resolvedIcon`, optional-decode `Ledger.budgets: [CategoryBudget]`. `CategoryBudget(id: UUID, categoryID: UUID, month: Date, amount: Int64?)` represents recurrence from normalized month; nil removes a limit. `setBudget(categoryID:amount:from:)` transactionally replaces that category/month. `budgetAmount(categoryID:at:) throws -> Int64?` selects latest applicable rule. `budgetProgress(month:) throws -> [CategoryBudgetProgress]` returns categoryID, spent, limit, percentage and remaining for every expense category. Validate graph/counts/IDs/month start/amount bounds and remove unused category rules when deleting a category.
- [x] Run portable tests again; review spec then correctness before Task 2 (41428145886: 39 passed; independent spec and quality reviews passed).

API usage for UI and regression tests:

```swift
try ledger.setBudget(categoryID: category.id, amount: 5_000, from: month)
let limits = try ledger.budgetProgress(month: month)
let limit = try ledger.budgetAmount(categoryID: category.id, at: month)
let edited = Category(id: category.id, name: category.name, kind: category.kind, icon: .tag)
```

### Task 2: Native screens and quick entry

Files: new `App/BudgetViews.swift`, `App/QuickExpenseView.swift`, `App/CategoryIcons.swift`; modify `App/SettingsViews.swift`, `App/FinanzasApp.swift`, `App/DashboardViews.swift`, `App/Intents/MovementIntents.swift`, `AppUITests/FinanzasUITests.swift`, `project.yml`.

- [x] Add simulator tests exercising quick-entry fields, date today, saved category, budget editor and progress/detail, category icon save, all-movements navigation and last row clearance. Capture meaningful screenshots. Run the new tests before implementation and observe missing UI identifiers (41428674631: expected missing quickExpense/category controls; original two tests pass).
- [x] Put native TabView and custom menu inside a vertical container instead of overlaying child safe areas; make content reserve full menu height. Replace tab 2 with `BudgetsView` and add Home «Ver todos» navigation to `MovementsView`.
- [x] Implement `QuickExpenseView`: numeric decimal field, concept text field, `.menu` category picker with icon, native date picker initialized with Date(), default first active account with visible picker, create-account empty state. Use `model.commit` and existing validation. Root quick-add intent and URL open this sheet; normal + stays on MovementEditor.
- [x] Implement category icon label/title helpers and grid in CategoryEditor; preserve icon on rename, show icons in category lists/rows. Add budget editor by selected month, optional removal and explanatory recurrence text; list/detail use core API above. Display percentage above 100 with clipped bar and overage text.
- [x] Make expense amounts red and income green in entry rows and monthly totals. Redesign SummaryView with prominent totals, horizontal category bars plus percentages and prior-month deltas. Retain empty/error states and accessibility identifiers used by tests.
- [x] Set `MARKETING_VERSION: '1.2.0'`, `CURRENT_PROJECT_VERSION: '3'`. Update settings instructions to the quick-opening shortcut. Run full workflow and inspect compiler/test results and screenshots; fix causes before review.

### Task 3: Review, evidence and deliverables

Files: `docs/instalacion.md`, new `docs/novedades-1.2.md`, new `docs/verificacion-1.2.md`; outputs outside repo.

- [x] Independent spec review followed by quality review; resolve all confirmed issues and rerun affected checks.
- [x] Download successful workflow artifact with `gh run download RUN_ID -n Finanzas-iPhone -D artifacts/v1.2` and inspect actual screenshots.
- [x] Inspect IPA zip/Info.plist version, bundle identifier, architecture and Release fixture exclusion. Copy to `outputs/Finanzas-1.2.0.ipa` and export source archive `outputs/Finanzas-1.2-codigo-fuente.zip`.
- [x] Document exact test evidence and physical-device limitations. Deliver IPA, short changes and the single Atajos action replacement needed for existing shortcuts.
