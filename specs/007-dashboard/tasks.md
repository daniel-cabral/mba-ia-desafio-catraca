---
description: "Task list for F07 Dashboard"
---

# Tasks: F07 Dashboard

**Input**: Design documents from `/specs/007-dashboard/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/interfaces.md](contracts/interfaces.md), [quickstart.md](quickstart.md), [contract.md](contract.md)

**Tests**: included (constitution: automated tests in the gates; plan asks for tests first). One new
test file, `tests/dashboard.test.ts`. Not re-asserted: the R05 count (`tests/events.test.ts`
"capacity versus occupied seats" locks `occupiedSeats`), ownership guard
(`tests/events.test.ts::ownership`), price format (`formatPrice`, F02). Every task touching tests
carries a declaration line.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: user story of spec.md (US1, US2)

## Rules for the implementer

- Work in the git worktree of branch `007-dashboard` created by the coordinator. Commit after each
  phase, staging explicit paths, with messages in PT-BR. Do not edit anything under `specs/` except
  ticking tasks and adding notes here. Do not push.
- Wave 4 runs F04 to F07 in parallel worktrees. Touch only the files listed in plan.md "Project
  Structure"; in particular do not edit the management page, `events.server.ts`,
  `purchases.server.ts`, `tickets.server.ts`, `src/lib/format.ts`, `README.md`, `docs/state.json` or
  the other `event-sections` components.
- Public signatures, labels and test ids are fixed in
  [contracts/interfaces.md](contracts/interfaces.md); tests and code follow them exactly.
- F01 to F03 conventions still apply (see "Notes from implementation" in
  [F03 tasks.md](../003-storefront-purchase-gateway/tasks.md)): server function validator
  `.validator(...)`, `*.server.ts` never imported by components or route files (only
  `import type`), scoped test runs on a throwaway `postgres:17-alpine` plus the `catraca-gates-app`
  image with `src`, `tests`, `drizzle` and `scripts` mounted (on Git Bash prefix
  `MSYS_NO_PATHCONV=1`). No route is added, so `src/routeTree.gen.ts` must stay unchanged.
- Use current TanStack Start and Router APIs; when unsure read `node_modules/@tanstack/*/skills/`
  (not memory).
- Interface text in PT-BR, code and comments in English. No new dependency, no schema change.
- **Serial lock for heavy processes**: `./scripts/gates.sh`, `./scripts/up.sh` (until the matching
  `./scripts/down.sh`) and any image build use fixed Compose project names, image tags and port 3000
  shared by the four worktrees. Run them under the wave lock helper (outside the repo):
  `bash ~/.catraca-wave4/lock.sh run ./scripts/gates.sh` for a single command; for a bring-up that
  spans several commands, `bash ~/.catraca-wave4/lock.sh acquire <feature>` before `./scripts/up.sh`
  and `bash ~/.catraca-wave4/lock.sh release` after `./scripts/down.sh` (also on failure). The helper
  waits while another worktree holds the lock. Scoped `docker run` test runs with an unnamed
  throwaway Postgres do not need the lock.
- The product runs only through `./scripts/up.sh`; every task that brings it up ends with
  `./scripts/down.sh`.

## Phase 1: Setup

- [x] T001 Confirm the worktree is on branch `007-dashboard` and `./scripts/gates.sh` (under the wave lock) exits 0 before any change; record file and test counts in the notes

---

## Phase 2: User Story 1 - Organizer reads the event dashboard (Priority: P1) 🎯 MVP

**Goal**: the six R12 numbers, derived at read time, shown and refreshed on the management page.

**Independent Test**: contract items D01 to D06.

- [x] T002 [US1] `tests/dashboard.test.ts`, describe `getEventDashboard`. Test: new, because distinct contract (R12 definitions; no existing test covers the dashboard). One `it.each` table, each row with its own event and tickets inserted directly, literal expected `EventDashboard` (`toStrictEqual`) per data-model.md: (a) published, capacity 10, tickets `confirmed` 10000 with `checked_in_at`, `confirmed` 15000, `pending` 15000, `declined` 10000, `refunded` 10000, `cancelled` 10000, gives `{ confirmed: 2, pending: 1, checkIns: 1, availableSeats: 7, revenueCents: 25000, refunded: 1 }`; (b) cancelled, capacity 5, tickets `refunded` with `checked_in_at`, `refunded`, `cancelled`, gives `{ confirmed: 0, pending: 0, checkIns: 0, availableSeats: 0, revenueCents: 0, refunded: 2 }`; (c) published, capacity 4, no tickets, gives zeros with `availableSeats: 4`; (d) a confirmed ticket of another event is never counted (add it to row (a)'s setup). Write it, see it fail
- [x] T003 [US1] Create `src/domain/dashboard.server.ts` with `EventDashboard` and `getEventDashboard` per research R1 and data-model.md (one grouped query, `occupiedSeats` for Vagas disponíveis, `0` when cancelled); T002 green
- [x] T004 [US1] Create `src/domain/dashboard.functions.ts` with `getEventDashboardFn` per research R2 and contracts/interfaces.md (GET, `organizerMiddleware`, validator `{ eventId: string }`, `requireEventOwner(context.user, eventId)` first, then `getEventDashboard(event)`). Test: none, because the guard is locked by `tests/events.test.ts::ownership` and the wiring is checked by contract D08
- [x] T005 [US1] Fill `src/components/event-sections/DashboardSection.tsx` per research R3 and contracts/interfaces.md (heading `Painel`, `<dl data-testid="dashboard">`, six `<dt>`/`<dd>` pairs with the fixed test ids, `formatPrice` for Receita, `…` before the first answer, refetch in a `useEffect` keyed on the event id and the route match `updatedAt`). Verify the `useMatch` call against the router skill. Test: none, because display-only, checked by contract D01 to D06

**Checkpoint**: T002 green; section shows and refreshes on the stack.

---

## Phase 3: User Story 2 - Only the owner sees the dashboard (Priority: P1)

**Goal**: non-owners get no number.

**Independent Test**: contract items D07 and D08.

- [x] T006 [US2] On the stack (under the wave lock, ending with `./scripts/down.sh`): as organizer B open organizer A's management URL and confirm no `Painel`; replay the `getEventDashboardFn` request captured as A with B's session cookie, the seed participant's, and none; each is refused with no number in the answer. Record commands and answers in the notes; fix what fails. Test: none, because the guard is locked by `tests/events.test.ts::ownership`

---

## Phase 4: Polish & Cross-Cutting Concerns

- [x] T007 Under the wave lock: `./scripts/up.sh`, run [quickstart.md](quickstart.md) steps 1 to 6 (browser if available, otherwise curl through the real server functions with a session from `loginFn`, as F03 T024 did; step 2's refresh without reload needs a browser, otherwise record it as not observed), then remove the rows the steps created and `./scripts/down.sh`. Done when every expected number was observed; fix what fails
- [x] T008 Run `./scripts/gates.sh` once (under the wave lock) and report: files changed and the output of lint, typecheck and tests. Do not push, do not write an evaluation report, do not merge, do not edit `docs/state.json`: the coordinator does those

---

## Dependencies & Execution Order

- T001 → T002 → T003 → T004 → T005 → T006 → T007 → T008. T006 and T007 can share one bring-up.

## Implementation Strategy

MVP is US1. US2 proves the guard on the stack. After T008 the feature goes to the independent
evaluator with [contract.md](contract.md); failed items come back as new tasks appended here.

## Notes from implementation

(The implementer records here anything that deviates from the design documents.)

- T001 baseline (branch `007-dashboard`, before any change): `./scripts/gates.sh` under lock exit 0. Lint: 34 files, no fixes. Typecheck: clean. Tests: 7 files, 100 tests passed.
- T002, T003: `tests/dashboard.test.ts` (one `it.each`, 3 rows: published with every status at two prices, cancelled, empty; a confirmed checked-in ticket of another event is seeded in every row) red first (`Cannot find module '../src/domain/dashboard.server'`, 0 tests run), then green: `npx vitest run tests/dashboard.test.ts`, 3 tests, on a throwaway `postgres:17-alpine` (published port) plus `catraca-gates-app` with `src`, `tests`, `drizzle` and `scripts` mounted. `getEventDashboard` is one grouped query with `count(*) filter` and `coalesce(sum(...) filter ...)`, `mapWith(Number)` for the bigint results; `availableSeats` is `0` when cancelled, else `capacity - occupiedSeats(db, id)`. Lint, typecheck and the full gates are left to T008.
- T004, T005: no test declared, none added. `getEventDashboardFn` (GET, `organizerMiddleware`, `z.object({ eventId })`, `requireEventOwner` then `getEventDashboard`). `DashboardSection` takes `{ event }`, uses `useMatch({ from: '/_organizer/organizador/eventos/$eventId', select: (m) => m.updatedAt })` (`select` and `updatedAt: number` confirmed in the installed `@tanstack/react-router` 1.171.0 types), `useServerFn` in a `useEffect` keyed on `event.id` and `updatedAt`, `…` until the first answer, `formatPrice` for Receita. No test covers these files, so the scoped check is `tsc --noEmit` (fallback), run in `catraca-gates-app` with the worktree `src`, `tests`, `scripts`, `drizzle`, `tsconfig.json` and `package.json` mounted: exit 0. Biome and the browser checks (D01 to D06) are left to T007 and T008.
- T006, T007: one bring-up under the wave lock (`up.sh` exit 0; app, db, worker healthy), driven by the real `/_serverFn/<id>` endpoints with curl (sessions from `loginFn`, same seroval body and `Origin` header as the client) and Chrome for the page checks (login form with the README seed accounts). Event `Painel Show` (`evt_msbM-XFiBuFG6Z4q`) created and published as organizer A, capacity 2, R$ 100,00.
  - T006: `getEventDashboardFn` for that event returns no number to organizer B (`{"error":{"isNotFound":true}}`), to the seed participant (serialized redirect to `/`) or without a cookie (serialized redirect to `/entrar`); the HTTP status is 200 in each case, as the framework serializes thrown `notFound` and `redirect`. Page `GET /organizador/eventos/<id>`: B gets 404 and in the browser `Evento não encontrado` with no `Painel`; the participant is redirected to `/` and an anonymous visitor to `/entrar`. A's page contains `Painel` and the six test ids.
  - T007, browser, numbers read as text of the `dashboard` list: step 1 `0, 0, 0, 2, R$ 0,00, 0`. Step 2: K1 bought with `4000000000000001` and `confirmed` within 8 s; capacity 3 and price 150 saved in the open page, dashboard became `1, 0, 0, 2, R$ 100,00, 0` with no reload (refresh without reload observed). K2 (`4000000000000001`, 15000) and K3 (`4000000000000004`) bought; at 8 s after the purchases K2 `confirmed`, K3 `pending`; after reload `2, 1, 0, 0, R$ 250,00, 0`. Step 3: `checked_in_at` set on K1 by `psql`, reload `2, 1, 1, 0, R$ 250,00, 0` (K3 at 17 s). Step 4: K3 `declined` 41 s after its purchase, reload `2, 0, 1, 1, R$ 250,00, 0`. Step 5: event `cancelled` and K1, K2 `refunded` by SQL, reload `0, 0, 0, 0, R$ 0,00, 2`, status label `Cancelado`. Step 6: organizer B sees `Evento não encontrado` (see T006).
  - Cleanup: one transaction removed the 3 tickets, the event and the 4 sessions created by this run (seed accounts untouched); counts afterwards: 6 events, 21 tickets, 5 users, 3 sessions, the same as before the run. Browser logged out and tab closed. `./scripts/down.sh` exit 0, 0 `catraca` containers, volume kept; lock released. The helper scripts live outside the repo (scratchpad). Lint, typecheck and the full gates are left to T008.
- T008: fixed two lint errors: Biome format on `src/domain/dashboard.server.ts` (format only), and a `biome-ignore lint/correctness/useExhaustiveDependencies` on the `DashboardSection` effect (`updatedAt` is a refetch trigger, kept). `./scripts/gates.sh` under lock exit 0: lint 36 files no fixes, typecheck clean, tests 8 files, 103 passed.
