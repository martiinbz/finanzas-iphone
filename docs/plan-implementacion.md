# Personal Finance iPhone Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a native, local-first iPhone finance app and a reproducible unsigned IPA build for SideStore.

**Architecture:** Foundation-only Swift package owns validated ledger operations, integer money, history and backup files. SwiftUI owns presentation and calls one main-actor store; App Intents use the same repository and validation. All writes are atomic, and restore validates the complete snapshot before replacing data.

**Tech Stack:** Swift 5.9 language mode, SwiftUI, Charts, AppIntents, Codable JSON, XCTest, XcodeGen, GitHub Actions macOS.

## Working files

- `Package.swift`, `Sources/FinanceCore/`: portable models, calculations, operations, persistence and backup.
- `Tests/FinanceCoreTests/`: monetary, chronology, validation, import and persistence tests.
- `App/`: native entry point, shared store, four tabs, editors, data import/export and shortcuts.
- `project.yml`: iPhone application configuration and local FinanceCore package dependency.
- `.github/workflows/build-ios.yml`: core tests, simulator build, device build and unsigned IPA artifact.
- `README.md`, `docs/instalacion.md`: actual verification status, cloud build, SideStore and backup guidance.

## Execution result — 30 October 2026

- [x] Task 1 implemented; 17 XCTest checks pass, including regression tests observed failing before fixes.
- [x] Task 2 implemented; all four screens, CRUD, categories, transfer/valuation flows and import/export are present.
- [x] Task 3 implemented; App Intents metadata compiles, simulator/device builds succeed, first-account/income/expense UI test passes, unsigned IPA packaged and verified locally.
- [x] Independent specification and quality review; source-level blockers resolved, `git diff --check` clean, screenshots visually inspected.
- [x] Source retained on feature branch in the private task repository; no App Store publication.
- [ ] Physical iPhone 14 installation, signature renewal, Atajos and Back Tap validation require the user's device. Wallet remains experimental.

Evidence: `docs/verificacion.md`, CI run `41037891166`, tested source `df4f859`.

## Task 1 — Ledger and persistence (completed)

- [ ] Write XCTest cases before production code for signed expenses and incomes, neutral transfers, backdated edits, fixed-date valuations, archive semantics, integer parsing, month boundaries and import rejection. Example desired behavior:

```swift
XCTAssertEqual(ledger.balance(accountID: bank.id, on: today), 10_000)
XCTAssertEqual(ledger.monthSummary(containing: today).expenseCents, 2_000)
```

- [ ] Run `swift test` and record the missing-implementation failure. If Swift is unavailable locally, run the same tests in macOS CI and preserve the run result; do not claim a local test run.
- [ ] Implement Codable value types and one validated mutation interface. Use `Int64` cents; bound imports and inputs to safe arithmetic limits. Transfers are one record with source/destination; valuations fix the balance at a date and do not enter income/expense summaries. Retrospective transactions recalculate later values. Reject transactions before account opening and disallow invalid category/account references.
- [ ] Implement atomic JSON persistence, validated versioned replacement restore and quoted CSV export. Surface storage errors; never silently reset corrupt user data. Preserve archive history.
- [ ] Run `swift test` until all real tests pass. Commit only the Task 1 paths.
- [ ] Review specification compliance, resolve findings, then review code quality and resolve findings.

## Task 2 — Native screens and editing (completed)

- [ ] Implement the main-actor observable store on top of FinanceCore. Failed writes must leave the previous state intact and show a clear error.
- [ ] Add the green minimalist shell with Home, Accounts, central Add, Movements and Monthly Summary. Start with an empty onboarding state and actionable account creation. Add has Gasto/Ingreso selection, amount, concept, category, account, date and note.
- [ ] Add account creation/edit/archive, manual dated valuations, transfers and category management. Add movement editing and confirmed deletion. Filtering uses account, category and selected month.
- [ ] Home shows real net worth history for 1M/6M/1A and current monthly summary. Summary groups expenses only and compares with the preceding month. Handle zeros, negative balances, long account names, archived accounts and Dynamic Type without fabricated history.
- [ ] Add file exporter/importer with complete restore confirmation and CSV sharing. Add the Atajos instruction view; keep Apple Pay integration explicitly experimental.
- [ ] Build with `xcodebuild -project Finanzas.xcodeproj -scheme Finanzas -sdk iphonesimulator -configuration Debug CODE_SIGNING_ALLOWED=NO build`. Resolve all compiler errors.
- [ ] Review specification compliance and code quality before proceeding.

## Task 3 — Shortcuts, build and installation (implemented; physical-device checks outstanding)

- [ ] Define the Add Movement AppIntent with positive amount, income/expense type, account, category, concept and optional date. Use the shared storage operations, open the app when needed, and require device authentication. Return a human-readable confirmation and clear validation errors. Avoid two competing writers by using the shared main-actor repository in the app process.
- [ ] Add AppShortcutsProvider registration and a deep link to open the new-expense form as a fallback for the Back Tap shortcut.
- [ ] Generate Xcode project from `project.yml`. Run core tests and both simulator and device builds on a macOS runner. Package `Payload/Finanzas.app` as an unsigned IPA with a build report, and upload the artifact. No Apple credentials are stored in the repository.
- [ ] Verify with `unzip -t Finanzas.ipa` and check `Payload/Finanzas.app/Info.plist` and the executable are present. This proves packaging, not SideStore installation or on-device App Intents behavior.
- [ ] Write Spanish instructions for downloading the artifact, signing with SideStore, renewing the signature, configuring Back Tap and exporting/restoring data before uninstalling.
- [ ] Record the exact CI result and outstanding device validation in the delivery docs. Do not report an installable or tested IPA without the corresponding evidence.
- [ ] Final specification review, quality review, `git diff --check`, test/build results, clean commit and delivery.

## Review notes

The existing checkout is a fresh task-owned repository, so reuse it on a feature branch. Do not create a redundant worktree. User approval on 30 October 2026 authorizes this implementation; further design approvals are not required for ordinary implementation choices. Publishing the app to the App Store is outside scope. A private source repository is used only for the requested cloud compilation.
