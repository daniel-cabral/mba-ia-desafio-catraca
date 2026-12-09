# Feature Specification: F08 Integration and delivery

**Feature Branch**: `008-integration-delivery`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "F08 Integration and delivery" (feature F08 of
[`docs/prd.md`](../../docs/prd.md); rules R06, R07, R08, R10, R11, R12)

**PRD criteria owned by this feature**: AC-F08-1 to AC-F08-6, XC-13 to XC-16.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The evaluator flow passes on `main` from a clean clone (Priority: P1)

The evaluator clones the repository into an empty folder, brings the product up with the README
command and runs steps 1 to 17 of the evaluator flow in `ENUNCIADO.md`. Every step gives the
result the brief states, now that F04 to F07 meet on the same branch. Any regression found is
fixed on the F08 branch and the flow is run again on a new clean clone.

**Why this priority**: the brief says the delivery is incomplete if any of steps 1 to 17 fails,
whatever the feature reports say.

**Independent Test**: on a fresh clone of `main`, run steps 1 to 17 and record evidence (command
output, HTTP response or screenshot) per step.

**Acceptance Scenarios**:

1. **Given** a clean clone of `main` and only Docker, Git, bash and Node.js LTS, **When** the README
   bring-up command runs, **Then** the product answers at `$WEB` with the seed loaded and no other
   step (flow step 1).
2. **Given** the product up, **When** steps 2 to 16 run in order, **Then** each gives the exact
   result of the brief, including API purchases counting in capacity, dashboard, check-in and
   cancellation like storefront purchases (XC-13), the check-in messages and Check-ins count
   (XC-14), the cancellation effects on API, tickets and dashboard (XC-15) and every dashboard
   number of steps 9, 10, 14 and 15 (XC-16) (R06, R10, R11, R12).
3. **Given** steps 2 to 16 done, **When** step 17 runs, **Then** gates pass, the tear-down leaves
   no product port answering and no project container running, and a second bring-up works with
   the seed credentials still logging in.
4. **Given** a step fails, **When** the cause is fixed on the F08 branch, **Then** the whole flow
   is run again from a new clean clone, not only the failed step.

---

### User Story 2 - The concurrency check is stable (Priority: P1)

The load check (30 simultaneous API purchases on a fresh event of capacity 5, in two rounds, plus
the slow-card scenario) passes three times in a row on `main` after the wave 4 merges (R07, R08).

**Why this priority**: a concurrency test that passes once proves nothing; the last measured
confirmation took 4.5 s against a 5 s limit.

**Independent Test**: run `./scripts/load.sh` three consecutive times on `main` with the product up.

**Acceptance Scenarios**:

1. **Given** the product up on `main`, **When** the load check runs three times in a row, **Then**
   each run exits 0, with exactly 5 accepted and 25 refused purchases per event and every
   confirmation inside its window (R07, R08).
2. **Given** a run fails or a confirmation exceeds its window, **When** the cause is found, **Then**
   it is fixed and the three-in-a-row count restarts.

---

### User Story 3 - The repository tells the whole story (Priority: P1)

The reviewer follows the README map to the PRD, each feature folder, the reports, the state file,
`AGENTS.md` and the wave 4 PRs, and checks the Specification, Evaluation and state, and Parallelism
and delivery criteria of the brief (flow step 18).

**Why this priority**: those criteria are mandatory and are checked only from the repository.

**Independent Test**: read the README and `docs/state.json`, open every linked path and PR, and run
`git log -- <report>` on every evaluation report.

**Acceptance Scenarios**:

