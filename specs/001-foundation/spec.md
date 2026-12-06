# Feature Specification: F01 Foundation (harness, data, seed, accounts)

**Feature Branch**: `001-foundation`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "F01" (feature F01 of [`docs/prd.md`](../../docs/prd.md): Foundation: harness, schema, seed, accounts)

**PRD criteria owned by this feature**: AC-F01-1, AC-F01-2, AC-F01-3, AC-F01-4, AC-F01-5, AC-F01-6.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Bring the product up and down with one command (Priority: P1)

An evaluator (or an agent) clones the repository on a machine that has only Docker, Git and a
shell, runs one command and gets the product running with the seed data loaded. Another command
stops everything. Running the first command again works.

**Why this priority**: every other feature, every evaluation and the final grading depend on an
environment that needs nobody. Without it nothing else can be verified.

**Independent Test**: on a clean clone, run the bring-up command, open the product address, log in
with a seeded account, run the tear-down command and confirm nothing is left running.

**Acceptance Scenarios**:

1. **Given** a clean clone and no project container running, **When** the bring-up command is run,
   **Then** it finishes successfully and the product answers at its documented address with the
   seed loaded, with no other step and no payment key configured.
2. **Given** the product is up, **When** the tear-down command is run, **Then** no product port
   answers and no project container is running.
3. **Given** the product was brought up and torn down, **When** the bring-up command is run again,
   **Then** it finishes without error, the seed runs again without error or duplicates, and the
   seeded credentials still log in.
4. **Given** the product is already up, **When** the bring-up command is run again, **Then** it
   finishes without error and the product keeps answering.

---

### User Story 2 - Participant account and login for every role (Priority: P2)

A visitor creates a participant account with name, e-mail and password, logs out and logs in
again. The seeded organizers and the seeded participant log in with the documented credentials.

**Why this priority**: purchases, "Meus ingressos" and the whole organizer area need an identified
user.

**Independent Test**: sign up through the interface, log out, log in; log in with each of the three
seeded accounts.

**Acceptance Scenarios**:

1. **Given** a visitor, **When** they sign up with a name, a valid unused e-mail and a password,
   **Then** the account is created as participant and they are logged in.
2. **Given** a logged-in user, **When** they log out, **Then** pages that require login no longer
   recognize them.
3. **Given** an existing account, **When** the user logs in with the right e-mail and password,
   **Then** they are logged in with the role of that account.
4. **Given** the seed is loaded, **When** organizer A, organizer B and the seeded participant log in
   with the documented credentials, **Then** each login succeeds with the right role.
5. **Given** an e-mail already in use, **When** a visitor signs up with it, **Then** the sign-up is
   rejected with a message and no account is created.
6. **Given** a wrong password or unknown e-mail, **When** a login is attempted, **Then** it is
   rejected with the same generic message in both cases.

---

### User Story 3 - Organizer area closed to everyone else (Priority: P3)

Only organizers enter the organizer area. A participant or a visitor who requests any address of
that area gets no organizer content (R13).

**Why this priority**: the later features place events, check-in, cancellation and dashboard in this
area and rely on this guard already existing.

**Independent Test**: request the organizer area home as visitor, as participant and as organizer,
and compare what each one receives.

**Acceptance Scenarios**:

1. **Given** a visitor, **When** they request an organizer-area address, **Then** they are sent to
   login and receive no organizer content.
2. **Given** a logged-in participant, **When** they request an organizer-area address, **Then** they
   receive no organizer content.
3. **Given** a logged-in organizer, **When** they request the organizer-area home, **Then** they see
   it, identified with their own name.

---

### User Story 4 - Gates and entry point for agents (Priority: P4)

An agent arriving at the repository reads one file at the root and learns how to bring the
environment up, tear it down and run the quality gates, the project rules and where each artifact
is. One command runs all gates.

**Why this priority**: implementers and independent evaluators of the next features start from this
file and from the gates command.

**Independent Test**: run the gates command and check it passes; read the entry file and check it
has the three commands, the rules and the artifact map.

**Acceptance Scenarios**:

1. **Given** the repository at this feature's final commit, **When** the gates command is run,
   **Then** it runs style checks, type checks and automated tests and reports success.
2. **Given** a failing automated test, **When** the gates command is run, **Then** it reports
   failure.
3. **Given** the repository root, **When** an agent opens `AGENTS.md`, **Then** it finds the
   bring-up, tear-down and gates commands, the project rules and the artifact map.
4. **Given** the repository root, **When** an agent opens `CLAUDE.md`, **Then** it is pointed to
   `AGENTS.md`.

### Edge Cases

- Bring-up when a previous run left data: the seed must not fail nor duplicate accounts.
- Bring-up when the product port is already taken by something else: the command fails with a
  clear message instead of reporting success.
- Bring-up must only report success after the product actually answers, not when containers were
  merely started.
- Sign-up with a malformed e-mail, an empty name or a password shorter than the minimum is rejected.
- E-mails that differ only by letter case are the same account.
- A request with an invalid or expired session is treated as a visitor.
- Tear-down when nothing is running finishes without error.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The project MUST provide one command that, from a clean clone, starts everything the
  product needs and loads the seed, with no other step, and returns only when the product answers.
- **FR-002**: The project MUST provide one command that stops everything the bring-up started,
  leaving no product port answering and no project container running.
- **FR-003**: The project MUST provide one command that runs the gates (style checks, type checks
  and automated tests) and fails when any of them fails.
