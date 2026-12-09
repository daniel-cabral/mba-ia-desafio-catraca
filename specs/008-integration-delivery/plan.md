# Implementation Plan: F08 Integration and delivery

**Branch**: `008-integration-delivery` | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/008-integration-delivery/spec.md`

## Summary

F08 proves the product on `main` as a whole: the evaluator flow (steps 1 to 17) from a clean clone,
three consecutive load runs, and the delivery documents (README, state file, reports, wave 4 PRs).
Product code changes only to fix regressions the flow finds. Decisions are in
[research.md](research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 24 (as F01)

**Primary Dependencies**: unchanged. No new dependency

**Storage**: PostgreSQL 17; no schema change ([data-model.md](data-model.md))

**Testing**: existing gates; a new test only for a regression the flow finds (research R3)

**Target Platform**: Linux containers under Docker Compose; flow run in WSL

**Project Type**: web application, single full-stack project

**Performance Goals**: confirmations inside the brief's windows in 3 of 3 load runs (research R4)

**Constraints**: default gateway mode for the flow; no relaxed window; reports immutable; `main`
untouched between the branch start and the F08 merge (research R1)

**Scale/Scope**: README, `docs/state.json`, two contract command fixes, regression fixes if any

## Constitution Check

| Principle | Check | Result |
|---|---|---|
| I. Brief is the source of truth | Flow run literally with the brief's commands; README sections from Entregável | Pass |
| II. Integration over isolation | Full flow on a clean clone of the tree that becomes `main` (research R1) | Pass |
| III. Invariants live in one place | Regression fixes go to the owning domain module with a test | Pass |
| IV. Independent evaluation | New subagent with empty context, `contract.md` only; F08 report immutable | Pass |
| V. Reproducible harness | Clean clone, three commands; load re-run three times | Pass |
| VI. Simplicity | No new feature, no new dependency, no scripted e2e suite | Pass |

Post-design re-check: no violations.

## Project Structure

```text
specs/008-integration-delivery/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md  contract.md  tasks.md
├── checklists/requirements.md
└── evaluations/

README.md                               # CHANGED: Mapa with PR links, Decisões
docs/state.json                         # CHANGED: F08 completed, in the report commit
specs/004-partner-api/contract.md       # CHANGED: P11 qualified columns
specs/007-dashboard/contract.md         # CHANGED: D09 qualified columns
src/, tests/                            # only if the flow finds a regression
```

**Structure Decision**: no `contracts/` folder: F08 exposes no new interface; `contract.md` is the
evaluator contract.

## Implementation Steps

1. **Contract fixes**: qualify columns in F04 P11 and F07 D09 (research R6).
2. **Load**: three consecutive `./scripts/load.sh` runs; investigate and fix any failure (research R4).
3. **Flow self-check**: steps 1 to 17 on a clean clone in WSL; fix regressions test-first and restart
   (research R3).
4. **README**: Mapa with feature folders and PR links, Decisões with four topics (research R5).
5. **Hand-over**: push the branch; independent evaluator with `contract.md`; report and state in one
   commit; PR, merge commit, post-merge tree check and gates on `main` (research R1, R7).

## Risks

| Risk | Mitigation |
|---|---|
| Slowest confirmation near 5 s | Measured in three runs before evaluation; product fix, never a wider window |
| Timing steps (7, 8, 12 to 14) missed by a slow evaluator | Contract states the deadlines; evaluator scripts the API calls with timestamps |
| Leftover containers or volume skew step 1 or 17 | Contract prerequisite: no `catraca` container or volume before the clone |
| `main` moves during F08 | Nothing else merges until F08 does (research R1) |

## Grilling decisions (2026-12-07)

1. Evaluated target: branch head, with `main` frozen and the post-merge tree check plus gates on
   `main` (research R1).
2. The implementer runs the full flow 1 to 17 as a self-check before the evaluator (research R3).
3. README and the contract command fixes are done by the implementer subagent, not the coordinator.
4. The F08 entry of `docs/state.json` is checked by the coordinator after the merge
   (`git show --stat` of the report commit), recorded in the PR (research R7).
5. No baseline load run before tasks: step 2 measures it and fixes any failure.
6. Implementer subagent on Sonnet; evaluator subagent on Opus (same model as earlier reports).

## Complexity Tracking

No violations to justify.
