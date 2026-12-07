# Implementation Plan: F07 Dashboard

**Branch**: `007-dashboard` | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/007-dashboard/spec.md`

## Summary

F07 fills the dashboard section F02 left on the management page: one read-only domain function that
derives the six R12 numbers from ticket rows at read time, one owner-guarded server function, and the
section that shows them and refetches whenever the page data is refreshed. Decisions are in
[research.md](research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 24 (as F01)

**Primary Dependencies**: TanStack Start 1.170.x, React, Drizzle ORM, `pg`, Zod. No new dependency

**Storage**: PostgreSQL 17; no schema change ([data-model.md](data-model.md))

**Testing**: Vitest integration tests against the gates Postgres: `tests/dashboard.test.ts`

**Target Platform**: Linux containers under Docker Compose

**Project Type**: web application, single full-stack project

**Performance Goals**: one grouped query per read

**Constraints**: numbers derived at read time (constitution III); R05 count through `occupiedSeats`;
owner only; new files only, except the empty section component F02 reserved for F07

**Scale/Scope**: 1 domain module, 1 functions module, 1 section component, 1 test file

## Constitution Check

| Principle | Check | Result |
|---|---|---|
| I. Brief is the source of truth | Six labels and definitions copied from R12 | Pass |
| II. Integration over isolation | XC-11 (capacity edit reflected) and XC-12 (real purchases at two prices, pending and declined) checked on the running stack | Pass |
| III. Invariants live in one place | No counter; R05 count reused from `occupiedSeats`; ownership through `requireEventOwner` | Pass |
| IV. Independent evaluation | `contract.md` for an evaluator with empty context | Pass |
| V. Reproducible harness | Tests in the gates; no harness change | Pass |
| VI. Simplicity | No polling, no cache, no new dependency | Pass |

Post-design re-check: no violations.

## Project Structure

```text
specs/007-dashboard/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md  contract.md  tasks.md
├── contracts/interfaces.md
├── checklists/requirements.md
└── evaluations/

src/
├── domain/dashboard.server.ts                       # NEW: EventDashboard, getEventDashboard
├── domain/dashboard.functions.ts                    # NEW: getEventDashboardFn
└── components/event-sections/DashboardSection.tsx   # CHANGED: six numbers, refetch on loader run
tests/dashboard.test.ts                              # NEW
```

**Structure Decision**: new files beside F02 and F03 modules. Not edited: the management page,
`events.server.ts`, `purchases.server.ts`, `tickets.server.ts`, `src/lib/format.ts`, `README.md`,
`docs/state.json` (F04, F05, F06 run in parallel).

## Implementation Steps

1. **Tests first**: literal numbers for tickets in every status at two prices, checked-in, cancelled
   event, empty event.
2. **Domain**: `getEventDashboard` per research R1.
3. **Function and section**: `getEventDashboardFn` with the owner guard; `DashboardSection` per
   research R3.
4. **Self-check**: gates, then [quickstart.md](quickstart.md) on the stack; hand over to the
   independent evaluator with `contract.md`.

## Risks

| Risk | Mitigation |
|---|---|
| Dashboard stale after a check-in or cancel from another section | Refetch keyed on the route match `updatedAt`, which changes on every `router.invalidate()` (research R3) |
| Numbers appear a moment after the page (client fetch) | Placeholder `…` until the answer; the evaluator reads after load |

## Complexity Tracking

No violations to justify.
