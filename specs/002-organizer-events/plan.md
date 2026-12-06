# Implementation Plan: F02 Organizer events

**Branch**: `002-organizer-events` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-organizer-events/spec.md`

## Summary

F02 fills the organizer area: the list of own events at `/organizador/eventos`, a create form, and a management page per event
at `/organizador/eventos/$eventId` where the owner edits and publishes. Every event rule (R01
validation, draft on create, capacity not below occupied seats, cancelled is final, ownership) lives
in `src/domain/events.server.ts`; server functions are thin and attach the F01 organizer middleware.
The event row lock is the seat mutex that F03 purchases will share. Decisions are in
[research.md](research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 24 (as F01)

**Primary Dependencies**: TanStack Start 1.170.x, React, Drizzle ORM, `pg`, Zod (shape only). No new dependency

**Storage**: PostgreSQL 17; no schema change, no migration ([data-model.md](data-model.md))

**Testing**: Vitest integration tests against the gates Postgres, in `tests/events.test.ts`

**Target Platform**: Linux containers under Docker Compose (as F01)

**Project Type**: web application, single full-stack project

**Performance Goals**: none specific; capacity edits must stay correct under a concurrent seat lock

**Constraints**: ownership enforced on the server in every read and write; no rule outside
`src/domain/`; single time zone (`-03:00`); PT-BR UI texts from [contracts/interfaces.md](contracts/interfaces.md)

**Scale/Scope**: 3 new pages and a link on the home, 1 domain module, 5 server functions, 3 empty section components, 1 test file

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Result |
|---|---|---|
| I. Brief is the source of truth | R01, R02, R03, R04, R13 each map to a requirement and a test; texts in PT-BR | Pass |
| II. Integration over isolation | XC-01 (F01 to F02) is owned here and checked against the running stack with the seeded accounts; the seat lock rule is handed to F03 in `contracts/interfaces.md` | Pass |
| III. Invariants live in one place | All event rules in `events.server.ts`; ownership in the query itself; occupied seats counted at read time under the event row lock, no counter | Pass |
| IV. Independent evaluation | `contract.md` written for an evaluator with empty context; report in `evaluations/` | Pass |
| V. Reproducible harness | No change to scripts or Compose; tests run in the existing gates | Pass |
| VI. Simplicity | No new dependency, no migration. One point to justify: three empty section components for wave 4 ([research.md R8](research.md)) | Pass, see Complexity Tracking |

Post-design re-check: no violations.

## Project Structure

### Documentation (this feature)

```text
specs/002-organizer-events/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md
├── contract.md                  # evaluator contract (after grilling)
├── contracts/interfaces.md      # what F02 provides to F03 to F07
├── checklists/requirements.md
├── tasks.md                     # /speckit-tasks
└── evaluations/
```

### Source Code (changes only)

```text
src/
├── domain/
│   ├── events.server.ts         # NEW: parse, create, update, publish, list, ownership, occupied seats
│   └── events.functions.ts      # NEW: server functions with organizerMiddleware
├── components/
│   ├── EventForm.tsx            # NEW: shared create/edit form with field messages
│   └── event-sections/          # NEW: CheckInSection, CancelSection, DashboardSection (empty)
├── lib/format.ts                # NEW: date (Brasília) and BRL formatting for the UI
└── routes/_organizer/
    ├── organizador.index.tsx    # CHANGED: adds the `Meus eventos` link
    ├── organizador.eventos.index.tsx       # NEW: event list
    ├── organizador.eventos.novo.tsx        # NEW: create page
    └── organizador.eventos.$eventId.tsx    # NEW: management page + notFoundComponent
tests/
└── events.test.ts               # NEW
```

**Structure Decision**: one domain module and one route group, beside the F01 files. Only
`organizador.index.tsx` and the generated route tree change among existing files.

## Implementation Steps

1. **Probe**: confirm route file names generate the three new paths, and that the server-rendered
   management page of a missing event answers `404` (required; see research R9).
2. **Domain, tests first**: `parseEventInput` (each invalid field, comma price, past and now start),
   `createEvent` (draft), `publishEvent` (draft, already published, cancelled), `updateEvent`
   (validation, cancelled, occupied seats with tickets of all five statuses, not below, equal,
   above), ownership (B on A's event gives `not_found` and changes nothing). The edit still takes the
   event row lock; the concurrent proof is F03's.
3. **Server functions**: five functions with `organizerMiddleware`, `requireEventOwner`, `notFound()`.
4. **Pages**: list, create, management page with `data-testid="event-management"`, publish button,
   `notFoundComponent`, three empty sections; UI formatting helpers.
5. **Self-check**: gates, then [quickstart.md](quickstart.md) against `./scripts/up.sh`; hand over to
   the independent evaluator with `contract.md`.

## Risks

| Risk | Mitigation |
|---|---|
| F03 purchase forgets the event row lock and races a capacity edit | Rule written in `contracts/interfaces.md`; F03 owns the concurrent proof (decision 6) and XC-03 |
| `notFound()` from a server function not reaching the router | Pages call mutations through `useServerFn` (TanStack skill); loader uses `getMyEventFn` |
| Time zone drift between container clock and display | Stored as `timestamptz`; input read with explicit `-03:00`; display with explicit `America/Sao_Paulo` |
| Wave 4 edits to the management page conflict | Section files created here (research R8) |

## Decisions confirmed in the grilling session (2026-12-06)

1. Wave 4 sections: F02 creates three empty section components in separate files, already rendered
   on the management page; F05, F06 and F07 fill only their own file.
2. Publishing does not re-check the start date (R01 covers create and edit only).
3. The event row lock (`select ... for update`) is the seat mutex shared by capacity edits and every
   F03 purchase, both channels.
4. Price accepts `,` or `.` with up to two decimals; thousands separators are rejected.
5. The management address of a missing or foreign event answers HTTP `404` with no event data. Only
   the page; direct server function calls must fail and change nothing, with no fixed status.
6. The concurrent capacity-versus-purchase proof moves to F03; F02 tests the sequential cases.
7. R01 applies on every edit: a published event whose start has passed cannot be edited until a
   future start is given, even for a capacity or price change.
8. The list lives at `/organizador/eventos`; the home `/organizador` keeps the greeting and links to
   it with `Meus eventos`; the menu entry `Área do organizador` still points to the home.

## Complexity Tracking

| Item | Why needed | Simpler alternative rejected because |
|---|---|---|
| Three empty section components | F05, F06 and F07 run in parallel and each adds a section to the management page | Inserting sections into the page makes three branches edit the same lines |
