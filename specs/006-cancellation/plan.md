# Implementation Plan: F06 Cancellation

**Branch**: `006-cancellation` | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/006-cancellation/spec.md`

## Summary

F06 adds the cancel action to the management page: one domain operation that, under the event row
lock, sets the event to cancelled and moves its tickets through the F03 transition module, one
owner-guarded server function, and the section button. Sale exclusion, zero seats, the edit and
publish lock and the late-answer rule already exist (F02, F03). Decisions are in
[research.md](research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 24 (as F01)

**Primary Dependencies**: TanStack Start 1.170.x, React, Drizzle ORM, `pg`, Zod. No new dependency

**Storage**: PostgreSQL 17; no schema change ([data-model.md](data-model.md))

**Testing**: Vitest integration tests against the gates Postgres: `tests/cancellation.test.ts`

**Target Platform**: Linux containers under Docker Compose

**Project Type**: web application, single full-stack project

**Performance Goals**: propagation commits with the cancellation (well under the 10 s of R11)

**Constraints**: ticket status only through `transitionTickets`; event row lock shared with purchase;
owner only; new files only, except the empty section component F02 reserved for F06

**Scale/Scope**: 1 domain module, 1 functions module, 1 section component, 1 test file

## Constitution Check

| Principle | Check | Result |
|---|---|---|
| I. Brief is the source of truth | R11 effects (irreversible, off sale, 10 s propagation, late answers ignored) map to FR-002 to FR-005 | Pass |
| II. Integration over isolation | XC-09 (action on F02's page, edit and publish rejected) and XC-10 (real slow-card pending and confirmed tickets) checked on the running stack | Pass |
| III. Invariants live in one place | Transitions through F03 module; seat lock shared with purchase; ownership through `requireEventOwner` | Pass |
| IV. Independent evaluation | `contract.md` for an evaluator with empty context | Pass |
| V. Reproducible harness | Tests in the gates, race test repeated on new events | Pass |
| VI. Simplicity | No background job, no new state, no dialog | Pass |

Post-design re-check: no violations.

## Project Structure

```text
specs/006-cancellation/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md  contract.md  tasks.md
├── contracts/interfaces.md
├── checklists/requirements.md
└── evaluations/

src/
├── domain/cancellation.server.ts                 # NEW: cancelEvent
├── domain/cancellation.functions.ts              # NEW: cancelEventFn
├── components/event-sections/CancelSection.tsx   # CHANGED: button and refusal message
└── routes/_organizer/organizador.eventos.$eventId.tsx  # CHANGED: EventForm not rendered when cancelled
tests/cancellation.test.ts                        # NEW
```

**Structure Decision**: new files beside F02 and F03 modules. The management page gets one change,
decided by the user on 2026-12-07: the edit form is not rendered for a cancelled event (F06 is the
only wave 4 feature allowed to edit that file). Not edited: `events.server.ts`, `purchases.server.ts`, `tickets.server.ts`, `src/lib/format.ts`, `README.md`,
`docs/state.json` (F04, F05, F07 run in parallel).

## Implementation Steps

1. **Tests first**: cancel effects on tickets of every status; refused states and non-owner; cancel
   racing purchases on new events.
2. **Domain**: `cancelEvent` per research R1.
3. **Function and section**: `cancelEventFn` with the owner guard; `CancelSection` per research R4.
4. **Self-check**: gates, then [quickstart.md](quickstart.md) on the stack (slow card plus late
   answer); hand over to the independent evaluator with `contract.md`.

## Risks

| Risk | Mitigation |
|---|---|
| Worker resolves a ticket in the same instant as the cancel | Both update with `status = 'pending'` in the condition; the row lock decides, the loser changes nothing (F03 R4) |
| Purchase commits between the cancel's lock and commit | Impossible: purchase takes the same event row lock and re-reads the status after it (F03 R1) |
| Organizer cancels by mistake | Accepted: the brief makes cancellation irreversible and does not ask for a confirmation step |

## Complexity Tracking

No violations to justify.
