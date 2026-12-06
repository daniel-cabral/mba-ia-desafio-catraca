# Implementation Plan: F01 Foundation (harness, data, seed, accounts)

**Branch**: `001-foundation` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-foundation/spec.md`

## Summary

F01 delivers the environment every other feature stands on: a TanStack Start app and PostgreSQL
running under Docker Compose, brought up, torn down and gated by three shell scripts; the complete
base schema; an idempotent seed; participant sign-up, login and logout with database-backed
sessions; server-side role guards that close the organizer area; and the agent entry files
(`AGENTS.md`, `CLAUDE.md`, `docs/state.json`). Decisions and their reasons are in
[research.md](research.md).

## Technical Context

**Language/Version**: TypeScript (version pinned by the TanStack scaffold) on Node.js 24 (`node:24-slim`)

**Primary Dependencies**: TanStack Start (`@tanstack/react-start` 1.170.x) with Nitro and Vite, React, Drizzle ORM, `pg`, Zod

**Storage**: PostgreSQL 17; SQL migrations committed in `drizzle/`

**Testing**: Vitest, integration tests against a real throwaway Postgres; Biome for lint and format; `tsc --noEmit`

**Target Platform**: Linux containers under Docker Compose v2; host needs only Docker, Git and bash (Linux, macOS or WSL)

**Project Type**: web application, single full-stack project

**Performance Goals**: none specific to F01; bring-up returns only when the app answers

**Constraints**: no host runtime other than Docker; no secrets in the repository; no bind mounts; default mode needs no external service; LF line endings and bash-compatible scripts

**Scale/Scope**: 4 pages (home, sign-up, login, organizer home), 5 tables, 3 harness scripts, 1 seed

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Result |
|---|---|---|
| I. The brief is the source of truth | Seed has two organizers, one participant and a partner key; organizers cannot sign up; PT-BR interface texts | Pass |
| II. Integration over isolation | F01 consumes nothing; what it provides to F02 to F08 is written down in `contracts/interfaces.md` | Pass |
| III. Invariants live in one place | Role and session checks live only in `src/domain/auth.server.ts`; schema carries the capacity and price checks; no seat counter column | Pass |
| IV. Independent evaluation | `contract.md` is written for an evaluator with empty context; report goes to `evaluations/` | Pass |
| V. Reproducible harness | Three scripts, idempotent migrate and seed, healthcheck-gated bring-up, gates with their own database | Pass |
| VI. Simplicity and scope discipline | No worker container yet (moved to F03, where it has something to do), no auth library, no hashing dependency, one image | Pass |

Post-design re-check: no violations. One PRD adjustment follows from principle VI: the worker
container leaves F01 "Provides" and enters F03.

## Project Structure

### Documentation (this feature)

```text
specs/001-foundation/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contract.md              # evaluator contract (PRD criteria → verifiable items)
├── contracts/
│   └── interfaces.md        # what F01 provides to later features
├── checklists/requirements.md
├── tasks.md                 # /speckit-tasks
└── evaluations/             # immutable evaluation reports
```

### Source Code (repository root)

```text
AGENTS.md  CLAUDE.md  README.md
Dockerfile  compose.yaml  compose.gates.yaml  .dockerignore
package.json  vite.config.ts  tsconfig.json  biome.json  drizzle.config.ts  vitest.config.ts
docs/
├── prd.md
└── state.json
drizzle/                         # generated SQL migrations (committed)
scripts/
├── up.sh  down.sh  gates.sh
├── migrate.ts                   # applies migrations
└── seed.ts                      # idempotent seed
src/
├── router.tsx  routeTree.gen.ts
├── db/
│   ├── schema.ts                # tables and enums of data-model.md
│   └── client.server.ts         # pg pool + Drizzle client
├── domain/
│   ├── ids.ts                   # newId(prefix)
│   ├── passwords.server.ts      # scrypt hash and verify
│   ├── accounts.server.ts       # signUp, findByEmail, validation
│   ├── auth.server.ts           # sessions, getSessionUser, requireOrganizer, requireParticipant
│   └── auth.functions.ts        # server functions and role middleware
├── components/
│   └── AppFrame.tsx             # common frame and navigation per role
└── routes/
    ├── __root.tsx               # loads current user into router context
    ├── index.tsx                # home
    ├── cadastro.tsx             # sign-up
    ├── entrar.tsx               # login
    ├── _organizer.tsx           # guard layout
    ├── _organizer/organizador.index.tsx   # organizer-area home
    └── api/health.ts            # server route
