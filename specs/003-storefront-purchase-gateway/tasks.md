---
description: "Task list for F03 Storefront, purchase and gateway"
---

# Tasks: F03 Storefront, purchase and gateway

**Input**: Design documents from `/specs/003-storefront-purchase-gateway/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/interfaces.md](contracts/interfaces.md), [quickstart.md](quickstart.md), [contract.md](contract.md)

**Tests**: included. The constitution requires automated tests in the gates and the concurrency proof
(FR-019, AC-F03-5); the plan asks for tests first on domain code. New test files:
`tests/gateway.test.ts`, `tests/tickets.test.ts`, `tests/purchases.test.ts` (no existing test covers
these modules; `tests/events.test.ts` is not edited). Every task touching tests carries a declaration
line.

**Organization**: tasks are grouped by user story of the spec.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: user story of spec.md (US1 to US5)

## Rules for the implementer

- Work on branch `003-storefront-purchase-gateway` (created from `main` by the coordinator). Commit
  after each phase, staging explicit paths, with messages in PT-BR. Do not edit anything under
  `specs/` except ticking tasks and adding notes here.
- Public signatures, texts and test ids are fixed in [contracts/interfaces.md](contracts/interfaces.md);
  tests and code follow them exactly. Decisions 1 to 7 of plan.md are settled; do not reopen them.
- F01 and F02 conventions still apply (see "Notes from implementation" in
  [F01 tasks.md](../001-foundation/tasks.md) and [F02 tasks.md](../002-organizer-events/tasks.md)):
  server function validator `.validator(...)`, mutations through `useServerFn`, `*.server.ts` never
  imported by route files (only `import type`), `src/routeTree.gen.ts` regenerated with
  `docker run --rm -v <repo>:/app -w /app node:24-slim npx vite build` and committed, scoped test runs
  on a throwaway `postgres:17-alpine` plus the `catraca-gates-app` image.
- Use current TanStack Start APIs; when unsure read `node_modules/@tanstack/*/skills/` (not memory).
- Interface text in PT-BR, code and comments in English. No new dependency.
- Tests never wait real gateway seconds: inject `now` and `random` (plan decision 2). No environment
  variable for delays.
- Heavy processes (image build, bring-up, gates) run one at a time. The product runs only through
  `./scripts/up.sh`; every task that brings it up ends with `./scripts/down.sh`.

## Phase 1: Setup

**Purpose**: green baseline and schema change.

- [x] T001 Confirm the branch `003-storefront-purchase-gateway` is checked out and `./scripts/gates.sh` exits 0 before any change; record file and test counts in the notes
- [x] T002 In `src/db/schema.ts` add the enum `gateway_outcome` and the columns and partial index of data-model.md (`tickets.gateway_outcome`, `tickets.gateway_due_at`, `tickets_gateway_due_idx`); generate `drizzle/0001_*.sql` and the meta snapshot with `drizzle-kit generate` (inside the `node:24-slim` container as above); confirm the SQL only adds (no drop, no change to existing columns). Test: none, because schema shape is locked by the `purchaseTicket` tests of T008 that write and read these columns

**Checkpoint**: migration applies through `tests/setup.ts`; F02 tests still green.

---

## Phase 2: Foundational

**Purpose**: shared types and label every story uses.

- [x] T003 Create `src/domain/purchases.server.ts` with the types of contracts/interfaces.md (`TicketStatus`, `GatewayOutcome`, `Buyer`, `PurchaseError`, `PurchasedTicket`, `EventOnSale`, `MyTicket`) exported for `import type` by routes. Test: none, because no behaviour (types only)
- [x] T004 [P] In `src/lib/format.ts` add `ticketStatusLabel(status)` returning `pendente`, `confirmado`, `recusado`, `cancelado`, `estornado` (contracts/interfaces.md), importing `TicketStatus` with `import type`. Test: none, because display-only, checked by contract item C17

**Checkpoint**: types compile (`npx tsc --noEmit`).

---

## Phase 3: User Story 1 - Visitor browses the storefront (Priority: P1) 🎯 MVP

**Goal**: anyone sees events on sale with available seats; zero seats show `Ingressos esgotados`.

**Independent Test**: quickstart.md step 1; contract C01 to C03.

### Tests for User Story 1 (write first, see them fail)

- [x] T005 [US1] `tests/purchases.test.ts`, describe `listEventsOnSale`. Test: new, because distinct contract (public read of events on sale, R02, R05). Module-level helpers: `makeUser(email, role)` (via `signUp`, then role update as in `tests/events.test.ts`) and `makeEvent(organizerId, { status, capacity, priceCents })` (direct insert into `events`, start one day ahead). One test: a draft, a published (capacity 3, tickets inserted directly with statuses `pending`, `confirmed`, `declined`, `cancelled`, `refunded`) and a cancelled event; the result is exactly one item, the published event, with literal `availableSeats: 1` and its `priceCents`; a second published event with no tickets has `availableSeats` equal to its capacity; order is by `startsAt` ascending

### Implementation for User Story 1

- [x] T006 [US1] In `src/domain/purchases.server.ts` add `listEventsOnSale()`: one query over `events` with `status = 'published'` and a left join counting `pending` plus `confirmed` tickets (data-model.md "Derived values"), `availableSeats = capacity - occupied`, ordered by `starts_at`
- [x] T007 [US1] Create `src/domain/purchases.functions.ts` with `listEventsOnSaleFn` (GET, no middleware) and change `src/routes/index.tsx` into the storefront: loader calls `listEventsOnSaleFn`; each event in an element with `data-testid="storefront-event"` and `data-event-id`, showing name, `formatDateTime`, location, `formatPrice`, `Vagas disponíveis: N`; zero seats show `Ingressos esgotados` instead of any purchase option; visitor sees the link `Entre para comprar` to `/entrar?redirect=/`; organizer sees nothing to buy; empty state `Nenhum evento à venda no momento.`; keep the existing greeting. The participant purchase form comes in T013. Regenerate `src/routeTree.gen.ts` if it changes. Test: none, because the domain read is locked by T005 and the page by contract C02 and C03

**Checkpoint**: T005 passes; logged out, `/` lists only published events.

---

## Phase 4: User Story 2 - Participant buys one ticket (Priority: P1)

**Goal**: one purchase path that validates, locks the event, refuses sold out and creates a pending
ticket with price, code and gateway answer.

**Independent Test**: quickstart.md steps 2, 4 and 5; contract C04, C10, C12 to C14.

### Tests for User Story 2 (write first, see them fail)

- [x] T008 [P] [US2] `tests/gateway.test.ts`. Test: new, because distinct contract (pure simulated gateway table). One `it.each` over finals `0001`, `0002`, `0003`, `0004`, `9999` with `random` fixed at `() => 0` and at `() => 0.999999`, asserting literal outcome and literal delay (fast cards 2000 and 4500, slow cards 30000 and 39500; e.g. `0001` → `approved`, `9999` → `declined`); one `it.each` for `isValidCardNumber`: `4000000000000001` true; `123`, `4000 0000 0000 0001`, 15 digits, 17 digits, `400000000000000a`, empty string false
- [x] T009 [US2] `tests/purchases.test.ts`, describe `purchaseTicket`. Test: new, because distinct setup (database write by a buyer on a published event). One workflow test on an event of capacity 2 priced 10000 with a participant buyer and `now` fixed: first purchase with `4000000000000001` returns `ok` with `status: 'pending'` and a code matching `/^[A-Z0-9]{8}$/`; the stored row has `channel 'storefront'`, `participant_id` and `buyer_email` of the participant, `price_cents 10000`, `gateway_outcome 'approved'`, `gateway_due_at` between `now + 2000 ms` and `now + 4500 ms`, and no 16-digit number anywhere in `row_to_json`; update the event price to 15000 directly, a second purchase (partner buyer `{ channel: 'partner', email }` with `4000000000000004`) stores `price_cents 15000`, `participant_id` null and `gateway_outcome 'declined'` with due in the 30000 to 39500 ms window while the first ticket keeps 10000; a third purchase returns `sold_out` and the ticket count stays 2. A separate `it.each` for the error order with literal results: card `123` on a missing event id → `invalid_request`; partner e-mail `not-an-email` → `invalid_request`; valid input on a missing id, a draft and a cancelled event → `event_not_available`; no ticket created in any case

### Implementation for User Story 2

- [x] T010 [P] [US2] Create `src/domain/gateway.ts` with `isValidCardNumber` (`/^\d{16}$/`) and `simulateGateway(cardNumber, random = Math.random)` per research.md R3 and contracts/interfaces.md, with delays `2000 + Math.floor(random() * 2501)` and `30000 + Math.floor(random() * 9501)`
- [x] T011 [US2] In `src/domain/purchases.server.ts` add `purchaseTicket(input, now = new Date())` per research.md R1 and R2: validate (`isValidCardNumber`; partner e-mail with a simple `^[^\s@]+@[^\s@]+\.[^\s@]+$` check); in `db.transaction` lock `select ... from events where id = $1 for update`, refuse if missing or not `published`, compare `occupiedSeats(tx, eventId)` (from `events.server.ts`) with `capacity`, insert with `newId('tkt')`, an 8-character `A-Z0-9` code from `crypto.randomInt`, `price_cents` from the locked row (data-model.md `tickets.price_cents`), `channel`, `participant_id`, `buyer_email` (data-model.md `tickets.participant_id`, `tickets.buyer_email`), and `gateway_outcome` and `gateway_due_at = now + delayMs` from `simulateGateway` (data-model.md `tickets.gateway_outcome`, `tickets.gateway_due_at`); retry the whole transaction up to 3 times on a unique violation of `tickets.code` (Postgres `23505` on that constraint); never store the card number
- [x] T012 [US2] In `src/domain/purchases.functions.ts` add `purchaseTicketFn` (POST, `participantMiddleware`, validator `{ eventId: string, cardNumber: string }`): calls `purchaseTicket` with `buyer: { channel: 'storefront', participantId: context.user.id, email: context.user.email }`; on success throws `redirect({ href: '/meus-ingressos' })` (the untyped `href` form already used by `createEventFn`, so the typecheck passes before the route exists in T020); otherwise returns `{ ok: false, error }` (`SessionUser` already carries `email`)
- [x] T013 [US2] In `src/routes/index.tsx`, for a logged-in participant and an event with seats, add the field `Número do cartão` and the button `Comprar` calling `purchaseTicketFn` through `useServerFn`; on `invalid_request` show `Informe os 16 dígitos do cartão`, on `sold_out` show `Ingressos esgotados`, on `event_not_available` show `Evento indisponível`, then `router.invalidate()` so seats refresh. Test: none, because outcomes are locked by T009 and the page by contract C04, C08, C12, C13

**Checkpoint**: T008 and T009 pass; a participant buys on `/` and lands on `/meus-ingressos` (page arrives in US4; a 404 there is expected until T020).

---

## Phase 5: User Story 3 - Payment answer updates the ticket (Priority: P1)

**Goal**: transition module and worker apply due gateway answers; terminal states never change.

**Independent Test**: quickstart.md steps 2, 3 and 6; contract C05, C09, C11, C18, C19, C22, C24.

### Tests for User Story 3 (write first, see them fail)

- [x] T014 [US3] `tests/tickets.test.ts`, describe `transitionTickets`. Test: new, because distinct contract (the single status writer, R08, R11). Tickets inserted directly on one event. One `it.each` over the four allowed pairs: the ticket in `from` moves to `to` and the returned ids equal the literal id; one `it.each` over illegal pairs (`declined→confirmed`, `cancelled→confirmed`, `refunded→confirmed`, `confirmed→declined`, `pending→refunded`, `confirmed→pending`) asserting it throws and the row is unchanged; one test that a call with `from 'pending'` on a ticket already `cancelled` returns `[]` and leaves it `cancelled`; one test that `ALLOWED_TRANSITIONS` equals the literal map of contracts/interfaces.md
- [x] T015 [US3] `tests/tickets.test.ts`, describe `resolveDueTickets`. Test: new, because distinct setup (time-based worker step with injected `now`). One test with tickets inserted directly: pending approved due at `now - 1 ms`, pending declined due at `now`, pending approved due at `now + 1 ms`, a `cancelled` ticket with outcome approved already due, and a pending ticket with null `gateway_due_at`; after `resolveDueTickets(now)` the result lists the literal ids per outcome and the rows are `confirmed`, `declined`, `pending`, `cancelled`, `pending`; a second call with the same `now` returns empty lists

### Implementation for User Story 3

- [x] T016 [US3] Create `src/domain/tickets.server.ts` with `ALLOWED_TRANSITIONS`, `transitionTickets(tx, from, to, where)` (throws `Error` on a pair not allowed; `update tickets set status = to where status = from and <where> returning id`) and `resolveDueTickets(now = new Date())` calling it twice (approved to `confirmed`, declined to `declined`) with `gateway_due_at <= now` and the matching `gateway_outcome` (research.md R4, R5; data-model.md `tickets.status`, `tickets.gateway_due_at`)
- [x] T017 [US3] Create `scripts/worker.ts`: loop calling `resolveDueTickets()` every 250 ms with a `setTimeout` chain (next tick only after the previous finished), logging errors and continuing, exiting cleanly on `SIGTERM`. Add the Compose service `worker` to `compose.yaml`: image `catraca-app`, same `DATABASE_URL`, `command: npx tsx scripts/worker.ts`, `depends_on: setup: condition: service_completed_successfully`, `restart: unless-stopped`. Test: none, because the step is locked by T015 and the lifecycle by contract C19 and C24
- [x] T018 [US3] With `./scripts/up.sh`, confirm `docker compose ps` shows `worker` running; buy as the seeded participant (session cookie inserted in `sessions` via `psql` as in F02 T002, or a browser) with `4000000000000001` and `4000000000000003`, poll `select status from tickets` and record when each resolves (fast at 2 to 5 s, slow pending before 30 s and confirmed by 40 s); `docker compose restart worker` during a slow purchase and confirm it still resolves; `./scripts/down.sh` and confirm no `catraca` container is left. Test: none, because timing is verified by contract C05, C11 and C19

**Checkpoint**: T014 and T015 pass; tickets resolve on the running stack.

---

## Phase 6: User Story 4 - "Meus ingressos" (Priority: P2)

**Goal**: participants see their own tickets with event, label and code.

**Independent Test**: quickstart.md steps 2 and 7; contract C15 to C17.

### Tests for User Story 4 (write first, see them fail)

- [x] T019 [US4] `tests/purchases.test.ts`, describe `listMyTickets`. Test: new, because distinct actor (participant reading own tickets). One test: participants P1 and P2 each buy through `purchaseTicket` (P1 twice, with `now` one minute apart), plus one partner purchase; `listMyTickets(P1)` returns exactly P1's two tickets, newest first, each with literal `eventName`, `status: 'pending'` and its code; `listMyTickets(P2)` returns only P2's ticket

### Implementation for User Story 4

- [x] T020 [US4] In `src/domain/purchases.server.ts` add `listMyTickets(participantId)` (join `events` for the name, filter `tickets.participant_id`, order `created_at` descending); in `src/domain/purchases.functions.ts` add `listMyTicketsFn` (GET, `participantMiddleware`); create `src/routes/meus-ingressos.tsx` with `beforeLoad` sending a visitor to `/entrar?redirect=/meus-ingressos` and an organizer to `/`, loader calling `listMyTicketsFn`, one row per ticket with `data-testid="my-ticket"` showing event name, `ticketStatusLabel` and code, empty state `Você ainda não tem ingressos.`; the existing `Meus ingressos` link in `src/components/AppFrame.tsx` stays as is. Regenerate `src/routeTree.gen.ts`. Test: none beyond T019, because the guard is verified by contract C16

**Checkpoint**: T019 passes; the purchase redirect lands on a working page.

---

## Phase 7: User Story 5 - Seats never oversold (Priority: P1)

**Goal**: the concurrency proof required by FR-019 and deferred from F02.

**Independent Test**: contract C20 and C25.

- [x] T021 [US5] `tests/purchases.test.ts`, describe `concurrency` (locks code from T011, so it may pass on first run; that is expected). Test: new, because required by acceptance criteria AC-F03-5 and FR-019. One `it.each` over rounds 1 to 5: a fresh published event of capacity 5; 30 `purchaseTicket` calls with partner buyers and `4000000000000001` run through `Promise.all`; literal counts: 5 `ok`, 25 `sold_out`, and `occupiedSeats` equals 5
- [x] T022 [US5] `tests/purchases.test.ts`, same describe. Test: new, because distinct contract (purchase racing a capacity reduction, plan decision 6, F02 decision 6). One `it.each` over rounds 1 to 5: an event of capacity 10 with 3 pending tickets inserted; run together 10 `purchaseTicket` calls and `updateEvent(owner, eventId, { ...current values, capacity: '5' })`; afterwards occupied seats are at most the final capacity, and when the edit returned `ok` the final capacity is 5 and occupied is at most 5, when it returned `capacity_below_occupied` the capacity is 10. Build the `EventInput` with a future start string in Brasília time
- [x] T023 [US5] Run `./scripts/gates.sh` three times in a row and record the three exit codes and test counts in the notes (constitution V: one pass proves nothing)

**Checkpoint**: T021 and T022 pass in every run.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [x] T024 Run quickstart.md steps 1 to 7 against `./scripts/up.sh` in a browser if one is available (as in F02 T021), otherwise with curl and session cookies inserted via `psql`, recording which in the notes; then `./scripts/down.sh` and remove test rows. Done when every expected text and status was observed; fix what fails
- [x] T025 Run `./scripts/gates.sh` once and report: files changed and the output of lint, typecheck and tests. Do not push, do not write an evaluation report, do not merge, do not edit `docs/state.json`: the coordinator does those

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → US1 → US2 → US3 → US4 → US5 → Polish.
- US2 needs US1 (storefront page and functions file). US3 needs the gateway fields written by US2.
  US4 completes the redirect target of US2. US5 only adds tests on the US2 purchase path.
- Inside each story: tests first (see them fail), then domain, then functions, then pages.
- `tests/purchases.test.ts` is edited by T005, T009, T019, T021 and T022, so none of them is [P].

## Parallel Opportunities

- T004 with T003; T008 and T010 (gateway, own files) with T009; T014 and T015 share a file, not [P].
- One implementer is enough; [P] only marks tasks that do not block each other.

## Implementation Strategy

MVP is Phase 1 to US1: the storefront lists events on sale. US2 and US3 make sales real; US4 gives the
participant the code; US5 proves R07. Each phase ends with a checkpoint that can be verified alone.
After T025 the feature goes to the independent evaluator with [contract.md](contract.md); failed
items come back as new tasks appended to this file.

## Notes from implementation

(The implementer records here route ids, API differences and anything that deviates from the design
documents.)

- T001: baseline `./scripts/gates.sh` exit 0 before any change: Biome checked 29 files, tsc clean, 4 test files and 52 tests green.
- T002: migration `drizzle/0001_abandoned_mimic.sql` (only `CREATE TYPE gateway_outcome`, two `ADD COLUMN`, partial index `tickets_gateway_due_idx`; no drop, no change to existing columns), snapshot `drizzle/meta/0001_snapshot.json`, journal entry idx 1. Generated with `MSYS_NO_PATHCONV=1 docker run --rm -v <repo>:/app -w /app node:24-slim npx drizzle-kit generate` (on Git Bash the `MSYS_NO_PATHCONV=1` prefix is needed, otherwise `-w /app` is rewritten to `C:/Program Files/Git/app`).
- T003, T004: no deviation from the contract. `PurchasedTicket.status` is the literal `'pending'`, as in contracts/interfaces.md.
- Gates at the end of the G1 group: `./scripts/gates.sh` exit 0 (Biome 30 files, tsc clean, 4 files and 52 tests green; `tests/setup.ts` applied migration 0001 on the throwaway Postgres). No test file was added or changed in G1, so no scoped test run was needed.
- T005-T007: `listEventsOnSale` is one grouped query (`left join tickets`, `count(case when status in ('pending','confirmed') then 1 end)`), published events only, sold-out events stay in the list with `availableSeats: 0` so the storefront can show `Ingressos esgotados`. T005 test red first (`listEventsOnSale is not a function`), then green: `npx vitest run tests/purchases.test.ts`, 1 test, on a throwaway `postgres:17-alpine` plus `catraca-gates-app` with `src` and `tests` mounted. The storefront page shows only the visitor link and the sold-out text for now; the participant form is T013. `src/routeTree.gen.ts` unchanged (no route added), so no build was run. Typecheck, lint and the full gates are left to the end of the group by the workflow.
- T008, T010: `tests/gateway.test.ts` (17 tests: 10 cases of `simulateGateway` over finals 0001 to 0004 and 9999 with `random` 0 and 0.999999, 7 cases of `isValidCardNumber`) red first with `Cannot find module '../src/domain/gateway'` (0 tests run), then green: `npx vitest run tests/gateway.test.ts`, 17 tests, on a throwaway `postgres:17-alpine` plus `catraca-gates-app` with `src` and `tests` mounted. `simulateGateway` types its outcome with `import type { GatewayOutcome }` from `purchases.server.ts` instead of redefining the union (type-only, no runtime import). Slow delays apply to finals 0003 and 0004 per contracts/interfaces.md (research.md R3 does not name the finals). Typecheck, lint and the full gates are left to the end of the group by the workflow.
- T009, T011-T013: `purchaseTicket` runs inside `db.transaction`: `select ... for update` on the event row, `event_not_available` unless `published`, `occupiedSeats(tx, ...)` against `capacity` (`sold_out`), then the insert with the locked row's `price_cents`, `gateway_outcome` and `gateway_due_at = now + delayMs`; the card number is never stored. Input checks (16 digits; partner e-mail by `^[^\s@]+@[^\s@]+\.[^\s@]+$`) run before the transaction. The code collision retry (3 attempts) wraps the whole transaction and detects `23505` on `tickets_code_unique` on the error or its `cause` (Drizzle may wrap the driver error); the retry path is not covered by a test (a collision cannot be forced without mocking `randomInt`). `purchaseTicketFn` validates with zod, returns `{ ok: false, error }` and throws `redirect({ href: '/meus-ingressos' })` on success. In `src/routes/index.tsx` the participant form (`Número do cartão`, `Comprar`) shows only for `user.role === 'participant'`; the refusal text is rendered once at page level (`role="alert"`) so `Evento indisponível` survives the `router.invalidate()` that drops the event from the list. T009 red first (`purchaseTicket is not a function`, 6 failed), then green: `npx vitest run tests/purchases.test.ts tests/gateway.test.ts`, 24 tests, same throwaway `postgres:17-alpine` plus `catraca-gates-app` setup. Files formatted with `biome format --write`; typecheck, lint and the full gates are left to the end of the group by the workflow.
- T014-T016: `tests/tickets.test.ts` (13 tests: 4 allowed pairs, 6 illegal pairs, stale `from`, `ALLOWED_TRANSITIONS` literal, `resolveDueTickets` with injected `now`) red first (`Cannot find module` for `tickets.server`, 0 tests run), then green: `npx vitest run tests/tickets.test.ts`, 13 tests, on a throwaway `postgres:17-alpine` plus `catraca-gates-app` with `src`, `tests`, `drizzle` and `scripts` mounted. `resolveDueTickets` runs both `transitionTickets` calls in one `db.transaction`, so a failure leaves no half-applied batch; the `Transaction` type is imported from `events.server.ts`. Typecheck, lint and the full gates are left to the end of the group by the workflow.
- T017-T018: `scripts/worker.ts` ticks with a `setTimeout` chain (250 ms, next tick only after the previous one finished), logs `resolveDueTickets` errors and keeps going; `SIGTERM` sets a flag, the in-flight tick finishes and the process exits 0. Compose service `worker` uses `build: .` plus `image: catraca-app` (as `setup` and `app` do, so `up.sh` builds it) and the planned `command`, `DATABASE_URL`, `depends_on` and `restart`. `docker compose config -q` clean. No test declared; typecheck and lint left to the final gate.
- T018 on the running stack (`up.sh` exit 0; `docker compose ps`: app, db, worker running; the persisted `catraca-data` volume already held 6 tickets from earlier runs, left untouched). Purchases went through the real `purchaseTicketFn` endpoint with the session from `loginFn`, driven by curl (no browser). Results from purchase time: fast `4000000000000001` (`E1RTV1CZ`) pending at 1.4 s, `confirmed` at 4.6 s (due 4.3 s); slow `4000000000000003` (`IBNHJ7KW`) pending at every read until `confirmed` at 38.1 s (due 37.4 s); restart probe `4000000000000003` (`FHY64UGV`), `docker compose restart worker` issued 0.6 s after its purchase, restart took 1.2 s, worker still running, probe `confirmed` at 34.3 s. The slow purchase `IBNHJ7KW` was in flight during the restart and also `confirmed`. Worker logs show no application error; each stop prints `npm error signal SIGTERM` from the `npx` wrapper before the process exits (cosmetic, compose command kept as the plan states). `./scripts/down.sh` exit 0, 0 `catraca` containers left. Rows left in the volume for T024 cleanup: event `evt_t018` and its 3 tickets above.
- T019, T020: `listMyTickets` is one inner join of `tickets` and `events` filtered by `tickets.participant_id`, ordered by `created_at` descending (the column default `now()`, so "one minute apart" in the test comes from real purchase order, not the injected `now`, which only moves `gateway_due_at`). `listMyTicketsFn` (GET, `participantMiddleware`). Route `/meus-ingressos` (`src/routes/meus-ingressos.tsx`, id `/meus-ingressos`, root child, not under `_organizer`): `beforeLoad` sends a visitor to `/entrar` with `search.redirect = location.href` and an organizer to `/`; rows `data-testid="my-ticket"` with event name, `ticketStatusLabel` and code; empty state `Você ainda não tem ingressos.`. `AppFrame.tsx` untouched. T019 red first (`listMyTickets is not a function`), then green: `npx vitest run tests/purchases.test.ts`, 8 tests, throwaway `postgres:17-alpine` plus `catraca-gates-app` with `src`, `tests`, `drizzle` and `scripts` mounted. `src/routeTree.gen.ts` regenerated with `docker run ... node:24-slim npx vite build` (only the `/meus-ingressos` entries added). Typecheck, lint and the full gates are left to the end of the group by the workflow.
- T021-T023: both tests added to `tests/purchases.test.ts` in `describe("concurrency")`, each an `it.each` over rounds 1 to 5. T021: 30 simultaneous `purchaseTicket` calls on a capacity 5 event gave 5 `ok`, 25 `sold_out`, `occupiedSeats` 5. T022: capacity 10 with 3 pending tickets seeded, 10 purchases plus `updateEvent` to capacity 5 in one `Promise.all` (start string built in Brasília time from the stored `startsAt`); afterwards occupied is at most the final capacity, capacity 5 when the edit returned `ok`, capacity 10 on `capacity_below_occupied`. Both passed on first run, as the task expected (lock code is from T011): `npx vitest run tests/purchases.test.ts`, 18 tests, throwaway `postgres:17-alpine` plus `catraca-gates-app`. Sensitivity check: with `.for("update")` temporarily removed from `purchaseTicket` the 10 rounds failed; the change was reverted. T023, `./scripts/gates.sh` three times in a row: exit 0, 0, 0; each run Biome 34 files clean, tsc clean, 7 test files and 100 tests passed.
- T024: quickstart steps 1 to 7 run on `./scripts/up.sh` (exit 0; app, db, worker running), with curl and no browser. Session cookies came from `loginFn` and `signUpFn` through the real `/_serverFn/<id>` endpoints (same seroval body and `Origin` header as the client), not inserted via psql. Step 1: anonymous `/` lists `QS T024 E` with `R$ 100,00` and `Vagas disponíveis: 2`; the draft is not listed. Step 2: the purchase redirects to `/meus-ingressos`; `pendente` was read on the page right after a purchase (`BH145VSZ`), `confirmado` with the 8-character code `JWG8JWMY` on a later read; the 5 s window was not timed. Step 3: `4000000000000004` shows `pendente`; `/` shows `Ingressos esgotados` and `Vagas disponíveis: 0`; `BH145VSZ` is `recusado` and `/` shows `Vagas disponíveis: 1` after about 40 s. Step 4: card `123` returns `invalid_request`, mapped to `Informe os 16 dígitos do cartão` in `src/routes/index.tsx`; no ticket created (the text was checked in the mapping, not rendered). Step 5: price changed to 150 (`ok`), `/` shows `R$ 150,00`; `X4STA3CD` stores `15000`, `JWG8JWMY` and `BH145VSZ` keep `10000`. Step 6 (deviation from quickstart, data only): no seat was free after step 5, so the organizer raised `QS T024 E` capacity from 2 to 3 first; `4000000000000003` (`QG130OE0`) bought, `docker compose restart worker` issued within about 3 s of the purchase response, worker running after restart, `QG130OE0` `confirmado` on the read about 40 s later (confirmation time not timed). Step 7: new participant `QS P2` sees `Você ainda não tem ingressos.`; `QS P1` sees its four tickets and none of P2's.
- T024 cleanup: `./scripts/down.sh` ran after the row cleanup (the database must be up to delete rows); exit 0, 0 `catraca` containers left, volume `catraca_catraca-data` kept. One transaction removed the T024 rows (7 tickets, events `QS T024 E` and `QS T024 Rascunho`, sessions and users `QS P1` and `QS P2`) and the `evt_t018` leftover flagged by T018 (event and its 3 tickets). Not touched, predating this task: 6 tickets `code_e1` to `code_e6` on event `Hacked` (`evt_cfyMQGziBv4phqDU`), events `Show P50`, `Show P125`, `Show C`, and the seed accounts with their sessions. Rows after cleanup: 6 tickets, 4 events, 3 users.
- T025: `./scripts/gates.sh` exit 0 on the tree at the end of G9 (only `specs/003-storefront-purchase-gateway/tasks.md` changed in this group). Biome: 34 files checked, no fixes; tsc: no output (clean); vitest: 7 test files and 100 tests passed (`compose.gates.yaml`: throwaway `postgres:17-alpine` plus `catraca-gates-app`). Vitest spawned its default 7 workers because `gates.sh` takes no worker flag; not changed, same as T023. No test declared for T024 or T025, none added.