- **FR-004**: The seed MUST create two organizer accounts (A and B), one participant account and one
  partner key, and MUST be safe to run any number of times.
- **FR-005**: The default mode MUST work without any real payment key or external service.
- **FR-006**: Visitors MUST be able to create a participant account with name, e-mail and password.
  Organizer accounts MUST NOT be creatable through the product.
- **FR-007**: The product MUST reject sign-up with an e-mail already in use (case-insensitive), a
  malformed e-mail, an empty name or a password shorter than 8 characters.
- **FR-008**: Users of every role MUST be able to log in with e-mail and password and log out.
  Failed logins MUST show one generic message that does not reveal whether the e-mail exists.
- **FR-009**: Passwords MUST never be stored or logged in readable form.
- **FR-010**: The product MUST identify the logged-in user and their role on the server for every
  request, and MUST offer later features a way to require "participant" or "organizer".
- **FR-011**: The organizer area MUST be reachable only by organizers. Visitors are sent to login;
  participants receive no organizer content (R13).
- **FR-012**: The product MUST have a home for the organizer area and a common page frame with the
  navigation appropriate to visitor, participant and organizer (enter, sign up, leave).
- **FR-013**: The data foundation MUST already hold everything the later features record: accounts
  with role; events with owner, name, start, location, capacity, price and lifecycle state (draft,
  published, cancelled); tickets with event, buyer, sales channel, unique code, price paid, the five
  statuses of the brief and the check-in mark; and the partner key.
- **FR-014**: `AGENTS.md` at the repository root MUST contain the three commands, the project rules
  and the artifact map, and `CLAUDE.md` MUST point to it.
- **FR-015**: The project state file MUST exist and list the eight PRD features with their status
  and the path of the most recent evaluation report (empty until one exists).
- **FR-016**: Interface text MUST be in Brazilian Portuguese.

### Key Entities

- **Account**: a person who logs in. Has name, unique e-mail, secret password and a role
  (participant or organizer).
- **Event**: owned by one organizer. Has name, start date and time, location, capacity, price and a
  lifecycle state. Defined here, operated from F02 on.
- **Ticket**: one seat sold for one event, through the storefront (linked to a participant) or the
  partner API (linked only to a buyer e-mail). Has a unique code, the price paid, one of five
  statuses and a check-in mark. Defined here, operated from F03 on.
- **Partner key**: the secret an external partner presents to use the partner API. One seeded key.
- **Session**: the link between a browser and a logged-in account.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: From a clean clone, one command and no other action leave the product usable; a
  seeded account can log in right after the command returns.
- **SC-002**: After the tear-down command, zero product ports answer and zero project containers
  are running.
- **SC-003**: A cycle of bring-up, tear-down and bring-up completes three times in a row without
  error, with exactly two organizers and one seeded participant at the end.
- **SC-004**: A new visitor completes sign-up, logout and login in under one minute.
- **SC-005**: 100% of organizer-area requests made by visitors and participants return no organizer
  content.
- **SC-006**: The gates command passes on the final commit of the feature and fails when a test is
  made to fail.
- **SC-007**: An agent with no prior context finds the three commands and the artifact map by
  reading a single file at the repository root.

## Technical Decisions

Summary of the decisions taken for this feature; reasons and alternatives are in
[research.md](research.md) and the structure and steps in [plan.md](plan.md).

- **App**: TanStack Start (React, TypeScript) on Node.js 24, built with `vite build` and run as
  `node .output/server/index.mjs` on port 3000.
- **Database**: PostgreSQL 17 with Drizzle ORM and committed SQL migrations. F01 creates the whole
  base schema (users, sessions, partner keys, events, tickets); see [data-model.md](data-model.md).
- **Containers**: one image for app, migrate and seed, and gates; Docker Compose with Postgres, a
  one-shot `setup` service and the app. No bind mounts, database not published on the host.
- **Harness**: `./scripts/up.sh` (returns when `/api/health` answers), `./scripts/down.sh` (keeps
  data), `./scripts/gates.sh` (Biome, `tsc`, Vitest with a throwaway database in its own Compose
  project).
- **Sessions**: database-backed, random token in an `httpOnly` cookie, 7 days; no secret in the
  repository.
- **Passwords**: `scrypt` from `node:crypto`, salted.
- **Access control (R13)**: current user loaded on the server into the router context, a guard
  layout route for the organizer area, and role middleware re-checked inside every server function.
- **Seed**: idempotent upserts by e-mail and key.
- **Interfaces provided to later features**: [contracts/interfaces.md](contracts/interfaces.md).
- **Evaluation**: [contract.md](contract.md).

## Assumptions

- Product behavior comes from `ENUNCIADO.md`; feature boundaries and stack come from `docs/prd.md`.
  Technical decisions for this feature are recorded in `plan.md`.
- One login form serves every role; the role comes from the account.
- The organizer-area home created here is a minimal page; F02 fills it with the event list.
- Sessions last 7 days and are not shared across browsers. Password recovery, e-mail verification
  and account editing are out of scope.
- The seeded credentials and the partner key are test values, documented in the README.
- Later features may add indexes or constraints to the data foundation, but the entities and fields
  they need already exist, so the wave 4 features do not compete for structural changes.
- The evaluator machine has Docker, Git and a POSIX shell; the bring-up may take a few minutes on
  the first run because images are built.
- No UI preview (mockup) step is run for this project: the brief states that no criterion evaluates
  design, and there is no existing app styling to preview against. Screens only need to be usable
  and show the exact texts the brief fixes.
