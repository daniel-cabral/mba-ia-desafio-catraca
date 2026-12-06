---
description: "Task list for F01 Foundation"
---

# Tasks: F01 Foundation (harness, data, seed, accounts)

**Input**: Design documents from `/specs/001-foundation/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/interfaces.md](contracts/interfaces.md), [quickstart.md](quickstart.md), [contract.md](contract.md)

**Tests**: included. The constitution requires gates with automated tests, and the plan asks for
tests first on the domain code. Every test task carries a declaration line (`Test: new, because` /
`Test: none, because`); there are no existing tests to extend yet.

**Organization**: tasks are grouped by user story of the spec.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: user story of spec.md (US1 to US4)

## Rules for the implementer

- Work on branch `001-foundation`, created from `main`. Commit after each phase, staging explicit
  paths, with messages in PT-BR. Do not edit anything under `specs/` except ticking tasks here.
- Public signatures are fixed in [contracts/interfaces.md](contracts/interfaces.md), section "Domain
  signatures"; tests and code follow them exactly.
- All commands run inside WSL, from the repository root. The path contains a space: quote it.
- Use the current TanStack Start APIs listed in [research.md](research.md). When unsure, read the
  skills shipped in `node_modules/@tanstack/*/skills/` or query context7; do not rely on memory.
- Interface text in PT-BR, code and comments in English.
- Heavy processes (image build, bring-up, gates) run one at a time.
- Running the product for a check is allowed only through `./scripts/up.sh` (detached Compose) or a
  detached, named `docker run -d`; never a foreground server or dev server. Every task that starts
  the stack or a container tears it down before finishing (`./scripts/down.sh` or `docker rm -f`).

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: a TanStack Start app that builds and answers, inside a container.

- [x] T001 Scaffold the app with the command of research.md R1 into a temporary folder and move its files to the repository root (keep existing `.gitattributes`, `.claude/`, `.specify/`, `docs/`, `specs/`, `ENUNCIADO.md`); set `"name": "catraca"` in `package.json` and add the script `"start": "node .output/server/index.mjs"`. Do not bring the scaffold's `README.md`; merge its `.gitignore` entries into the repository's instead of replacing files that already exist
- [x] T002 Add dependencies to `package.json`: `drizzle-orm`, `pg`, `zod` (runtime) and `drizzle-kit`, `@types/pg`, `tsx`, `vitest` (dev); generate `package-lock.json` with Node 24 (for example `docker run --rm -v "$PWD":/app -w /app node:24-slim npm install`) so the lockfile matches the image
- [x] T003 [P] Create `.dockerignore` (node_modules, .output, .git, specs, docs, .claude, .specify) and extend `.gitignore` (node_modules, .output, .env)
- [x] T004 Create `Dockerfile` per research.md R3: `node:24-slim`, `npm ci`, copy source, `vite build`, default command `node .output/server/index.mjs`, `ENV PORT=3000 HOST=0.0.0.0`
- [x] T005 Create the server route `src/routes/api/health.ts` returning `200 {"status":"ok"}` (database check is added in T011)
- [x] T006 Build the image and run it once, detached and by name (`docker build -t catraca-app . && docker run -d --name catraca-t006 -p 3000:3000 catraca-app`), confirm with curl that `/` and `/api/health` answer 200, remove the container (`docker rm -f catraca-t006`), and record in this file, under "Notes from implementation", any difference from research.md (validator method name, generated files) and, always, the exact route file naming convention to use for a pathless layout route and its child at `/organizador`

**Checkpoint**: the built app answers from a container. If T006 fails twice, stop and report.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: database, schema, migrations and the test and gates infrastructure every story uses.

- [x] T007 Create `src/db/schema.ts` with the enums and tables of data-model.md, citing it as the source of every constraint: `users.email` (unique, lowercased), `users.role`, `sessions.token_hash`, `sessions.user_id` (cascade), `sessions.expires_at`, `partner_keys.key` (unique), `events.organizer_id`, `events.capacity` (check), `events.price_cents` (check), `events.status` (default `draft`), `tickets.event_id`, `tickets.code` (unique), `tickets.channel`, `tickets.participant_id` (channel check), `tickets.price_cents` (check), `tickets.status` (default `pending`), `tickets.checked_in_at`, plus the indexes listed there
- [x] T008 Create `drizzle.config.ts`, generate the first SQL migration into `drizzle/` with `drizzle-kit generate` and commit it; verify the generated SQL contains the check constraints and unique indexes of T007
- [x] T009 [P] Create `src/db/client.server.ts` exporting `db` (Drizzle on a shared `pg` pool, `DATABASE_URL` read lazily inside a getter, never at module scope)
- [x] T010 [P] Create `src/domain/ids.ts` exporting `newId(prefix)` (prefix + `_` + random URL-safe suffix)
- [x] T011 Create `scripts/migrate.ts` exporting `migrate(database)` per contracts/interfaces.md (Drizzle migrator over `drizzle/`), with a CLI entry that runs only on direct execution and exits non-zero on failure, and make `src/routes/api/health.ts` run `select 1` through `db` before answering
- [x] T012 Create `vitest.config.ts` and `tests/setup.ts`: call `migrate(db)` from `scripts/migrate.ts` once per run and truncate all tables before each test. Test: none, because this is harness and the real tests exercise it
- [x] T013 Create `compose.gates.yaml` (project name `catraca-gates`: throwaway Postgres without volume, and a `gates` service from the app image running `npx biome check . && npx tsc --noEmit && npx vitest run`) and `scripts/gates.sh` (`set -euo pipefail`; build; `docker compose -f compose.gates.yaml run --rm gates`; always `down -v` in a trap; exit with the gates status)
- [x] T014 Run `./scripts/gates.sh` with zero tests configured to pass (`passWithNoTests`) and confirm lint and typecheck run and exit 0; fix scaffold lint findings and make Biome ignore the generated `src/routeTree.gen.ts` in `biome.json`

**Checkpoint**: schema migrates on a throwaway database and the gates command works.

---

## Phase 3: User Story 1 - Bring the product up and down with one command (Priority: P1) 🎯 MVP

**Goal**: `./scripts/up.sh` and `./scripts/down.sh` per research.md R9.

**Independent Test**: quickstart.md steps 1 and 5 (without the account checks).

- [x] T015 [US1] Create `compose.yaml` with `name: catraca`: `db` (`postgres:17-alpine`, named volume, healthcheck `pg_isready`, no host port, user, password and database `catraca`), `setup` (app image, runs `npx tsx scripts/migrate.ts`, depends on `db` healthy, `restart: "no"`), `app` (app image, `DATABASE_URL`, port `3000:3000`, depends on `setup` completed successfully, healthcheck requesting `http://localhost:3000/api/health` with `node -e`)
- [x] T016 [US1] Create `scripts/up.sh` (`set -euo pipefail`; `cd` to the repository root; `docker compose up -d --build --wait`; print the product address) and `scripts/down.sh` (`docker compose down --remove-orphans`, volume kept); mark both executable in git (`git update-index --chmod=+x`), same for `scripts/gates.sh`
- [x] T017 [US1] Verify by hand: `up.sh` twice in a row, `down.sh` twice in a row, `up.sh` with port 3000 taken (must exit non-zero), zero containers and no answer on port 3000 after `down.sh`. Test: none, because these are cross-process effects of shell scripts verified by contract items C01, C02, C15, C16 and C19

**Checkpoint**: the product comes up and down with one command each.

---

## Phase 4: User Story 2 - Participant account and login for every role (Priority: P2)

**Goal**: sign-up, login, logout, sessions and the seed.

**Independent Test**: quickstart.md step 2.

### Tests for User Story 2 (write first, see them fail)

- [x] T018 [P] [US2] `tests/accounts.test.ts`. Test: new, because distinct contract (sign-up). One test for a valid sign-up (row is participant, e-mail stored lowercased, `password_hash` differs from the password and verifies); one `it.each` for rejected input (malformed e-mail, empty name, 7-character password); one test for a duplicate e-mail differing only by case. Expected values are literals
- [x] T019 [P] [US2] `tests/auth.test.ts`. Test: new, because distinct contract (login and session lifecycle). One workflow test: `login` succeeds, `createSession` returns a token, `getUserBySessionToken` resolves it to the user, `deleteSession` makes it resolve to `null`; one test that an expired session resolves to `null` (expire it by updating `sessions.expires_at` directly in the database); one `it.each` that a wrong password and an unknown e-mail give the same failure result
- [x] T020 [P] [US2] `tests/seed.test.ts`. Test: new, because distinct setup (seed run twice). Run the seed function twice, then assert exactly 2 organizers, 1 participant and 1 partner key, and that organizer A logs in with the seeded password

### Implementation for User Story 2

- [x] T021 [P] [US2] `src/domain/passwords.server.ts`: `hashPassword` and `verifyPassword` per research.md R6. Test: none, because locked by `tests/accounts.test.ts::valid sign-up` and `tests/auth.test.ts::login workflow`
- [x] T022 [US2] `src/domain/accounts.server.ts`: `signUp({ name, email, password })` with Zod validation (FR-007), e-mail normalization per data-model.md `users.email`, always role `participant` (FR-006), typed result for `email_taken` and `invalid_input`; `findUserByEmail`
- [x] T023 [US2] `src/domain/auth.server.ts`: `login(email, password)` (runs one hash even when the e-mail is unknown), `createSession`, `getUserBySessionToken`, `deleteSession` per data-model.md `sessions.token_hash` and `sessions.expires_at`; cookie helpers `getSessionUser()`, `startSession(userId)`, `endSession()` using `getCookie`, `setCookie`, `deleteCookie` (research.md R5). The token-level functions take no request, so tests call them directly
- [x] T024 [US2] `scripts/seed.ts`: exported `seed(db)` with upserts by `users.email` and `partner_keys.key` using the accounts of contracts/interfaces.md, plus a CLI entry; change the `setup` service command in `compose.yaml` to `sh -c "npx tsx scripts/migrate.ts && npx tsx scripts/seed.ts"`
- [x] T025 [US2] `src/domain/auth.functions.ts`: server functions `signUpFn`, `loginFn`, `logoutFn`, `getCurrentUserFn` (POST for the first three, Zod validators, redirect after success, sanitized `redirect` target per research.md R7)
- [x] T026 [US2] `src/routes/__root.tsx`: call `getCurrentUserFn` in `beforeLoad` and put `user` in the router context (typed with `createRootRouteWithContext`); create `src/components/AppFrame.tsx` with the navigation per role and the texts of contracts/interfaces.md
- [x] T027 [P] [US2] `src/routes/cadastro.tsx`: sign-up form, shows `E-mail já cadastrado` and field errors, lands logged in on `/`
- [x] T028 [P] [US2] `src/routes/entrar.tsx`: login form, shows `E-mail ou senha inválidos`, honors `?redirect=`; `src/routes/index.tsx`: home inside the frame, greeting the logged-in user by name
- [x] T029 [US2] Run `./scripts/gates.sh` (the three test files pass), then `./scripts/up.sh` and check with curl that `/`, `/cadastro` and `/entrar` answer 200 and contain their form texts, then `./scripts/down.sh`. The interactive walk of quickstart.md step 2 belongs to the independent evaluator. Test: none, because the forms are verified by contract items C04 to C09

**Checkpoint**: accounts work end to end and the seed is loaded by the bring-up.

---

## Phase 5: User Story 3 - Organizer area closed to everyone else (Priority: P3)

**Goal**: server-side role guards (R13) and the organizer-area home.

**Independent Test**: quickstart.md step 3.

- [x] T030 [US3] Extend `tests/auth.test.ts` with the role guard. Test: new, because distinct contract (authorization by role). One `it.each` over (no user, participant, organizer) asserting the pure guard `assertRole(user, 'organizer')` rejects the first two with distinct reasons (`unauthenticated`, `forbidden`) and accepts the third
- [x] T031 [US3] In `src/domain/auth.server.ts` add `assertRole`, `requireOrganizer()` and `requireParticipant()`; in `src/domain/auth.functions.ts` add `organizerMiddleware` and `participantMiddleware` (function middleware that put `user` in the context or throw)
- [x] T032 [US3] `src/routes/_organizer.tsx`: layout route whose `beforeLoad` redirects a visitor to `/entrar?redirect=<path>` and a participant to `/`; renders the wrapper with `data-testid="organizer-area"`
- [x] T033 [US3] `src/routes/_organizer/organizador.index.tsx` (use the naming convention recorded in the notes by T006): organizer-area home at `/organizador` whose data comes from a server function using `organizerMiddleware` and shows the organizer's name
- [x] T034 [US3] Verify with the stack up: `curl -s -L http://localhost:3000/organizador | grep -c 'data-testid="organizer-area"'` prints `0` as visitor; with the session cookie of a participant the HTML and the serialized router state contain no organizer content; with organizer A the page shows the name. Test: none, because the SSR boundary is verified by contract items C10, C11 and C12

**Checkpoint**: the organizer area is closed on the server.

---

## Phase 6: User Story 4 - Gates and entry point for agents (Priority: P4)

**Goal**: agent entry files, state file and README.

**Independent Test**: quickstart.md steps 4 and 6.

- [x] T035 [P] [US4] `AGENTS.md` at the root: the three commands; project rules (summary of the constitution, the process decisions 8 to 12 of plan.md, the consumer rule of contracts/interfaces.md, "use current TanStack Start APIs"); artifact map (`ENUNCIADO.md`, `docs/prd.md`, `docs/state.json`, `specs/<NNN>-<name>/` with spec, plan, tasks, contract and `evaluations/`, `.specify/memory/constitution.md`)
- [x] T036 [P] [US4] `CLAUDE.md` at the root pointing to `AGENTS.md` (one line plus `@AGENTS.md`)
- [x] T037 [P] [US4] `docs/state.json`: features F01 to F08 with `id`, `name`, `wave`, `status` (`in_progress` for F01, `pending` for the others), `specDir` and `latestReport` (`null`)
- [x] T038 [P] [US4] `README.md`: Como rodar (prerequisites and the three commands), Endereços (`$WEB` and `$API` = `http://localhost:3000`), Credenciais (accounts and partner key of contracts/interfaces.md), Mapa dos artefatos; sections Decisões and wave 4 PR links left as headings to be completed in F08
- [x] T039 [US4] Confirm the gates fail when a test fails: break one assertion, run `./scripts/gates.sh` (non-zero), restore the file

**Checkpoint**: an agent with no context can operate the repository from `AGENTS.md`.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [x] T040 Run quickstart.md end to end from a fresh clone of the branch in a temporary folder (remove the `catraca` volume first), three bring-up and tear-down cycles (SC-003); fix what fails
- [x] T041 Run `./scripts/gates.sh` one last time and report: files changed and the output of lint, typecheck and tests. Do not push, do not write an evaluation report and do not merge: the coordinator pushes and evaluation belongs to the independent evaluator

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → US1 → US2 → US3 → US4 → Polish.
- US1 needs only the foundational phase. US2 needs US1 (the seed is wired into the bring-up). US3
  needs US2 (sessions). US4 documents what the others built; T035 to T038 can be drafted any time
  after Phase 2.
- Inside US2: T018 to T020 before T021 to T024; T025 after T022 and T023; T026 after T025; T027 and
  T028 after T026.

## Parallel Opportunities

- T009 and T010; T018, T019 and T020; T027 and T028; T035 to T038.
- One implementer is enough for F01; the [P] marks only say which tasks do not block each other.

## Implementation Strategy

MVP is Phase 1 to US1: a product that comes up, answers and comes down. Each later phase ends with
a checkpoint that can be verified alone. After T041 the feature goes to the independent evaluator
with [contract.md](contract.md); failed items come back as new tasks appended to this file.

## Notes from implementation

(The implementer records here the differences found between research.md and the installed versions.)

- T004-T006: image builds with `npx vite build` and `node .output/server/index.mjs`; container answers `/` and `/api/health` with 200 (`{"status":"ok"}`). No difference from research.md R2/R3.
- Server route API in this version: `createFileRoute('/api/health')({ server: { handlers: { GET: () => Response.json(...) } } })`.
- Generated file: `src/routeTree.gen.ts` is produced by `vite build`. WSL has no Node, so it was copied out of the built image (`docker create` + `docker cp`) and committed. Regenerate it the same way when routes are added (or from any later build inside a container).
- Route naming for a pathless layout and its child at `/organizador`: layout file `src/routes/_organizer.tsx` with `createFileRoute('/_organizer')`, child file `src/routes/_organizer/organizador.index.tsx` with `createFileRoute('/_organizer/organizador/')` (trailing slash in the id; generated `to` is `/organizador`). Verified in a throwaway container build.
- Biome config uses tabs and double quotes; scaffold files (`index.tsx`, `__root.tsx`) are 2-space/single-quote and were left untouched. New files follow the biome config.
- T012: `tests/setup.ts` (setupFiles) runs `migrate(db)` in `beforeAll` (idempotent, once per test file, not once per run) and truncates every table of schema `public` in `beforeEach` (names read from `pg_tables`, so new tables need no edit). `vitest.config.ts` sets `fileParallelism: false` because all files share one database.
- T013-T014: `gates.sh` builds with `docker compose -f compose.gates.yaml build gates` and always runs `down -v --remove-orphans` in an EXIT trap. Biome only checks the paths in `biome.json` `files.includes` (`src`, `.vscode`, `vite.config.ts`); `scripts/`, `tests/` and the root configs are not linted yet. `src/routeTree.gen.ts` was already excluded there. Scaffold files (`.vscode/settings.json`, `src/router.tsx`, `src/routes/__root.tsx`, `src/routes/index.tsx`, `vite.config.ts`) were reformatted by `biome check --write` (tabs, double quotes, organized imports); this supersedes the earlier note that scaffold files were left untouched. Biome prints an info about `$schema` 2.2.4 vs CLI 2.4.5; not an error, left as is.
- T015-T017: `setup` and `app` both declare `build: .` with `image: catraca-app` so `up --build` builds before any start. The app healthcheck uses `fetch` inside `node -e`. Verified by hand: `up.sh` twice (0, 0), `down.sh` twice (0, 0), zero containers and no answer on 3000 after down, `up.sh` with 3000 taken exits 1. The named volume `catraca_catraca-data` is kept by `down.sh`.
- T018-T024: `SessionUser` and `UserRole` types are exported from `src/domain/accounts.server.ts` (auth.server.ts imports them). `signUp` relies on `insert ... on conflict (email) do nothing returning`, so a duplicate is detected atomically without a pre-check. `login` for an unknown e-mail runs one `hashPassword` and returns `invalid_credentials`. Seed uses `onConflictDoUpdate` on `users.email` (re-hashes the password each run, new salt) and on `partner_keys.key`; partner key name is `Parceiro de teste`. Biome does not lint `tests/` or `scripts/` (see T013-T014), so those files were not auto-formatted. `compose.yaml` `setup` command changed but `up.sh` was not run in this group (gate is `gates.sh`); verified only with `docker compose config`.
- T025-T029: server function validator method in this version is `.validator(...)` (Zod schema accepted directly). `signUpFn`, `loginFn` and `logoutFn` return `{ ok: false, error }` on failure and, on success, set the cookie and `throw redirect({ href })` (full-document navigation, so the root `beforeLoad` re-reads the user); the client calls them through `useServerFn`. `sanitizeRedirect` lives in `auth.functions.ts` (also rejects `/\`) and is applied both in `entrar.tsx` `validateSearch` and inside `loginFn`. `router.tsx` got `context: { user: null }` because the root route now declares the context type. Root `lang` set to `pt-BR` and title to `Catraca`. `Meus ingressos` and `Área do organizador` are plain `<a>` links because their routes do not exist yet. Sign-up field errors rely on native constraint validation (`required`, `type=email`, `minLength=8`) plus one generic message when the server answers `invalid_input`. `src/routeTree.gen.ts` was regenerated by a local `vite build` (Node exists on the Windows side). T029: `gates.sh` green (3 files, 10 tests); `up.sh` then curl showed `/`, `/cadastro`, `/entrar` answering 200 with their texts; `down.sh` ran.
- T030-T034: `requireOrganizer()` and `requireParticipant()` throw `Error('unauthenticated' | 'forbidden')` (they are used only by the function middleware; the page guard runs in the layout `beforeLoad` on the router context). The layout `_organizer.tsx` repeats the two role checks inline instead of calling `assertRole`, because `auth.server.ts` cannot be imported into a route file (it runs on the client too). The home loads its data through a local `createServerFn(...).middleware([organizerMiddleware])` in the route file. Heading of the home is `Organizador` (the nav link already says `Área do organizador`). `src/routeTree.gen.ts` regenerated by local `vite build`. T034 checked with `up.sh`: as visitor count `0` and final URL `/entrar?redirect=%2Forganizador`; participant session lands on `/` with no `organizer-area` and no organizer name in the HTML; organizer A gets `data-testid="organizer-area"` and `Olá, Organizador A`. Sessions were inserted straight into `sessions` through `psql` in the db container (cookie `catraca_session`). `down.sh` ran, no `catraca` container left.
- T035-T039: `docs/state.json` uses `specDir` `specs/001-foundation` for F01 and `null` for F02 to F08 (their directory names are not decided yet). T039: with one assertion in `tests/accounts.test.ts` broken, `./scripts/gates.sh` exited 1; file restored with `git checkout --`.
- T040-T041: fresh `git clone` of the local branch into `~/tmp-catraca-check` (WSL), volume `catraca_catraca-data` removed first. Cycle 1: `up.sh` exit 0, `/` 200, `/api/health` `{"status":"ok"}`; browser (Chrome) checks: sign-up lands logged in, logout, wrong password shows `E-mail ou senha inválidos`, login works, duplicate sign-up shows `E-mail já cadastrado`, organizers A and B and the seeded participant log in; visitor `curl -L /organizador` count `0`; participant opening `/organizador` stays on `/` with no organizer content. Then `down.sh` and `up.sh` three times in total: every exit 0, 0 containers and no answer on 3000 while down, health ok after each bring-up, users table keeps one row per e-mail (3 seeded plus the sign-up account). Nothing needed fixing. `gates.sh` run once on the repo: exit 0, biome clean (only the known `$schema` info), 3 files and 13 tests passed. Clone deleted, no `catraca` or `catraca-gates` container left; the `catraca` volume was recreated by the check and kept.
- Final review fixes: `requireOrganizer()` and `requireParticipant()` now throw `redirect({ href })` per contracts/interfaces.md (visitor to `/entrar`, wrong role to `/`) through the pure `enforceRole(user, role)` in `auth.server.ts`, which supersedes the T030-T034 note that said they throw `Error`. `tests/auth.test.ts` gained two cases not listed in the tasks, requested by the review: `enforceRole` throws the expected redirect (it.each over visitor and participant) and `sanitizeRedirect` keeps `/organizador` and maps `//evil.com`, `/\evil.com`, `https://evil.com`, `undefined` and `""` to `/` (open redirect defence, research.md R7).
