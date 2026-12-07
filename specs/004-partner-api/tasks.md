---
description: "Task list for F04 Partner API"
---

# Tasks: F04 Partner API

**Input**: Design documents from `/specs/004-partner-api/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/interfaces.md](contracts/interfaces.md), [quickstart.md](quickstart.md), [contract.md](contract.md)

**Tests**: included. FR-010 requires the concurrency rounds through the request handler; the plan asks
for tests first. One new test file, `tests/partner.test.ts` (no existing test covers the partner
routes). Card, e-mail and seat rules are already locked by `tests/purchases.test.ts` at the domain
layer; F04 tests assert only the HTTP mapping of each outcome, not the rules again. Every task
touching tests carries a declaration line.

**Organization**: tasks are grouped by user story of the spec.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: user story of spec.md (US1 to US6)

## Rules for the implementer

- Work in the git worktree of branch `004-partner-api` created by the coordinator. Commit after each
  phase, staging explicit paths, with messages in PT-BR. Do not edit anything under `specs/` except
  ticking tasks and adding notes here. Do not push.
- Wave 4 runs F04 to F07 in parallel worktrees. Touch only the files listed in plan.md "Source Code";
  in particular do not edit `purchases.server.ts`, `tickets.server.ts`, `events.server.ts`,
  `README.md`, `docs/state.json` or the `event-sections` components.
- Public signatures and route files are fixed in [contracts/interfaces.md](contracts/interfaces.md);
  tests and code follow them exactly. The three decisions of plan.md are settled; do not reopen them.
- F01 to F03 conventions still apply (see "Notes from implementation" in
  [F03 tasks.md](../003-storefront-purchase-gateway/tasks.md)): `*.server.ts` never imported
  statically by route files (dynamic `import()` inside the handler, as `src/routes/api/health.ts`),
  `src/routeTree.gen.ts` regenerated with
  `MSYS_NO_PATHCONV=1 docker run --rm -v <worktree>:/app -w /app node:24-slim npx vite build` and
  committed, scoped test runs on a throwaway `postgres:17-alpine` plus the `catraca-gates-app` image
  with `src`, `tests`, `drizzle` and `scripts` mounted.
- Use current TanStack Start APIs; server routes per
  `node_modules/@tanstack/start-client-core/skills/start-core/server-routes/SKILL.md` (not memory).
- Code and comments in English. No new dependency, no schema change.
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

- [x] T001 Confirm the worktree is on branch `004-partner-api` and `./scripts/gates.sh` (under the wave lock) exits 0 before any change; record file and test counts in the notes

---

## Phase 2: Foundational

**Purpose**: the key check every route uses, and the date format of the listing.

- [x] T002 [P] In `src/lib/format.ts` add `toIsoWithOffset(date)` per contracts/interfaces.md and research R4 (`America/Sao_Paulo`, `YYYY-MM-DDTHH:mm:ss-03:00`, reuse the existing `Intl.DateTimeFormat` parts pattern with seconds). Test: new, because distinct contract (API date format); `tests/partner.test.ts`, describe `toIsoWithOffset`, one `it` with literal expectations: `2026-12-06T00:00:00.000Z` gives `2026-12-05T21:00:00-03:00`, and `2026-01-01T02:30:05.000Z` gives `2025-12-31T23:30:05-03:00`
- [x] T003 Create `src/domain/partner.server.ts` with `authenticatePartner(request)` (research R2; reads `partner_keys.key` per data-model.md) and a private `jsonError(status, code)` helper returning `Response.json({ error: code }, { status })`. Test: none, because locked by T004's `401` table, which calls the real handlers

**Checkpoint**: format helper test green.

---

## Phase 3: User Story 1 - Partner is authenticated by its key (Priority: P1) 🎯 MVP

**Goal**: all three routes refuse a missing, empty or wrong key with `401` before any other check.

**Independent Test**: contract items for AC-F04-1 and XC-04.

- [x] T004 [US1] `tests/partner.test.ts`, describe `partner API key`. Test: new, because required by AC-F04-1. One `it.each` over the three handlers (`handleListEvents`, `handlePurchase` with event id `evt_missing` and body `{"cardNumber":"123"}`, `handleGetTicket` with `tkt_missing`) crossed with headers: none, `X-Api-Key: ""`, `X-Api-Key: wrong`; each answer is status `401` and JSON body exactly `{ error: "unauthorized" }`. A second `it`: with a partner key row inserted in the test (value `pk_test`), `handleListEvents` answers `200`. Write it, see it fail
- [x] T005 [US1] In `src/domain/partner.server.ts` add `handleListEvents`, `handlePurchase`, `handleGetTicket` as stubs that run `authenticatePartner` first and answer `401` through `jsonError` (the rest comes in US2 to US4); T004 green

**Checkpoint**: T004 green.

---

## Phase 4: User Story 2 - Partner lists the events on sale (Priority: P1)

**Goal**: `GET /api/partner/events` with exactly the five fields (R02, R05).

**Independent Test**: contract items for AC-F04-2 and XC-05.

- [x] T006 [US2] `tests/partner.test.ts`, describe `handleListEvents`. Test: new, because distinct contract (API listing shape; the on-sale filter and seat count are locked by `tests/purchases.test.ts::listEventsOnSale`, not re-asserted beyond one published and one draft). Setup: partner key, one published event (capacity 2, `priceCents` 10000, `startsAt` `2027-01-10T00:00:00.000Z`, one pending ticket) and one draft. Assert status `200` and the body equals the literal array `[{ id, name, startsAt: "2027-01-09T21:00:00-03:00", priceCents: 10000, availableSeats: 1 }]` (exact keys, `toStrictEqual`). Write it, see it fail
- [x] T007 [US2] Implement `handleListEvents` in `src/domain/partner.server.ts` from `listEventsOnSale()` per data-model.md "Mappings" (events `id`, `startsAt`, `priceCents`, `availableSeats`); T006 green
- [x] T008 [US2] Create `src/routes/api/partner/events.ts` (route id `/api/partner/events`, `GET` handler with dynamic import, per contracts/interfaces.md "Route files"). Test: none, because the route only forwards; checked on the stack by T016

**Checkpoint**: T006 green.

---

## Phase 5: User Story 3 - Partner buys one ticket (Priority: P1)

**Goal**: `POST /api/partner/events/{eventId}/purchases` with the brief's error order (R02, R06, R07).

**Independent Test**: contract items for AC-F04-3, AC-F04-6 and XC-06.

- [x] T009 [US3] `tests/partner.test.ts`, describe `handlePurchase`. Test: new, because distinct contract (HTTP mapping of every purchase outcome). One `it.each` table, each row with its own event setup, literal status and body: valid body on a published event with seats gives `202` and body with `ticketId`, `code` (8 chars `A-Z0-9`) and `status: "pending"` exactly; body not JSON gives `422 invalid_request`; `cardNumber` as a JSON number gives `422`; missing `buyerEmail` gives `422`; `cardNumber: "123"` on event id `evt_missing` gives `422` (order: body before event); valid body on `evt_missing`, on a draft and on a cancelled event gives `404 event_not_available`; valid body on a full event gives `409 sold_out`. A second `it`: after a `202`, the stored ticket row has `channel = 'partner'`, `participant_id` null and the sent `buyer_email` (AC-F04-6, data-model.md `tickets` columns). Write it, see it fail
- [x] T010 [US3] Implement `handlePurchase` in `src/domain/partner.server.ts` per research R3 (parse JSON in `try`, two `typeof` checks, then `purchaseTicket` with `buyer: { channel: 'partner', email }`, map `invalid_request` 422, `event_not_available` 404, `sold_out` 409, success 202 with `{ ticketId, code, status }`); T009 green
- [x] T011 [US3] Create `src/routes/api/partner/events/$eventId/purchases.ts` (route id `/api/partner/events/$eventId/purchases`, `POST`, dynamic import). Test: none, because the route only forwards; checked on the stack by T016

**Checkpoint**: T009 green.

---

## Phase 6: User Story 4 - Partner checks a ticket (Priority: P1)

**Goal**: `GET /api/partner/tickets/{ticketId}` for both channels.

**Independent Test**: contract items for AC-F04-4 and XC-06.

- [x] T012 [US4] `tests/partner.test.ts`, describe `handleGetTicket`. Test: new, because distinct contract (ticket read shape). One `it` with one setup: a storefront ticket (participant via `signUp`, `purchaseTicket` with a storefront buyer) and a partner ticket with `checked_in_at` set by a direct update; reading each answers `200` with exactly `{ ticketId, code, eventId, status: "pending", checkedIn }` (`false` for the storefront one, `true` for the other); reading `tkt_missing` answers `404` with exactly `{ error: "ticket_not_found" }`. Write it, see it fail
- [x] T013 [US4] Implement `handleGetTicket` in `src/domain/partner.server.ts` per research R5 and data-model.md "Mappings" (ticket `checkedIn`, ticket `status`); T012 green. Then create `src/routes/api/partner/tickets/$ticketId.ts` (route id `/api/partner/tickets/$ticketId`, `GET`, dynamic import) and regenerate `src/routeTree.gen.ts` with the build command of the rules; commit it

**Checkpoint**: T012 green; `routeTree.gen.ts` lists the three new routes.

---

## Phase 7: User Story 5 - Seats never oversold over HTTP (Priority: P1)

**Goal**: the concurrency proof of FR-010 at the request handler.

**Independent Test**: contract item for AC-F04-5.

- [x] T014 [US5] `tests/partner.test.ts`, describe `concurrency` (locks code from T010, so it may pass on first run; that is expected). Test: new, because required by AC-F04-5 and FR-010. One `it.each` over rounds 1 to 3: a new published event of capacity 5; 30 `handlePurchase` calls with distinct `buyerEmail` and `4000000000000001` through `Promise.all`; literal counts of statuses: 5 `202` and 25 `409`; every `409` body is `{ error: "sold_out" }`. Run `./scripts/gates.sh` (under the wave lock) twice and record both exit codes and test counts in the notes

**Checkpoint**: T014 green in both gate runs.

---

## Phase 8: User Story 6 - Load test beyond the evaluator flow (Priority: P2)

**Goal**: `./scripts/load.sh` per AC-F04-7 and research R7.

**Independent Test**: contract item for AC-F04-7.

- [x] T015 [US6] Create `scripts/load.ts` and `scripts/load.sh` per research R7. `load.ts`: reads `LOAD_BASE_URL` and uses the seeded partner key `pk_test_catraca_parceiro`; finds organizer A by e-mail `organizador.a@catraca.test`; creates and publishes events with `createEvent` and `publishEvent` from `src/domain/events.server.ts` (names prefixed `Carga`, start 30 days ahead, price R$ 10,00); burst: 5 rounds, each a new event of capacity 5 with 200 simultaneous POSTs, expects exactly 5 `202` and 195 `409` and no other status, network error or timeout (per-request timeout 30 s); spread: 10 new events of capacity 20, 50 POSTs each, all 500 at once with card `4000000000000001`, expects 20 `202` per event, then polls each ticket every 250 ms and fails if any reads `confirmed` more than 5000 ms after its own `202`; overall limit 60 s; prints one line per round and per event; exits 0 only if all checks hold. `load.sh`: `set -euo pipefail`, `cd` to the repo root, runs `docker compose run --rm --no-deps -e LOAD_BASE_URL=http://app:3000 app npx tsx scripts/load.ts` and propagates its exit code; executable bit set (`git update-index --chmod=+x`). Test: none, because the script is itself the check (AC-F04-7) and is run on the stack by T016

