# Registrar movimiento Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans task-by-task.

**Goal:** Correct the existing Shortcuts action itself: numeric amount, category chooser, concept, calendar with today.

**Architecture:** Keep AddFinanceMovementIntent identity. Resolve optional typed native parameters in perform order; dynamic category entities reference the same private ledger by UUID. Use existing AppModel commit and auth guards.

**Tech Stack:** Swift/AppIntents, existing FinanceCore/SwiftUI, Xcode SDK metadata extraction and XCTest on GitHub Actions.

### Task 1: Exact SDK and regression evidence

- [x] Read actual AppIntents SDK declarations for numeric/date parameters, requestValue and dynamic entity dependency, using official docs or the CI SDK. Confirm date-only and value request APIs before implementation.
- [x] Add an automated metadata regression checking the actual generated Registrar movimiento action has numeric amount, entity category, amount/category/concept/date ordering and a date-only parameter. Current app should fail it for String amount and String category. Run it against current generated metadata before changing the action.
- [x] Add portable behavior tests if extracting conversion/selection logic is necessary: cents exact from numeric input, two-decimal restriction, UUID category lookup independent of duplicate names and current-user scope. Run tests red before implementing new reusable logic.

### Task 2: Correct existing action

- [x] Modify `App/Intents/MovementIntents.swift` with numeric amount, UUID category entity/query, deliberate sequential resolution and native date request with current-day preselection. Keep action identifier/title, account/type configuration, user/recovery/conflict/load guards, commit and confirmation.
- [x] Verify SDK metadatas and compile both simulator and Release. Check direct prefilled intent execution uses provided values without prompting and saves correct entry; no partial write if incomplete/invalid.
- [x] Independently review specification then code quality, fix confirmed issues.

### Task 3: Deliver correction

- [x] Bump 1.2.1/build4; run existing tests plus action checks. Download and inspect IPA metadata, ZIP integrity, architecture and fixture exclusion.
- [x] Update `docs/novedades-1.2.md` and installation instructions so they describe the corrected Registrar movimiento action; remove the prior workaround requiring another action. Document honest device verification limits and any iOS saved-parameter migration requirement.
- [x] Deliver `outputs/Finanzas-1.2.1.ipa`, source archive and evidence; source remains on the existing feature branch.

## Verification result

CI 41483226368 passed on 958b8ee: 41 portable and 9 UI tests. Release IPA metadata and integrity passed. See docs/verificacion-1.2.1.md for evidence and limits: native four-prompt presentation and today selection remain physical-device verification, not asserted by the catalog inspection test.
