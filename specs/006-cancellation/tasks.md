---
description: "Task list for F06 Cancellation"
---

# Tasks: F06 Cancellation

**Input**: Design documents from `/specs/006-cancellation/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/interfaces.md](contracts/interfaces.md), [quickstart.md](quickstart.md), [contract.md](contract.md)

**Tests**: included (constitution: automated tests in the gates; plan asks for tests first). One new
test file, `tests/cancellation.test.ts`. Already locked elsewhere and not re-asserted: edit and
publish of a cancelled event (`tests/events.test.ts` "refuses to edit or publish a cancelled event and
leaves the row unchanged"), cancelled events off sale and refusing purchases
(`tests/purchases.test.ts::listEventsOnSale` and `::purchaseTicket`), late gateway answers on
non-pending tickets (`tests/tickets.test.ts` "applies the gateway answer of due pending tickets once"
and "changes nothing when the ticket already left the expected status"), ownership guard
(`tests/events.test.ts::ownership`). Every task touching tests carries a declaration line.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: user story of spec.md (US1 to US3)

## Rules for the implementer

- Work in the git worktree of branch `006-cancellation` created by the coordinator. Commit after each
  phase, staging explicit paths, with messages in PT-BR. Do not edit anything under `specs/` except
  ticking tasks and adding notes here. Do not push.
- Wave 4 runs F04 to F07 in parallel worktrees. Touch only the files listed in plan.md "Project
  Structure"; F06 is the only wave 4 feature allowed to edit the management page, and only as T011
  says. Do not edit `events.server.ts`,
  `purchases.server.ts`, `tickets.server.ts`, `src/lib/format.ts`, `README.md`, `docs/state.json` or
  the other `event-sections` components.
- Public signatures and texts are fixed in [contracts/interfaces.md](contracts/interfaces.md); tests
  and code follow them exactly.
- F01 to F03 conventions still apply (see "Notes from implementation" in
  [F03 tasks.md](../003-storefront-purchase-gateway/tasks.md)): server function validator
  `.validator(...)`, mutations through `useServerFn`, `*.server.ts` never imported by components or
  route files (only `import type`), scoped test runs on a throwaway `postgres:17-alpine` plus the
  `catraca-gates-app` image with `src`, `tests`, `drizzle` and `scripts` mounted (on Git Bash prefix
  `MSYS_NO_PATHCONV=1`). No route is added, so `src/routeTree.gen.ts` must stay unchanged.
- Use current TanStack Start APIs; when unsure read `node_modules/@tanstack/*/skills/` (not memory).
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

- [x] T001 Confirm the worktree is on branch `006-cancellation` and `./scripts/gates.sh` (under the wave lock) exits 0 before any change; record file and test counts in the notes

---

## Phase 2: User Story 1 - Organizer cancels a published event (Priority: P1) 🎯 MVP

**Goal**: cancel sets the event to cancelled and propagates to its tickets at once.

**Independent Test**: contract items X01 to X05.

- [x] T002 [US1] `tests/cancellation.test.ts`, describe `cancelEvent`. Test: new, because distinct contract (no existing test covers cancellation). One `it` with one setup: organizer A's published event with tickets inserted directly in each status `pending`, `confirmed` (one with `checked_in_at` set), `declined`, plus a confirmed ticket of another event of A. `cancelEvent(A, eventId)` returns literal `{ ok: true, refunded: 2, cancelled: 1 }`; afterwards event `status` is `cancelled`, the event's tickets are `cancelled`, `refunded`, `refunded`, `declined` (checked-in one keeps `checked_in_at`), and the other event's ticket stays `confirmed` (data-model.md `events.status`, `tickets.status`, `tickets.checked_in_at`). A second `it.each` table with literal results: draft event gives `not_cancellable`; already cancelled event gives `not_cancellable`; organizer B on A's event gives `not_found`; missing id gives `not_found`; in each row the event and ticket rows are unchanged. Write them, see them fail
- [x] T003 [US1] Create `src/domain/cancellation.server.ts` with `cancelEvent` per research R1 and contracts/interfaces.md (event row lock filtered by owner, `transitionTickets` for both pairs, nothing else writes `tickets.status`); T002 green
- [x] T004 [US1] `tests/cancellation.test.ts`, describe `concurrency`. Test: new, because distinct contract (cancel racing purchases, SC-002). One `it.each` over rounds 1 to 3: a new published event of capacity 20; 15 `purchaseTicket` calls (partner buyers, `4000000000000001`) and one `cancelEvent` through one `Promise.all`; afterwards literal checks: 0 tickets of the event in `pending` or `confirmed`, every purchase result is `ok` or `event_not_available`, and the number of `cancelled` tickets equals the number of `ok` purchases. Locks code from T003, so it may pass on first run; record a sensitivity check in the notes (temporarily drop the event `for update` in `cancelEvent`, run, revert)
- [x] T005 [US1] Create `src/domain/cancellation.functions.ts` with `cancelEventFn` per research R3 and contracts/interfaces.md (POST, `organizerMiddleware`, validator `{ eventId: string }`, `requireEventOwner(context.user, eventId)` first, then `cancelEvent`; `not_found` after the guard throws `notFound()`). Test: none, because the guard is locked by `tests/events.test.ts::ownership` and the wiring is checked by contract X08
- [x] T006 [US1] Fill `src/components/event-sections/CancelSection.tsx` per research R4 and contracts/interfaces.md (button `Cancelar evento` only while published; `useServerFn(cancelEventFn)`; on success `router.invalidate()`; on `not_cancellable` show `Somente evento publicado pode ser cancelado` and `router.invalidate()`; button disabled while pending). Test: none, because display-only, checked by contract X01 and X05

- [x] T011 [US1] In `src/routes/_organizer/organizador.eventos.$eventId.tsx` render `EventForm` only when `event.status !== 'cancelled'` (research R4, page change); change nothing else in the file. Test: none, because display-only, checked by contract X05; the server-side rejection is locked by `tests/events.test.ts` "refuses to edit or publish a cancelled event and leaves the row unchanged"

**Checkpoint**: T002 and T004 green; section works on the stack.

---

## Phase 3: User Story 2 - Late gateway answers change nothing (Priority: P1)

**Goal**: end-to-end proof of R11's late-answer rule with real slow cards.

**Independent Test**: contract item X06.

- [x] T007 [US2] On the stack (under the wave lock, ending with `./scripts/down.sh`): buy a published event with `4000000000000003` and with `4000000000000004` (both slow), cancel the event within 10 s, and read both tickets every 5 s until 45 s after the purchases; both stay `cancelled` at every read. Record times and reads in the notes. Test: none, because the rule is locked by `tests/tickets.test.ts` ("applies the gateway answer of due pending tickets once", "changes nothing when the ticket already left the expected status")

---

## Phase 4: User Story 3 - Only the owner cancels (Priority: P1)

**Goal**: non-owners cannot cancel.

**Independent Test**: contract items X07 and X08.

- [x] T008 [US3] On the stack (under the wave lock, ending with `./scripts/down.sh`): capture the `cancelEventFn` request as organizer A on one event; replay it for another published event of A with organizer B's session cookie, the seed participant's, and none; each is refused and the event stays `published`. Record commands and answers in the notes; fix what fails. Test: none, because the guard is locked by `tests/events.test.ts::ownership`

---

## Phase 5: Polish & Cross-Cutting Concerns

- [x] T009 Under the wave lock: `./scripts/up.sh`, run [quickstart.md](quickstart.md) steps 1 to 6 (storefront purchases; browser if available, otherwise curl through the real server functions with a session from `loginFn`, as F03 T024 did), then remove the rows the steps created and `./scripts/down.sh`. Done when every expected state and text was observed; fix what fails
- [x] T010 Run `./scripts/gates.sh` once (under the wave lock) and report: files changed and the output of lint, typecheck and tests. Do not push, do not write an evaluation report, do not merge, do not edit `docs/state.json`: the coordinator does those

---

## Dependencies & Execution Order

- T001 → T002 → T003 → T004 → T005 → T006 → T011 → T007 → T008 → T009 → T010. T007 and T008 can share one
  bring-up.
- `tests/cancellation.test.ts` is edited by T002 and T004, so they are not [P].

## Implementation Strategy

MVP is US1. US2 and US3 prove the late-answer rule and the guard on the stack. After T010 the feature
goes to the independent evaluator with [contract.md](contract.md); failed items come back as new
tasks appended here.

## Notes from implementation

(The implementer records here anything that deviates from the design documents.)

- T001 baseline (branch `006-cancellation`, `./scripts/gates.sh` under lock, exit 0): biome checked 34 files, 0 fixes; tsc clean; vitest 7 test files, 100 tests passed.
- T002, T003: `tests/cancellation.test.ts` (describe `cancelEvent`, 5 tests: one effects test plus the `it.each` refusal table, with a before/after snapshot of events and tickets) red first (module `cancellation.server` missing), then `src/domain/cancellation.server.ts` per R1 (event row `for update` filtered by owner, `transitionTickets` pending to cancelled and confirmed to refunded). Scoped run `npx vitest run tests/cancellation.test.ts`, 5 tests green, on a throwaway `postgres:17-alpine` plus `catraca-gates-app` with `src`, `tests`, `drizzle` and `scripts` mounted. Typecheck and lint are left to the final gates.
- T004: `describe("concurrency")` added to `tests/cancellation.test.ts` (`it.each` rounds 1 to 3, capacity 20, 15 `purchaseTicket` calls plus one `cancelEvent` in one `Promise.all`; 0 pending/confirmed tickets, every purchase `ok` or `event_not_available`, `cancelled` count equals `ok` purchases). Passed on first run as expected: `npx vitest run tests/cancellation.test.ts`, 8 tests, throwaway `postgres:17-alpine` plus `catraca-gates-app`. Sensitivity check: dropping only `.for("update")` from `cancelEvent` did NOT fail the test (the `UPDATE events` that follows takes the same row lock, so the outcome stays correct); the stronger mutation (no `for update` and the `UPDATE events` moved after the ticket transitions) failed rounds 2 and 3 with 9 live tickets, then reverted (the file is back to the T003 content).
- T005, T006, T011 (G4): `src/domain/cancellation.functions.ts` (`cancelEventFn`, guard first, `not_found` throws `notFound()`), `CancelSection.tsx` (button, pending, refusal text, `router.invalidate()` on both outcomes), and the page wraps `EventForm` in `event.status !== "cancelled"`. Deviation: the wrap re-indents the `EventForm` block by one tab (formatter output), no other line of the page changed. No test declared by the task; scoped test run skipped (no test covers these files), typecheck `npx tsc --noEmit` exit 0 as the fallback gate. Browser and curl checks are T007 to T009.
- T007, T008 (G5): one bring-up under the wave lock (`lock.sh acquire`, `./scripts/up.sh` exit 0, `./scripts/down.sh` exit 0, `lock.sh release`), no browser: requests through the real `/_serverFn/<id>` endpoints with seroval bodies (`{"t":<node>,"f":63,"m":[]}`, header `x-tsr-serverFn: true`, `Origin: http://localhost:3000`), sessions from `loginFn` for organizer A, organizer B and the seed participant. T007: event `F06 85282 Show` (capacity 5, `50`) published; purchases with `4000000000000003` (`HY1B79FA`) and `4000000000000004` (`7T1VVTMO`) at 16:01:25.77 (both `pending`); `cancelEventFn` as A at +3.5 s returned `ok: true, refunded: 0, cancelled: 2`, event `cancelled`. Reads at +3.8, 9.0, 14.3, 19.5, 24.7, 29.9, 35.1, 40.3, 45.6 s and a last one at +51 s: both tickets `cancelled` at every read (the slow approvals were due at about 35 s to 40 s and changed nothing). T008: events `F06 85282 Alvo` and `Alvo2`, both published; replay of the cancel request for `Alvo` as organizer B returned the serialized `isNotFound` error, as the seed participant a serialized redirect to `/`, with no cookie a redirect to `/entrar` (all HTTP 200, the framework serializes both); `Alvo` stayed `published` after each. Control: the owner's replay on `Alvo` returned `ok` and set it `cancelled`. Nothing needed fixing. Cleanup before `down.sh`: the 2 tickets, 3 events and the 4 sessions created by this run were deleted (21 tickets and 3 sessions of earlier runs untouched). The driver scripts lived in the session scratchpad, outside the repository.
- T009 (G6): quickstart steps 1 to 6 on the stack under the wave lock (`lock.sh acquire`, `./scripts/up.sh` exit 0, `./scripts/down.sh` exit 0, `lock.sh release`), no browser: same real `/_serverFn/<id>` calls as T007, T008 (sessions from `loginFn`) plus SSR `GET` of the pages with the session cookie, text read with tags and scripts stripped. Step 1: event `F06 Q50166 Show` (capacity 5, published; organizer page before cancel shows `Publicado`, `Cancelar evento` and `Salvar alterações`); purchases at 16:04:11.06 with `4000000000000003` (T5 `DYBEEC3W`) and `4000000000000001` (T6 `COTMIBRX`); T6 read `confirmed` in the database at +4.2 s (T5 `pending`). Step 2: `cancelEventFn` as A at +5.5 s from T5 returned `ok: true, refunded: 1, cancelled: 1`; organizer page now shows `Cancelado` and neither `Cancelar evento`, `Salvar alterações` nor `Publicar`. Step 3: right after the cancel T5 `cancelled`, T6 `refunded`, event `cancelled`; `/meus-ingressos` shows `F06 Q50166 Show estornado COTMIBRX` and `F06 Q50166 Show cancelado DYBEEC3W`; `/` does not list the event; a new purchase of it returned `event_not_available` and created no ticket. Step 4 is the page read of step 2. Step 5: at +46.8 s from T5 T5 still `cancelled`, T6 `refunded`. Step 6: `cancelEventFn` replay as organizer B on a published event of A returned the serialized `isNotFound`, event stayed `published`. Not observed on the page: the `confirmado` text for T6 before the cancel (my first regex was wrong, the database read `confirmed` instead); everything else matched the expected states and texts. Cleanup before `down.sh`: the 2 tickets, 2 events and 4 sessions of this run deleted (21 tickets and 3 sessions of earlier runs untouched). Nothing needed fixing. The driver scripts lived in the session scratchpad, outside the repository.
- T010 (G6): `bash ~/.catraca-wave4/lock.sh run ./scripts/gates.sh` exit 0, `==> Gates passed`: biome `Checked 36 files, No fixes applied`; `tsc --noEmit` clean; vitest 8 test files, 108 tests passed (baseline in T001 was 7 files, 100 tests: the difference is `tests/cancellation.test.ts`, 8 tests). Files changed on the branch versus `main`: `src/domain/cancellation.server.ts`, `src/domain/cancellation.functions.ts`, `src/components/event-sections/CancelSection.tsx`, `src/routes/_organizer/organizador.eventos.$eventId.tsx`, `tests/cancellation.test.ts` and this `tasks.md`; `src/routeTree.gen.ts` unchanged. No push, no evaluation report, no merge, `docs/state.json` untouched.