**Checkpoint**: the script exists and typechecks.

---

## Phase 9: Polish & Cross-Cutting Concerns

- [x] T016 Under the wave lock: `./scripts/up.sh`, run [quickstart.md](quickstart.md) steps 1 to 7 with curl (organizer steps through the real server functions with a session from `loginFn`, as F03 T024 did), including `./scripts/load.sh` (record its output and exit code), then remove the rows the steps created (events named `Carga` included) and `./scripts/down.sh`. Done when every expected status and body was observed; fix what fails
- [x] T017 Run `./scripts/gates.sh` once (under the wave lock) and report: files changed and the output of lint, typecheck and tests. Do not push, do not write an evaluation report, do not merge, do not edit `docs/state.json`: the coordinator does those

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → US1 → US2 → US3 → US4 → US5 → US6 → Polish.
- US1 creates the handler stubs US2 to US4 fill. US5 needs US3. US6 needs US2 to US4 on the stack.
- Inside each story: test first (see it fail), then domain, then route file.
- `tests/partner.test.ts` is edited by T002, T004, T006, T009, T012 and T014, and
  `src/domain/partner.server.ts` by T003, T005, T007, T010 and T013, so none of these is [P] with
  another.

## Parallel Opportunities

- T002 (format helper) with T003. T015 (scripts) could start after T013, but it is run in T016.
- One implementer is enough; [P] only marks tasks that do not block each other.

