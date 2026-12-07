# Implementation Plan: F05 Check-in

**Branch**: `005-check-in` | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/005-check-in/spec.md`

## Summary

F05 fills the check-in section F02 left on the management page: one domain operation that picks the
R10 message under a ticket row lock and records the check-in once, one owner-guarded server
function, and the section with field, button and message. Decisions are in
[research.md](research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 24 (as F01)

**Primary Dependencies**: TanStack Start 1.170.x, React, Drizzle ORM, `pg`, Zod. No new dependency

**Storage**: PostgreSQL 17; no schema change ([data-model.md](data-model.md))

**Testing**: Vitest integration tests against the gates Postgres: `tests/checkin.test.ts`

**Target Platform**: Linux containers under Docker Compose

**Project Type**: web application, single full-stack project

**Performance Goals**: check-in answered in well under 1 s

**Constraints**: exact R10 texts and order; owner only (R13); new files only, except the empty
section component F02 reserved for F05

**Scale/Scope**: 1 domain module, 1 functions module, 1 section component, 1 test file

## Constitution Check

| Principle | Check | Result |
|---|---|---|
| I. Brief is the source of truth | Five messages and their order copied from R10 into [contracts/interfaces.md](contracts/interfaces.md) | Pass |
| II. Integration over isolation | XC-07 (section on F02's page, owner only) and XC-08 (codes from real F03 purchases) checked on the running stack | Pass |
| III. Invariants live in one place | Message order and exactly-once in `checkIn` only; status untouched (F03 module stays its only writer); ownership through `requireEventOwner` | Pass |
| IV. Independent evaluation | `contract.md` for an evaluator with empty context | Pass |
| V. Reproducible harness | Tests in the gates; no harness change | Pass |
| VI. Simplicity | No table, no history, no new dependency | Pass |

Post-design re-check: no violations.

## Project Structure

```text
specs/005-check-in/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md  contract.md  tasks.md
├── contracts/interfaces.md
├── checklists/requirements.md
└── evaluations/

src/
├── domain/checkin.server.ts                      # NEW: CheckInResult, checkIn
├── domain/checkin.functions.ts                   # NEW: checkInFn
└── components/event-sections/CheckInSection.tsx  # CHANGED: field, button, message
tests/checkin.test.ts                             # NEW
```

**Structure Decision**: new files beside F02 and F03 modules. Not edited: the management page,
`events.server.ts`, `purchases.server.ts`, `tickets.server.ts`, `src/lib/format.ts`, `README.md`,
`docs/state.json` (F04, F06, F07 run in parallel).

## Implementation Steps

1. **Tests first**: the five results in order, exactly once under 10 simultaneous attempts.
2. **Domain**: `checkIn` per research R1.
3. **Function and section**: `checkInFn` with the owner guard; `CheckInSection` per research R4.
4. **Self-check**: gates, then [quickstart.md](quickstart.md) on the stack; hand over to the
   independent evaluator with `contract.md`.

## Risks

| Risk | Mitigation |
|---|---|
| Dashboard (F07) shows stale Check-ins after a check-in | `router.invalidate()` after each answer; F07 refetches whenever the route loader runs again (F07 interfaces) |
| Check-in races event cancellation (F06) | Accepted: a check-in committed before the cancellation is valid at that moment; after it, the message is `Evento cancelado` |

## Complexity Tracking

No violations to justify.
