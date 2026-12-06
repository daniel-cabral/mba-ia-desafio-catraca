# Catraca Constitution

## Core Principles

### I. The Brief Is the Source of Truth

- `ENUNCIADO.md` is the product brief. Rules R01 to R13, the ticket statuses, the simulated
  gateway table and the partner API contract are requirements, not suggestions.
- The partner API contract is fixed: routes, field names, HTTP status codes and error codes
  MUST match the brief byte for byte. No extra required fields, no renamed keys.
- UI messages defined by the brief (`Ingressos esgotados`, the five check-in messages, status
  labels) MUST appear with the exact wording, accents included.
- Every acceptance criterion in the PRD and every contract item MUST cite the rule IDs it
  proves. A rule without a criterion is a gap; a criterion without a rule needs justification.

Rationale: the evaluator tests the brief, not our interpretation of it.

### II. Integration Over Isolation

- A feature is not done because it works alone. Every dependency edge in the PRD graph MUST
  have at least one cross-feature acceptance criterion, and that criterion MUST be covered by
  the contract of at least one of the features involved.
- A feature that consumes another MUST be verified against the real provider (same database,
  same running stack), never against a mock of it, in its contract.
- The full evaluator flow (steps 1 to 17) MUST be run against `main` from a clean clone after
  the last merge, before delivery.

Rationale: the first attempt failed exactly where features met (cancelled events admitting
entry, refunds counted as revenue, overselling).

### III. Invariants Live in One Place

- Seat accounting (R05, R07) MUST be enforced by the database within the purchase transaction
  (row lock, conditional update or constraint), never by a read-then-write check in
  application code. Both sales channels (storefront and partner API) MUST use the same
  purchase path.
- Ticket status transitions MUST go through a single module that rejects illegal transitions.
  `cancelled` and `refunded` are terminal: a late gateway response MUST NOT change them (R11).
- Dashboard numbers (R12) MUST be derived from ticket state at read time, not from counters
  maintained in parallel. Revenue uses the price stored on each ticket at purchase time (R03).
- Organizer ownership (R13) MUST be enforced on the server for every organizer read and write,
  including direct URL access.

Rationale: invariants enforced in several places drift apart; one enforcement point can be
tested once and trusted everywhere.

### IV. Independent Evaluation (NON-NEGOTIABLE)

- The agent that implements a feature MUST NOT evaluate it. Evaluation runs in a separate
  session or a fresh subagent with empty context, given only the contract and the repository.
- Each evaluation produces a new report file recording date, evaluated commit, tool, model and
  a verdict per contract item with evidence (command output, HTTP response or screenshot).
- A committed report is immutable. Failed items go back to implementation and trigger a new
  report; old reports are never edited.
- A feature is complete only when its most recent report approves every contract item.

Rationale: self-evaluation bias is the second failure mode named in the brief.

### V. Reproducible Harness

- One command brings the whole product up from a clean clone, seed included, with no other
  step. One command tears down everything it started. One command runs the gates.
- Gates MUST include automated tests and MUST pass on `main`.
- The seed creates two organizers and one participant and MUST be idempotent.
- The default mode uses the simulated gateway with the delays from the brief and needs no real
  payment key. Delays MAY be configurable for tests, but the default MUST match the brief.
- The concurrency guarantee (R07) MUST be proven by an automated test that fires concurrent
  purchases against the real database, and MUST be re-run repeatedly on fresh events, not
  trusted after a single pass.

Rationale: agents, evaluator and grader all depend on an environment that needs nobody.

### VI. Simplicity and Scope Discipline

- Build the minimum that satisfies the brief. Items in the brief's out-of-scope list (real
  gateway, email, mobile, visual quality, real-time updates, multi-ticket purchases, seat maps,
  organizer sign-up) MUST NOT be built.
- No abstraction without a second real use. No speculative configuration.
- Polling plus page reload is the accepted way to observe asynchronous status changes.

Rationale: 8 to 12 hours of total effort leaves no room for gold plating.

## Technical Constraints

- The evaluator machine has only Linux or macOS, Docker, Git and Node.js LTS. Any runtime other
  than Node MUST run inside a container. Development on Windows happens inside WSL.
- The stack is chosen in the PRD and recorded with its reasons in the README `Decisões`
  section.
- Text files use LF line endings (enforced by `.gitattributes`); shell scripts MUST run under
  bash on Linux and macOS.
- No secrets in the repository. Seed credentials and the partner key are test values and are
  documented in the README.
- Code identifiers, comments, specs and docs are in English. Product UI copy is in PT-BR. Commit
  messages and PR descriptions are in PT-BR.

## Development Workflow

- Artifact chain: brief → PRD (features with IDs, provides/consumes, dependency graph, waves,
  acceptance criteria, out of scope) → per feature: spec, plan, tasks and contract (Spec Kit) →
  implementation → independent evaluation report → state file update.
- Features are implemented in PRD wave order. At least one wave of two or more features is
  implemented in parallel, each on its own branch in a separate worktree, at the same time, and
  merged into `main` through GitHub pull requests. Merge conflicts are resolved, not avoided by
  serializing.
- The project state file records, for each feature, its status and the path of its most recent
  evaluation report. It MUST match reality at every commit on `main`.
- `AGENTS.md` at the repository root is the entry point for agents: commands to bring up, tear
  down and run gates, project rules and the artifact map. `CLAUDE.md` points to `AGENTS.md`.
- Every plan produced by `/speckit-plan` is stress-tested with a grilling session right after it is
  written, without asking for confirmation first. Decisions that come out of it are written back to
  the plan before `/speckit-tasks`.
- Commits stage explicit paths only. Every PR passes the gates before merge.

## Governance

- This constitution supersedes other practices in this repository. Specs, plans, contracts and
  reviews MUST check compliance with it; a plan that violates a principle MUST justify the
  violation explicitly or be changed.
- Amendments are made through `/speckit-constitution`, recorded in a commit, and versioned with
  semantic versioning: MAJOR for removing or redefining a principle, MINOR for adding a principle
  or materially expanding guidance, PATCH for wording and clarifications.
- `ENUNCIADO.md` outranks this constitution on product behavior; this constitution governs how
  the product is built and verified.

**Version**: 1.1.0 | **Ratified**: 2026-12-06 | **Last Amended**: 2026-12-06