tests/
├── setup.ts                     # migrates the test database, truncates between tests
├── accounts.test.ts
├── auth.test.ts
└── seed.test.ts
```

**Structure Decision**: single project at the repository root. Domain code under `src/domain/` is
the only place with business rules and is what tests exercise; route files and `*.functions.ts`
stay thin. Later features add files beside these (one domain module and one route folder per
feature) rather than editing shared ones, to keep wave 4 merges small.

## Implementation Steps

1. **Scaffold**: generate the TanStack Start app, move it to the root, install, confirm
   `vite build` and `node .output/server/index.mjs` answer on port 3000. Confirm here the items
   research left "to confirm" (route file naming for the organizer layout, validator method name).
2. **Container and harness**: `Dockerfile`, `compose.yaml` (Postgres, `setup`, app with healthcheck),
   `/api/health`, `scripts/up.sh` and `scripts/down.sh`. Verify quickstart steps 1 and 5 with an empty
   schema.
3. **Schema and migrations**: `src/db/schema.ts` per data-model.md, generated migration,
   `scripts/migrate.ts`, wired into `setup`.
4. **Gates**: Vitest setup against a throwaway Postgres, `compose.gates.yaml`, `scripts/gates.sh`
   running Biome, `tsc` and tests.
5. **Accounts and sessions** (tests first): password hashing, sign-up validation, login, session
   create, read and delete, in `src/domain/`.
6. **Seed**: `scripts/seed.ts` with upserts, wired into `setup`; idempotency test.
7. **Pages**: common frame, sign-up, login, logout, home; current user in router context.
8. **Organizer guard**: `_organizer` layout, organizer home, role middleware; tests for the guard
   functions.
9. **Agent and project files**: `AGENTS.md`, `CLAUDE.md`, `docs/state.json`, README (how to run,
   addresses, credentials); the user runs the TanStack Intent install.
10. **Self-check**: run [quickstart.md](quickstart.md) end to end from a fresh clone, then hand over
    to the independent evaluator with [contract.md](contract.md).

## Risks

| Risk | Mitigation |
|---|---|
| Nitro 3 is a release candidate | Keep scaffold pins; step 1 proves build and run before anything else is built on it |
| Agents using outdated TanStack Start APIs | research.md lists the current ones; Intent skills and context7 |
| `up.sh` reporting success before the app answers | `--wait` plus app healthcheck on `/api/health`, which also queries the database |
| Port 3000 taken on the evaluator machine | Compose fails with non-zero exit; README states the prerequisite |
| Build slow on `/mnt/d` under WSL | No bind mounts; `.dockerignore` keeps the build context small |

## Decisions confirmed in the grilling session (2026-12-06)

Product and harness:

1. The gateway worker container is not part of F01; F03 adds it (PRD updated).
2. `./scripts/down.sh` keeps the database volume; bringing up again runs migrate and seed over the
   existing data.
3. Port 3000 is fixed. If it is taken, the bring-up fails with a clear error; there is no fallback
   port and no configuration.
4. The gates use their own throwaway Postgres in a separate Compose project and never touch product
   data.
5. No browser tests in the gates for F01. To be reconsidered in F08, where an automated run of the
   evaluator flow would catch regressions.
6. Login security is limited to database sessions, `httpOnly` cookie and salted hashes. No rate
   limiting and no origin check: the product is local only and the brief asks for neither.
7. One image for app, setup, gates and (later) worker, on Node.js 24.

Process (applies to every feature):

8. Every feature, F01 included, is implemented on its own branch and merged through a PR, only after
   its most recent evaluation report approves every contract item.
9. Implementation is done by a subagent following `tasks.md` (Sonnet). Evaluation is done by a new
   subagent with empty context that receives only the contract and the repository (Opus). The
   coordinating session neither writes product code nor evaluates.
10. The evaluator exercises the interface items with Playwright running in WSL and saves screenshots
    as evidence. Playwright is not a dependency of the repository nor part of the gates.
11. PRs are merged with a merge commit, no squash, so the original commits and their timestamps stay
    in the history.
12. Spec, plan, tasks and contract are committed to `main` before the feature branch is created. The
    branch carries code and the evaluation report. In wave 4 the four sets land on `main` before the
    four branches start.

## Complexity Tracking

No constitution violations to justify.