## Implementation Strategy

MVP is US1: the key gate on all three routes. US2 to US4 complete the fixed contract; US5 proves R07
at the handler; US6 adds the load evidence. After T017 the feature goes to the independent evaluator
with [contract.md](contract.md); failed items come back as new tasks appended to this file.

## Notes from implementation

(The implementer records here route ids, API differences and anything that deviates from the design
documents.)
- T001: branch `004-partner-api`, `./scripts/gates.sh` under the wave lock before any change: exit 0; Biome 34 files clean, tsc clean, 7 test files and 100 tests passed.
- T002: `tests/partner.test.ts` created with describe `toIsoWithOffset` (one `it`, the two literal cases), red first (`toIsoWithOffset is not a function`), then green with `npx vitest run tests/partner.test.ts` (1 test) on a throwaway `postgres:17-alpine` plus `catraca-gates-app` with `src`, `tests`, `drizzle` and `scripts` mounted. `toIsoWithOffset` reuses `parts()`; `second: "2-digit"` was added to the existing `dateTimeFormat` (the other helpers read only their own parts, so their output is unchanged).
- T003: `src/domain/partner.server.ts` has `authenticatePartner` (empty or missing `X-Api-Key` is false, else one `select` on `partner_keys.key` with `limit 1`) and the private `jsonError`. `jsonError` has no caller until T005, so `tsc --noEmit` (`noUnusedLocals`) fails between T003 and T005; typecheck is left to the final gate.
- T004, T005: `tests/partner.test.ts` got describe `partner API key`: one `it.each` of 9 rows (three handlers crossed with no header, `X-Api-Key: ""`, `X-Api-Key: wrong`) asserting `401` and body `toStrictEqual({ error: "unauthorized" })`, plus one `it` where an inserted `pk_test` row makes `handleListEvents` answer `200`. Red first against the T003 version of `partner.server.ts` (`handleListEvents is not a function`, 10 of 11 failed), then green with `npx vitest run tests/partner.test.ts` (11 tests) on a throwaway `postgres:17-alpine` plus `catraca-gates-app`. The stubs in `partner.server.ts` run `authenticatePartner` first and answer `401` through `jsonError`; for an authenticated request `handleListEvents` answers `200 []` (needed by the second test; T007 replaces it) and `handlePurchase` and `handleGetTicket` answer `501 not_implemented` (T010 and T013 replace them). `_eventId` and `_ticketId` are underscore-prefixed so `noUnusedParameters` stays quiet until then.
- T006-T008: `tests/partner.test.ts` got describe `handleListEvents`: one `it` with a published event (capacity 2, one pending ticket) and a draft, asserting `200` and the body `toStrictEqual` of the literal one-element array (`startsAt` `2027-01-09T21:00:00-03:00`, `availableSeats` 1). Red first (`expected [] to strictly equal [ Array(1) ]`, against the T005 stub), then green with `npx vitest run tests/partner.test.ts` (12 tests) on a throwaway `postgres:17-alpine` plus `catraca-gates-app`. The organizer is inserted directly into `users` (the test needs only the foreign key, not `signUp`). `handleListEvents` maps `listEventsOnSale()` to `{ id, name, startsAt: toIsoWithOffset(...), priceCents, availableSeats }`, dropping `location`. `src/routes/api/partner/events.ts` (route id `/api/partner/events`, `GET` with dynamic import of `#/domain/partner.server`) was created; `src/routeTree.gen.ts` is not regenerated here, T013 does it for the three routes, so `tsc` may flag the route id until then. Files formatted with `biome format --write` in the app image.
- T009-T011: `tests/partner.test.ts` got describe `handlePurchase`: one `it.each` of 9 rows (202 with exact `ticketId`/`code`/`status`, non-JSON body, numeric `cardNumber`, missing `buyerEmail`, invalid body on an unknown event, valid body on unknown, draft and cancelled events, full event) each asserting status and body with `toStrictEqual`, plus one `it` reading the stored ticket row (`channel` partner, `participant_id` null, sent `buyer_email`). Red first (10 failed against the 501 stub), then green with `npx vitest run tests/partner.test.ts` (22 tests) on a throwaway `postgres:17-alpine` plus `catraca-gates-app`. `handlePurchase` parses JSON in `try`, checks the two `typeof string` fields, calls `purchaseTicket` with `buyer: { channel: 'partner', email }` and maps `invalid_request` 422, `event_not_available` 404, `sold_out` 409, success 202 `{ ticketId, code, status }`. Route `src/routes/api/partner/events/$eventId/purchases.ts` (id `/api/partner/events/$eventId/purchases`, `POST`, dynamic import); `routeTree.gen.ts` is regenerated in T013.
- T012, T013: `tests/partner.test.ts` got describe `handleGetTicket` with one `it`: a storefront ticket (participant via `signUp`, `purchaseTicket`) and a partner ticket with `checked_in_at` set by a direct update, each read answers `200` and `toStrictEqual` `{ ticketId, code, eventId, status: "pending", checkedIn }` (`false` then `true`), and `tkt_missing` answers `404` `{ error: "ticket_not_found" }`. Red first (`expected 501 to be 200`, against the T005 stub), then green with `npx vitest run tests/partner.test.ts` (23 tests) on a throwaway `postgres:17-alpine` plus `catraca-gates-app`. `handleGetTicket` selects `id, code, event_id, status, checked_in_at` by id with `limit 1`, any channel, no ownership check (R5). Route `src/routes/api/partner/tickets/$ticketId.ts` (id `/api/partner/tickets/$ticketId`, `GET`, dynamic import). `src/routeTree.gen.ts` regenerated: a bind mount of `src` fails with `EXDEV` on the generated file's rename, so the build ran in a container created from `catraca-gates-app`, with `docker cp src/.` in, `docker start -a` of `npx vite build`, and `docker cp` of `src/routeTree.gen.ts` out; it now lists `/api/partner/events`, `/api/partner/events/$eventId/purchases` and `/api/partner/tickets/$ticketId` (diff holds only partner entries). Typecheck and Biome stay for the final gate.
- T014: `tests/partner.test.ts` got describe `concurrency` with one `it.each` over rounds 1 to 3: a new published event of capacity 5 and 30 `handlePurchase` calls (distinct `buyerEmail`, card `4000000000000001`) through `Promise.all`; exactly 5 `202` and 25 `409`, every `409` body `toStrictEqual({ error: "sold_out" })`. It passed on first run, as the task expected (locks the T010 code), scoped `npx vitest run tests/partner.test.ts`: 26 tests on a throwaway `postgres:17-alpine` plus `catraca-gates-app`. `./scripts/gates.sh` under the wave lock, run 1: exit 0, Biome 38 files clean, tsc clean, 8 test files and 126 tests passed. Run 2: exit 0, same counts (38 files, 8 test files, 126 tests).
- T015: `scripts/load.ts` and `scripts/load.sh` created; no test, as the task declares, so no red step. `load.sh` mode 100755 in the index. Typecheck `npx tsc --noEmit` in the `catraca-gates-app` image with the worktree `src`, `scripts`, `tests` and `drizzle` mounted: exit 0 (whole project, since it cannot be scoped to one file). Smoke: `npx tsx scripts/load.ts` without `LOAD_BASE_URL` in the same image loads the module graph and exits 1 with `LOAD_BASE_URL is required`; the real run against the stack is T016. The spread check also requires 30 `409` per event (50 POSTs minus 20 `202`), inferred from "expects 20 `202` per event" and not stated in R7.
- T016: under the wave lock, `./scripts/up.sh` exit 0 (app, db, worker healthy), quickstart steps 1 to 7 with curl, organizer and participant steps through the real `/_serverFn/<id>` endpoints (ids read from the server manifest in the built image, `loginFn` cookies, seroval body made with the `seroval` package inside the app container, `Origin` header), not inserted via psql. Step 1: the three routes answered `401 {"error":"unauthorized"}`. Step 2: draft `QS F04 E` (capacity 2, R$ 100,00) absent from the listing; after publish the listing shows `priceCents` 10000, `availableSeats` 2, `startsAt` `2027-03-10T20:00:00-03:00`. Step 3: partner purchase `202` `pending` (`tkt_17_NqMICr32y8HGX`), first read already `confirmed`, `checkedIn` false. Step 4: storefront purchase as `participante@catraca.test` redirected to `/meus-ingressos`; listing `availableSeats` 0; next API purchase `409 {"error":"sold_out"}`; `/` shows `Vagas disponíveis: 0` and `Ingressos esgotados` on the `QS F04 E` row; the storefront ticket `tkt_VFlCndBe23Tue4Mk` read through the API: `200`, `confirmed`. Step 5: card `123` on the event `422 invalid_request` and on `nope` `422 invalid_request`; valid body on `nope` `404 event_not_available`; ticket `nope` `404 ticket_not_found`. Step 6: 30 concurrent curls on a new capacity-5 event: `5 202` and `25 409`. Step 7: `./scripts/load.sh` exit 0, 5 burst rounds each `202=5 409=195 other=0`, 10 spread events each `202=20 409=30 confirmed=20/20`, slowest confirmation 4483 ms (limit 5000), total 11.8 s. The shared database volume already held rows from other waves (`Loja *`, `Rajada 1`, `Rajada 2` events and their tickets); they were not touched. Cleanup in one transaction: 232 tickets, 17 events (`Carga *`, `QS F04 E`, `QS F04 Rajada`) and the 2 sessions this task created; then `./scripts/down.sh` exit 0 (no `catraca-` container left, volume kept) and the lock released. The `+x` index change of `scripts/load.sh` that T015 left staged is committed with this task.
- T017: `./scripts/gates.sh` under the wave lock, exit 0: Biome 38 files clean, tsc clean, 8 test files and 126 tests passed. No product file changed by this task.
