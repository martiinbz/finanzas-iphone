# Private User Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Add isolated user accounts and recoverable cloud storage to Finanzas while retaining exact local calculations.

**Architecture:** A Foundation-only FinanceSync module owns atomic per-user envelopes and a revision-based synchronization state machine. Supabase Auth owns sessions; authenticated PostgreSQL RPCs enforce owner identity and compare-and-swap updates. AppModel publishes the active session and bridges the existing screens, while login/recovery/conflict screens gate access correctly.

**Tech Stack:** Swift, XCTest, Supabase Swift SDK, Keychain, PostgreSQL RLS, GitHub Actions, existing SwiftUI app.

## Execution result

- [x] Sync module, 17 existing financial tests and 15 sync tests: passing.
- [x] User-owned FINANZAS Supabase project connected; owner-only schema applied and live transactional isolation/CAS checks passed.
- [x] Keychain/PKCE auth client, per-user native integration, migration, conflict handling and signed-out shortcut guards implemented.
- [x] Exact callback/recovery URLs configured; email signup and confirmation verified enabled, anonymous sign-in disabled.
- [x] Simulator and device builds passed; 2 UI acceptance tests passed, including user switching and no access before login.
- [x] Release IPA integrity/arm64/version verified and Debug-only fixture absent from delivered binary; source and screenshots reviewed.
- [x] User chose team email for this trial. No external SMTP service or paid plan activated.
- [ ] Real email receipt, physical iPhone authentication, callback opening and reinstall recovery require the user's phone and account interaction.

Verified source: `bf6b21b`; complete evidence in `docs/verificacion-sincronizacion.md`, CI `41088838389`.

## Task 1 — Sync core

Files: `Sources/FinanceSync/`, `Tests/FinanceSyncTests/`, public CSV helper in `Sources/FinanceCore/FinanceCore.swift`, package targets in `Package.swift`.

- [ ] Add tests for per-user caches, atomic ledger+pending metadata, failed writes, download-before-first-upload, upload acknowledgement during newer local edits, stale response after account switch, conflicts, restore and legacy ownership.
- [ ] Run `swift test` in CI to record the missing API failures before implementation.
- [ ] Implement `LedgerDocument`, `RemoteSnapshot`, `SnapshotRemote`, `UserLedgerSession`, atomic local envelope and owner-bound legacy migration. Amounts and calculations continue using FinanceCore.
- [ ] Use a monotonically increasing local generation, remote revision and stable upload request UUID. Acknowledge only the uploaded generation; keep pending newer edits. Reject stale callbacks using a session epoch. Preserve both versions on conflicts.
- [ ] Require a successful initial fetch before making a new cache usable. Existing verified caches remain usable offline. Failed reads never imply remote absence.
- [ ] Run tests to green, then review specification and code quality.

## Task 2 — Database, authenticated transport and configuration

Files: `supabase/migrations/`, `supabase/tests/`, `App/Cloud/`, `project.yml`, `.github/workflows/build-ios.yml`.

- [ ] Create a new project in the user's existing Supabase account after verifying the free-plan project setup; hand off password entry and any binding terms or payment step.
- [ ] Add a private table with `user_id`, `payload`, `revision`, `request_id`, `updated_at`. RLS restricts every row to `auth.uid()`. Only authenticated CAS RPCs mutate rows, ensuring requested user matches authenticated subject.
- [ ] Test anonymous access and two different user identities, including spoofed IDs and a stale revision. Verify retries with the same request UUID are idempotent.
- [ ] Implement Supabase transport fetch/CAS and typed session controller. Pin an official SDK release. Keep only project URL/publishable key in app configuration; no service keys or passwords in the app, logs or source.
- [ ] Configure verified-email signup, exact callback URLs and password reset. Verify email delivery; do not silently disable confirmation to bypass SMTP limitations.

## Task 3 — Native integration

Files: `App/AppModel.swift`, `App/AuthenticationViews.swift`, `App/SettingsViews.swift`, `App/FinanzasApp.swift`, `App/Intents/MovementIntents.swift`.

- [ ] Show login/register/verify/reset/update-password screens in Spanish. Cache session securely in Keychain. On account change, dismiss financial sheets and reset navigation before loading another user's state.
- [ ] Connect commits/restores/exports to the active UserLedgerSession. Gate financial screens on verified cache readiness. Show sync state and confirmed server timestamp, retry, and explicit conflict resolution.
- [ ] Ask before importing legacy local data into a user account; preserve the source and bind its owner so another user cannot claim it later. Ask before logout with pending changes, preserving the pending envelope if confirmed.
- [ ] Scope Atajos to the authenticated active account. No session means an actionable sign-in error.
- [ ] Add UI acceptance tests covering login gating and the existing income/expense flow with an injected test backend enabled only in DEBUG and only during XCTest.

## Task 4 — Verification and delivery

- [ ] Run all core/sync tests, server RLS/CAS checks, simulator/device compilation and UI acceptance checks. Inspect native screenshots.
- [ ] Test live authentication, two-user isolation and reinstall recovery against the real configured project; distinguish automated fixture checks from live checks in the report.
- [ ] Update privacy manifest, installation/setup docs and release notes. Package the new IPA and source archive, recording the tested commit and outstanding device checks.

The existing task-owned repository and branch are reused. User approved scope in `docs/usuarios-y-sincronizacion.md`. Browser handoffs may be needed for GitHub two-factor access and database password creation; independent implementation continues during them.