1. **Given** the README, **When** read, **Then** it has Como rodar, Endereços, Credenciais, Mapa dos
   artefatos (with links to PRs #4 to #7) and Decisões; Decisões explains the stack and why, how R07
   holds under concurrency, how the asynchronous gateway answer works and how evaluation was
   isolated from implementation (AC-F08-2).
2. **Given** `docs/state.json`, **When** read, **Then** F01 to F07 are completed, each with the path
   of its most recent report, every path exists and each of those reports approves every contract
   item; F08 becomes completed in the same commit that adds the F08 report (AC-F08-3).
3. **Given** the four wave 4 PRs, **When** their commit lists are compared on GitHub, **Then** all
   are merged and the first commit of each is earlier than the last commit of the others
   (AC-F08-4).
4. **Given** every evaluation report in the repository, **When** `git log -- <report>` runs, **Then**
   each appears in exactly one commit and records date, evaluated commit, tool, model and a verdict
   with evidence per contract item (AC-F08-5).

---

### Edge Cases

- A fix needed by a regression changes the behavior of an earlier feature: the fix lands on the F08
  branch and the F08 evaluation covers it through the flow; earlier reports are never edited.
- A contract command of an earlier feature is defective (for example an ambiguous column name in a
  SQL check): the contract is corrected, since contracts are not reports; the old reports stay as
  they are.
- Flow steps 7, 8, 12 and 14 depend on the slow cards (more than 30 s); the evaluator runs them in
  the default gateway mode, never with a shortened delay.
- The state file must still match reality after the F08 merge: the F08 entry points to a report that
  exists on `main`.
- The flow runs on Linux in WSL; the clean clone is made there, not on the Windows checkout.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Evaluator flow steps 1 to 17 MUST pass on `main` from a clean clone, with evidence
  recorded per step in the F08 evaluation report (AC-F08-1, XC-13 to XC-16).
- **FR-002**: Every regression found by the flow MUST be fixed in the layer that owns the rule
  (constitution III), with an automated test that reproduces it when the gates can reach it.
- **FR-003**: The load check MUST pass three consecutive runs on `main` after the wave 4 merges
  (AC-F08-6, R07, R08).
- **FR-004**: The README MUST contain the five sections of the brief's Entregável, the wave 4 PR
  links and the four Decisões topics (AC-F08-2, AC-F08-4).
- **FR-005**: `docs/state.json` MUST list F01 to F08 as completed with existing report paths that
  approve every contract item; the F08 entry changes in the commit that adds the F08 report
  (AC-F08-3).
- **FR-006**: Every evaluation report MUST appear in exactly one commit and hold date, evaluated
  commit, tool, model and per-item verdict with evidence (AC-F08-5).
- **FR-007**: Defective verification commands in earlier contracts (F04 P11 and F07 D09 use an
  ambiguous `status` column in a join) MUST be corrected before the F08 evaluation runs.

### Key Entities

- **Evaluation report**: dated, immutable after its commit; records evaluated commit, tool, model,
  per-item verdict and evidence.
- **State file** (`docs/state.json`): per feature, status and path of the most recent report.
- **Wave 4 pull requests**: #4 to #7, merged with merge commits.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 17 of 17 evaluator flow steps pass on a clean clone of `main`, each with evidence.
- **SC-002**: 3 of 3 consecutive load check runs pass on `main`.
- **SC-003**: 8 of 8 features are completed in the state file, and 100% of the listed report paths
  exist and approve every item.
- **SC-004**: 100% of evaluation reports appear in exactly one commit.
- **SC-005**: The README has 5 of 5 required sections and 4 of 4 wave 4 PR links.

## Technical Decisions

Summary; reasons and alternatives are in [research.md](research.md), structure, steps and the
grilling decisions in [plan.md](plan.md).

- **Evaluated commit**: the head of the `008-integration-delivery` branch, with `main` frozen until
  the merge; after the merge, an empty tree diff against the evaluated commit and the gates on
  `main` (research R1).
- **Flow**: the evaluator follows `ENUNCIADO.md` steps 1 to 17 literally, in the default gateway
  mode, with Playwright in WSL for the UI steps and SQL checks of the dashboard numbers (R2).
- **Regressions**: the implementer self-checks the full flow first; each failure gets a failing test
  when the gates can reach it, then a fix in `src/domain/`, and the self-check restarts (R3).
- **Load stability**: three consecutive `./scripts/load.sh` runs must exit 0; windows in
  `scripts/load.ts` are never relaxed (R4).
- **README**: keep the sections, add the feature folders and the wave 4 PR links to the artifact
  map, and fill `Decisões` with four short topics (R5).
- **Contract fixes**: qualify the joined columns in F04 P11 and F07 D09; reports stay untouched (R6).
- **State file**: one commit adds the F08 report and marks F08 completed; the coordinator checks it
  after the merge (R7).
- **Process** ([plan.md](plan.md), grilling decisions): README and contract fixes by the implementer
  subagent; implementer on Sonnet, evaluator on Opus.

## Assumptions

- Product behavior comes from `ENUNCIADO.md`; feature boundaries from `docs/prd.md`.
- F08 adds no product feature; product code changes only to fix regressions the flow finds.
- Flow step 18 (artifact review) is covered by User Story 3 rather than as a separate flow run.
- Gates passed on `main` at `0ef3294` (150 tests) before this spec, with the wave 4 worktrees
  removed.
- The evaluator is a new subagent with empty context, using Playwright in WSL for the UI steps and
  saving screenshots as evidence (plan.md decisions 8 to 12).
- If the 4.5 s confirmation proves unstable, the fix is in the product (worker or gateway timing),
  never in a relaxed window.
- No UI change is planned, so no UI preview step.
