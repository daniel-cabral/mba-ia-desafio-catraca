# Research: F08 Integration and delivery

F08 adds no product feature. These decisions cover what is evaluated, how regressions are handled
and what the delivery documents say.

## R1. Evaluated commit and `main`

- **Decision**: the evaluator runs on a clean clone of the pushed `008-integration-delivery` head.
  The branch starts from `main` after spec, plan, tasks and contract are committed there, and `main`
  receives nothing else until the F08 merge. The merge commit therefore has the same tree as the
  evaluated commit plus the report commit (docs only). After the merge, the coordinator records
  `git diff --stat <evaluated commit> main -- . ':!specs/008-integration-delivery/evaluations' ':!docs/state.json'`
  as empty and runs `./scripts/gates.sh` on `main`.
- **Rationale**: AGENTS.md requires approval before merge; tree identity makes the branch run a run
  on `main` without a second 30-minute flow.
- **Alternatives**: merge first and evaluate `main` (breaks the merge-after-approval rule);
  evaluate the branch and run the flow again on `main` (doubles the slowest work for an identical
  tree).

## R2. How the flow is run

- **Decision**: the evaluator follows `ENUNCIADO.md` steps 1 to 17 literally, with the brief's own
  `curl` and `xargs` commands, in the default gateway mode (no shortened delays). UI steps use
  Playwright in WSL with one browser context per account, as in earlier evaluations. Dashboard
  numbers of steps 9, 10, 14 and 15 are also compared with the ticket rows by SQL (XC-16).
- **Rationale**: the brief's grader runs those exact commands; slow cards (more than 30 s) are what
  steps 7, 8, 12 and 14 depend on.
- **Alternatives**: a scripted end-to-end test in the gates (Playwright is not a dependency nor part
  of the gates, plan.md decision 10).

## R3. Regressions

- **Decision**: before the evaluation, the implementer subagent runs the flow once on a clean clone as
  a self-check (not evidence). Each failure is traced to the owning module, reproduced by a failing
  test in `tests/` when the gates can reach it, then fixed in `src/domain/`. Any fix restarts the
  self-check from step 1.
- **Rationale**: constitution II and III; finding a regression in the evaluator run costs a full new
  evaluation.
- **Alternatives**: rely on the per-feature reports (the brief says they do not count if the flow
  fails).

## R4. Load stability (AC-F08-6)

- **Decision**: with the stack up on the branch head (identical to `main`, R1), run
  `./scripts/load.sh` three times in a row; each must exit 0. The slowest confirmation of each run is
  recorded. A failure is investigated (worker poll, gateway delay draw, purchase transaction) and
  fixed in the product; the count restarts. Windows in `scripts/load.ts` are never relaxed.
- **Rationale**: the last measured slowest confirmation was 4545 ms against 5000 ms.
- **Alternatives**: raise `CONFIRM_LIMIT_MS` (contradicts the brief's 5 s).

## R5. README

- **Decision**: keep the current sections; move the wave 4 PR links (#4 to #7, full GitHub URLs) into
  `Mapa dos artefatos`, add the eight feature folders, and fill `Decisões` with four short topics,
  each pointing to its source:
  - Stack and why: `docs/prd.md` section 2.
  - R07 under concurrency: one purchase operation that locks the event row in the purchase
    transaction (F03 research R1), proven by the 30-purchase test and `scripts/load.sh`.
  - Asynchronous gateway: outcome and due time decided at purchase, applied by a separate worker
    container polling due tickets; terminal statuses are never overwritten (F03 research R3 to R5).
  - Evaluation isolation: implementation by one subagent, evaluation by a new subagent with empty
    context that receives only the contract and the repository, one immutable report per run
    (`docs/prd.md` process decisions).
- **Rationale**: AC-F08-2 and the brief's Entregável list exactly these.

## R6. Defective contract commands

- **Decision**: in `specs/004-partner-api/contract.md` P11 and `specs/007-dashboard/contract.md` D09,
  qualify the joined columns (`t.status`, `t.checked_in_at`, `t.price_cents`). Reports stay untouched.
- **Rationale**: `tickets` and `events` both have `status` and `price_cents`; the query fails as
  written. Contracts are not reports, so they can be corrected.

## R7. State file and the F08 report (AC-F08-3, AC-F08-5)

- **Decision**: one commit on the branch adds the F08 report (and its evidence folder) and sets F08
  to `completed` with that report path in `docs/state.json`. Nothing else is in that commit. The
  evaluator checks F01 to F07; the F08 entry is checked by the coordinator after the merge
  (`git show --stat` of the report commit lists both files).
- **Rationale**: a report cannot certify the commit that adds it.

## Baseline facts (2026-12-07, `main` `0ef3294`)

- Gates pass: 11 files, 150 tests.
- Every report under `specs/*/evaluations/` appears in exactly one commit.
- Wave 4 PR commit times (first, last): #4 15:51:37 to 16:23:44, #5 15:51:06 to 16:29:21,
  #6 16:05:00 to 16:33:45, #7 15:53:10 to 16:38:15 (UTC). Every first is earlier than every other
  last.
