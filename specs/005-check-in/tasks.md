---
description: "Task list for F05 Check-in"
---

# Tasks: F05 Check-in

**Input**: Design documents from `/specs/005-check-in/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/interfaces.md](contracts/interfaces.md), [quickstart.md](quickstart.md), [contract.md](contract.md)

**Tests**: included (constitution: automated tests in the gates; plan asks for tests first). One new
test file, `tests/checkin.test.ts` (no existing test covers check-in). Ownership is locked by
`tests/events.test.ts::ownership` (`requireEventOwner`) and not re-asserted; the wiring of the guard
in `checkInFn` is checked by the evaluator (contract K08). Every task touching tests carries a
declaration line.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: user story of spec.md (US1, US2)

## Rules for the implementer

- Work in the git worktree of branch `005-check-in` created by the coordinator. Commit after each
  phase, staging explicit paths, with messages in PT-BR. Do not edit anything under `specs/` except
  ticking tasks and adding notes here. Do not push.
- Wave 4 runs F04 to F07 in parallel worktrees. Touch only the files listed in plan.md "Project
  Structure"; in particular do not edit the management page, `events.server.ts`,
  `purchases.server.ts`, `tickets.server.ts`, `src/lib/format.ts`, `README.md`, `docs/state.json` or
  the other `event-sections` components.
- Public signatures, texts and test ids are fixed in
  [contracts/interfaces.md](contracts/interfaces.md); tests and code follow them exactly.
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

- [x] T001 Confirm the worktree is on branch `005-check-in` and `./scripts/gates.sh` (under the wave lock) exits 0 before any change; record file and test counts in the notes

---

## Phase 2: User Story 1 - Organizer checks a ticket in at the door (Priority: P1) 🎯 MVP

**Goal**: the R10 message for any code, check-in recorded once.

**Independent Test**: contract items K01 to K06.

- [x] T002 [US1] `tests/checkin.test.ts`, describe `checkIn`. Test: new, because distinct contract (R10 order; no existing test covers check-in). One `it.each` table over the precedence cases, each row with its own setup through direct inserts (event of organizer A, tickets with given status and `checked_in_at`) and a literal expected result: unknown code `ZZZZZZZZ` gives `invalid_ticket`; confirmed code of another event gives `invalid_ticket`; cancelled event with a confirmed-then-refunded ticket of its own gives `event_cancelled`; cancelled event with a code of another event gives `invalid_ticket`; `pending` gives `not_confirmed`; `declined` gives `not_confirmed`; confirmed with `checked_in_at` set gives `already_used`; confirmed not checked in gives `admitted`. A second `it`: after `admitted` with injected `now`, the row has `status = 'confirmed'` and `checked_in_at` equal to `now`, and a second `checkIn` gives `already_used` and leaves `checked_in_at` unchanged (data-model.md `tickets.checked_in_at`). Write them, see them fail
- [x] T003 [US1] Create `src/domain/checkin.server.ts` with `CheckInResult` and `checkIn` per research R1 and data-model.md (`tickets.checked_in_at`, `tickets.status` not written); T002 green
- [x] T004 [US1] `tests/checkin.test.ts`, describe `concurrency`. Test: new, because required by FR-003 (exactly once under simultaneous attempts). One `it.each` over rounds 1 to 3: a confirmed ticket; 10 `checkIn` calls with its code through `Promise.all`; literal counts: 1 `admitted`, 9 `already_used`. Locks code from T003, so it may pass on first run; record a sensitivity check in the notes (temporarily drop `for update`, see it fail, revert)
- [x] T005 [US1] Create `src/domain/checkin.functions.ts` with `checkInFn` per contracts/interfaces.md and research R2, R3 (POST, `organizerMiddleware`, validator `{ eventId: string, code: string }`, `requireEventOwner(context.user, eventId)` first, then `checkIn(eventId, code.trim().toUpperCase())`, returns `{ result }`). Test: none, because the guard is locked by `tests/events.test.ts::ownership` and the wiring is checked by contract K08
- [x] T006 [US1] Fill `src/components/event-sections/CheckInSection.tsx` per research R4 and contracts/interfaces.md (heading, field, button, result element and the five messages; `useServerFn(checkInFn)`; clear the field and `router.invalidate()` after each answer; field shown in every event state). Test: none, because display-only, checked by contract K01 to K06

**Checkpoint**: T002 and T004 green; section works on the stack.

---

## Phase 3: User Story 2 - Only the owner checks in (Priority: P1)

**Goal**: non-owners cannot reach the field nor check in.

**Independent Test**: contract items K07 and K08.

- [x] T007 [US2] On the stack (under the wave lock, ending with `./scripts/down.sh`): as organizer B open organizer A's management URL and confirm no `Check-in` heading; replay the `checkInFn` request captured as A (same body, `Origin` and headers) with B's session cookie, then with a participant's, then with none; each is refused (`404` or error) and the ticket's `checked_in_at` is unchanged. Record the commands and answers in the notes; fix what fails. Test: none, because the guard is locked by `tests/events.test.ts::ownership`

**Checkpoint**: K07 and K08 pass on the stack.

---

## Phase 4: Polish & Cross-Cutting Concerns

- [x] T008 Under the wave lock: `./scripts/up.sh`, run [quickstart.md](quickstart.md) steps 1 to 4 (browser if available, otherwise curl through the real server functions with a session from `loginFn`, as F03 T024 did), then remove the rows the steps created and `./scripts/down.sh`. Done when every expected message was observed; fix what fails
- [x] T009 Run `./scripts/gates.sh` once (under the wave lock) and report: files changed and the output of lint, typecheck and tests. Do not push, do not write an evaluation report, do not merge, do not edit `docs/state.json`: the coordinator does those

---

## Dependencies & Execution Order

- T001 → T002 → T003 → T004 → T005 → T006 → T007 → T008 → T009.
- `tests/checkin.test.ts` is edited by T002 and T004, so they are not [P].

## Implementation Strategy

MVP is US1. US2 proves the guard on the stack. After T009 the feature goes to the independent
evaluator with [contract.md](contract.md); failed items come back as new tasks appended here.

## Notes from implementation

(The implementer records here anything that deviates from the design documents.)

- T001: worktree on branch `005-check-in`, clean before the change. Baseline `bash ~/.catraca-wave4/lock.sh run ./scripts/gates.sh` exit 0: Biome checked 34 files, tsc clean, 7 test files and 100 tests green.
- T002, T003: `tests/checkin.test.ts` (describe `checkIn`: one `it.each` of 8 precedence rows plus one test for the recorded check-in with injected `now`; 9 tests) red first (`Cannot find module '../src/domain/checkin.server'`, 0 tests run), then green with `src/domain/checkin.server.ts`: `npx vitest run tests/checkin.test.ts`, 9 passed, on a throwaway `postgres:17-alpine` plus `catraca-gates-app` with `src`, `tests`, `drizzle` and `scripts` mounted. `checkIn` locks the ticket row only (`for("update", { of: tickets })`, the event row is joined for its status but not locked, so it does not contend with F03's event lock). Typecheck, lint and the full gates are left to the end of the group by the workflow.
- T004: `tests/checkin.test.ts` describe `concurrency`: `it.each` rounds 1 to 3, each a confirmed ticket and 10 `checkIn` calls through `Promise.all`, expecting 1 `admitted` and 9 `already_used`. `npx vitest run tests/checkin.test.ts` on the throwaway `postgres:17-alpine` plus `catraca-gates-app`: 12 passed. Sensitivity check: with `.for("update", { of: tickets })` removed from `src/domain/checkin.server.ts`, rounds 2 and 3 failed (round 1 passed by timing); file restored, 12 passed again. Typecheck, lint and the full gates are left to the end of the group by the workflow.
- T005, T006: `checkInFn` and `CheckInSection` written with no test (both declared "Test: none"). `CheckInSection` submits through a `<form onSubmit>` like `EventForm`, so Enter also validates (the button stays `Validar`). Scoped check: no test file covers the two new files, so the only run was `tsc --noEmit` in `catraca-gates-app` with `src`, `tests`, `drizzle`, `scripts` mounted: exit 0. Biome and the full gates are left to T009.
- T007: run on `./scripts/up.sh` under the wave lock (exit 0, app, db, worker healthy), with curl and no browser. Sessions came from `loginFn` through the real `/_serverFn/<id>` endpoint (seroval body from `toJSONAsync` run inside the app container, headers `content-type: application/json`, `x-tsr-serverfn: true`, `Origin: http://localhost:3000`); `checkInFn` id `1efc4757...5173`. Setup: A (`organizador.a`) created and published `T007 Porta` (`evt_SZXrDnDRQim1Pph6`, capacity 3, `50`); seed participant bought it with `4000000000000001`, ticket `ECIGXWMI` `confirmed` within 8 s. Page: `GET /organizador/eventos/evt_SZXrDnDRQim1Pph6` as A returned 200 with `Check-in` once; as B returned 404 with no `Check-in`, no `Código do ingresso` and no event name. Control: `checkInFn` as A with `zzzzzzzz` returned `result: invalid_ticket` (request shape accepted). Replays of the same body with code `ECIGXWMI`: B's cookie returned `error: { isNotFound: true }` (200 envelope), the participant's cookie returned a serialized redirect to `/` (307), no cookie returned a serialized redirect to `/entrar` (307); none carried a `result`. `select code, checked_in_at is null from tickets` afterwards: `ECIGXWMI|t` (unchanged). Nothing failed, no code change. Cleanup: one transaction removed the ticket and the event; 0 rows left; `./scripts/down.sh` exit 0, 0 `catraca` containers; lock released. Left in the volume: login sessions of the three seed accounts (harmless, pre-existing pattern).
- T008: quickstart steps 1 to 4 run on `./scripts/up.sh` under the wave lock (exit 0), with curl and no browser (Node `fetch` run inside the app container, session cookies from `loginFn` through the real `/_serverFn/<id>` endpoints, bodies built with `seroval` `toJSONAsync`, same as T007). Step 1: A created and published `T008 E` (`evt_hN3-6yTtJ_3FqeIm`, capacity 3); the seed participant bought it with `4000000000000001` (C1 `R96QDYHU`, `confirmed`) and `4000000000000004` (C2 `QRVVBPD4`); B created and published `T008 E2` (`evt_e006H_BwN0mLiSUP`) and the participant bought it (C3 `5PQC1FAZ`, `confirmed`). Read after 45 s, C2 was already `declined` (the `pendente` window was not observed; the `pending` case is locked by `tests/checkin.test.ts`). Step 2, `checkInFn` as A on E: C1 `admitted`, C1 again `already_used`, C2 `not_confirmed`, `ZZZZZZZZ` `invalid_ticket`, ` r96qdyhu ` (lower case, spaces) `already_used`. Step 3: C3 as A on E `invalid_ticket`; `GET /organizador/eventos/evt_hN3-6yTtJ_3FqeIm` as A 200 with the `Check-in` heading and `Código do ingresso`, as B 404 with neither. Step 4: `update events set status='cancelled' where name='T008 E'` (1 row), C1 `event_cancelled`, C3 `invalid_ticket`. The five PT-BR texts were checked as the `MESSAGES` map in `CheckInSection.tsx` keyed by these results (not rendered in a browser). Cleanup: one transaction removed the 3 tickets and 2 events `T008*` (0 left); `./scripts/down.sh` exit 0, 0 `catraca` containers; lock released. Nothing failed, no code change.
- T009: `bash ~/.catraca-wave4/lock.sh run ./scripts/gates.sh` found two lint errors left by T005 and T006 (they had not been linted until the gates): `checkin.functions.ts` formatter (the `checkIn(...)` call fits on one line) and `CheckInSection.tsx` `lint/a11y/useSemanticElements` for `<p role="status">`. Fixes: the call put on one line, and the result element is now `<output data-testid="checkin-result">` (implicit role `status`; an explicit `role` is rejected by `noRedundantRoles`), formatted on one line. Final run exit 0: Biome 36 files clean, tsc clean, 8 test files and 112 tests passed (`tests/checkin.test.ts` 12). `src/routeTree.gen.ts` unchanged.
