---
description: "Task list for F08 Integration and delivery"
---

# Tasks: F08 Integration and delivery

**Input**: Design documents from `/specs/008-integration-delivery/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [quickstart.md](quickstart.md), [contract.md](contract.md)

**Tests**: no new test file is planned. A test is written only to reproduce a regression the flow
finds (research R3), before its fix, in the existing test file of the owning module.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: user story of spec.md (US1, US2, US3)

## Rules for the implementer

- Work on branch `008-integration-delivery` created by the coordinator from `main`. Commit after each
  phase, staging explicit paths, with messages in PT-BR. Do not push; do not merge.
- Under `specs/` edit only: this file (ticks and notes), `specs/004-partner-api/contract.md` and
  `specs/007-dashboard/contract.md` (T001, T002). Never edit any file under `*/evaluations/`.
  Do not edit `docs/state.json` (the coordinator does it with the F08 report, research R7).
- Product code (`src/`, `scripts/`, `tests/`) changes only for a regression found in T004 or T005.
  Never relax a window in `scripts/load.ts` or a timing in the brief.
- Self-check clones are made inside WSL from the local repository
  (`git clone "/mnt/d/Repos/daniel-cabral/MBA - Desafios/mba-ia-desafio-catraca" <empty dir>` then
  `git checkout 008-integration-delivery`), after `docker ps -a` and `docker volume ls` filtered by
  `label=com.docker.compose.project=catraca` are empty. Self-check output is not evidence and is not
  committed; note results here.
- Heavy processes one at a time: never run the gates, the load script and the stack of another clone
  at the same time (port 3000 and the `catraca` project name are shared).
- F01 to F07 conventions apply (see "Notes from implementation" in
  [F03 tasks.md](../003-storefront-purchase-gateway/tasks.md)) for any code fix, including scoped
  test runs. Use current TanStack Start APIs; when unsure read `node_modules/@tanstack/*/skills/`.

## Phase 1: Setup

- [x] T001 [P] In `specs/004-partner-api/contract.md` item P11, qualify the joined columns of the SQL
  (`t.status`, and any other column present in both `tickets` and `events`) per research R6; change
  nothing else in the file
- [x] T002 [P] In `specs/007-dashboard/contract.md` item D09, qualify the joined columns
  (`t.status`, `t.checked_in_at`, `t.price_cents`) per research R6; change nothing else. With the
  stack up, run the corrected query against any event name and confirm it runs without an ambiguity
  error

**Checkpoint**: commit `docs: corrige colunas ambíguas nos contratos da F04 e F07`.

---

## Phase 2: User Story 2 - The concurrency check is stable (Priority: P1)

**Goal**: three consecutive load runs pass (AC-F08-6, contract L01).

**Independent Test**: `./scripts/load.sh; echo $?` three times in a row on the branch head.

- [x] T003 [US2] With the stack up from the repository root (`./scripts/up.sh`), run
  `./scripts/load.sh` three times in a row; note each exit code and every `slowest` value here. If a
  run fails or a confirmation exceeds 5000 ms, stop, trace the cause in the real data path (worker
  poll in `scripts/worker.ts`, gateway draw in `src/domain/`, purchase transaction), write a failing
  test in the owning test file, fix the product, rerun the gates scoped, and restart the three-run
  count (research R4). `./scripts/down.sh` at the end

**Checkpoint**: commit only if product code changed: `fix: <cause>` in PT-BR.

---

## Phase 3: User Story 1 - The evaluator flow passes from a clean clone (Priority: P1)

**Goal**: `ENUNCIADO.md` steps 1 to 17 pass on a clean clone of the branch head (AC-F08-1, XC-13 to
XC-16; contract I01 to I17).

**Independent Test**: [quickstart.md](quickstart.md) items 1 and 3 on a fresh clone.

- [x] T004 [US1] Self-check: on a clean WSL clone of the committed branch head, run steps 1 to 17 as
  written in `ENUNCIADO.md`, in default gateway mode, with the extra checks of contract I09, I10 and
  I14 (dashboard against `$PSQL` rows, `checkedIn: true` for C1). Use Playwright in WSL for UI steps
  (not a project dependency). Record pass or fail per step here, with timestamps for steps 6 to 8 and
  12 to 14
- [x] T005 [US1] For each failing step of T004: trace the cause to its owning module, write a failing
  test in the matching `tests/*.test.ts`, fix in `src/domain/` (or the route or component that owns
  the behavior), run that test file scoped, commit `fix: <cause>`, then restart T004 from step 1 on a
  new clean clone (research R3). Skip if T004 passed entirely

**Checkpoint**: steps 1 to 17 all pass in one uninterrupted self-check run on the latest commit.

---

## Phase 4: User Story 3 - The repository tells the whole story (Priority: P1)

**Goal**: README and artifacts meet AC-F08-2, AC-F08-4, AC-F08-5 (contract A01, A03, A04).

**Independent Test**: read `README.md`; run the A03 and A04 commands of [contract.md](contract.md).

- [x] T006 [US3] Update `README.md` per research R5: in `Mapa dos artefatos` list `docs/prd.md`,
  each of the eight `specs/<NNN>-<name>/` folders (spec, plan, tasks, contract, evaluations),
  `docs/state.json`, `AGENTS.md`, and the wave 4 PRs as full links
  (`https://github.com/daniel-cabral/mba-ia-desafio-catraca/pull/4` to `/pull/7`, each with its
  feature id), removing the empty `PRs da onda 4` heading; fill `Decisões` with four short topics:
  stack and why, R07 under concurrency, asynchronous gateway answer, evaluation isolation, each
  pointing to its source file. Section headings stay in PT-BR as the brief names them; prose in
  English (constitution: docs in English). Keep Como rodar, Endereços and Credenciais unchanged
- [x] T007 [US3] Run contract A03 (`gh pr view <n> --json state,mergedAt,commits` for 4 to 7) and A04
  (`git log --format="%h %ad" --date=iso -- <report>` for every `specs/*/evaluations/*.md`); note
  results here. If any check fails, stop and report to the coordinator (reports are immutable; do not
  touch them)

**Checkpoint**: commit `docs: completa README com mapa, PRs da onda 4 e decisões`.

---

## Phase 5: Polish & hand-over

- [x] T008 Run `./scripts/gates.sh` once on the final branch head; exit 0 required
- [x] T009 Write a hand-over note at the end of this file: commits made, load `slowest` values,
  self-check result, any regression fixed. Commit `docs: registra execução da F08 nas tasks`.
  The coordinator then pushes, starts the independent evaluator with [contract.md](contract.md),
  commits report plus `docs/state.json` together, opens the PR and runs the post-merge tree check
  (research R1, R7)

---

## Dependencies & Execution Order

- T001 and T002 in parallel; Phase 1 commit before T003.
- T003 before T004: a timing fix changes the commit the self-check clones.
- T005 loops back to T004 until a clean pass.
- T006 and T007 may run any time after Phase 1; they touch no product file.
- T008 and T009 last.

## Parallel Example

```text
T001  specs/004-partner-api/contract.md
T002  specs/007-dashboard/contract.md
```

T006 (README) can be written while the stack is idle between T003 and T004, but never while the
gates, load or another stack are running.

## Implementation Strategy

US1 is the delivery gate: nothing is handed over until T004 passes in one uninterrupted run. US2
comes first in execution order only because a timing fix would invalidate an earlier self-check.
US3 is documentation and is completed last before the gates.

## Hand-over note (implementer, 2026-12-09)

Commits on `008-integration-delivery` (no product code changed; no regression found):

- `ccb2405` docs: corrige colunas ambíguas nos contratos da F04 e F07 (T001, T002)
- `f19a3d3` docs: completa README com mapa, PRs da onda 4 e decisões (T006)
- this note: docs: registra execução da F08 nas tasks (T009)

**T002**: the corrected D09 query ran against `Painel Show` on the running stack with exit 0 (no
ambiguity error; zero rows, since that event does not exist in a fresh seed).

**T003** (load, stack up from the repository root in WSL, three consecutive runs, all exit 0, 15 PASS
lines each, no non-PASS line). Slowest confirmation per run (max of the 10 spread events): run 1
4616 ms, run 2 4548 ms, run 3 4591 ms (all below 5000 ms). One earlier warm-up series of three runs
also showed only PASS lines; its exit codes were not captured, so it is not counted.

**T004** (clean WSL clone of `f19a3d3`, default gateway mode, one uninterrupted run, UI steps with
Playwright 1.65.2 in Docker, kept outside the clone). Pass per step:

| Step | Result | Notes |
|---|---|---|
| 1 | pass | `up.sh` exit 0, web 200 |
| 2 | pass | E1 draft absent from storefront and API listing (`[]`) |
| 3 | pass | yesterday's date rejected ("A data de início precisa estar no futuro"), no event created |
| 4 | pass | listing: `availableSeats` 2, `priceCents` 10000 |
| 5 | pass | pending at once, confirmed on reload within 5 s; C1 `1FWTVY0H` |
| 6 | pass | T0 10:34:23 `202` pending; listing `availableSeats` 0 |
| 7 | pass | at +0 s: `409 sold_out`; storefront "Ingressos esgotados" for the step 5 participant |
| 8 | pass | at +46 s: T2 `declined`, `availableSeats` 1; T3 `confirmed` 3 s after purchase |
| 9 | pass | capacity 1 rejected (occupied 2); 150,00 and 3 accepted; dashboard 3, 0, 0, 0, R$ 350,00, 0 equals SQL rows |
| 10 | pass | liberada, já utilizado, não confirmado, inválido; Check-ins 1 with Confirmados 3; ticket route `checkedIn: true` |
| 11 | pass | B: empty list, E1 URL shows "Evento não encontrado" (404); seed participant redirected to storefront, visitor to login; C3 at E1 gives "Ingresso inválido para este evento" |
| 12 | pass | T5 and T6 at 10:37:37; T6 confirmed at +3 s; E3 cancelled at +6 s |
| 13 | pass | E3 absent from storefront and listing; `404 event_not_available`; +2 s after cancel T6 `refunded`, T5 `cancelled`; no edit form |
| 14 | pass | at +46 s T5 `cancelled`; C6 "Evento cancelado"; dashboard 0, 0, 0, 0, R$ 0,00, 1 equals SQL rows |
| 15 | pass | E4 and E5 (and a second pair of events): `5 202` and `25 409`; dashboard Confirmados 5 and Vagas 0 about 6 s after the burst |
| 16 | pass | `401 unauthorized` on three routes with no key and a wrong key; card `123` `422 invalid_request`; `404 ticket_not_found` |
| 17 | pass | gates exit 0 (11 files, 150 tests); after `down.sh` port 3000 refused, no `catraca` container; `up.sh` exit 0, seed accounts log in |

Self-check script slips (not product defects): a first step 11 script run created E2 but failed to
read its id (draft is not in the listing) and issued one check-in with an empty code on E1
(dashboard unchanged); step 11 was resumed from publishing E2. A first step 15 run used a dashboard
read before confirmation (Pendentes 5, still inside the 10 s window), so it was repeated with new
events and a later read. Neither affected the final results above.

**T005**: skipped, T004 passed entirely.

**T007**: A03 all four PRs `MERGED` (#4 F07, #5 F06, #6 F05, #7 F04); latest first-commit time
16:05:00 is earlier than the earliest last-commit time 16:23:44. A04: each of the nine reports
appears in exactly one commit and its header has date, evaluated commit, tool and model.

**T008**: `./scripts/gates.sh` on `f19a3d3` exit 0 (11 files, 150 tests).

Open points for the coordinator: leftover Docker volume `catraca_catraca-data` is removed and no
`catraca` container remains. `docs/state.json` and evaluations were not touched.

**Fix after evaluation (flow step 11)**: a logged-in participant opening an organizer-area URL was sent
to `/`, where the storefront lists the event name. `src/routes/_organizer.tsx` now redirects a
non-organizer user to `/meus-ingressos`; visitor (`/entrar`) and organizer B behaviour unchanged. No
test added: the guard is a route `beforeLoad` and no existing test reaches it. `./scripts/gates.sh`
exit 0 (11 files, 150 tests). Manual check with `up.sh`: seed participant session (row inserted in
`sessions`), `GET /organizador/eventos/<id>` and `/organizador` both end at `/meus-ingressos` (200),
no event name from the database in the HTML; `down.sh` ran, no `catraca` container left.
