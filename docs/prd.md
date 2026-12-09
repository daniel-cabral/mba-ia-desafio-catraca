# Catraca PRD

- Source brief: [`ENUNCIADO.md`](../ENUNCIADO.md). On product behavior the brief wins over this document.
- Governance: [`.specify/memory/constitution.md`](../.specify/memory/constitution.md).
- Status: delivered, 2026-12-09.

## 1. Product

Catraca sells tickets for small events. Four actors: visitor (storefront, no login), participant
(signs up, buys, sees own tickets), organizer (seeded accounts, creates and operates own events) and
partner (external system selling through a key-authenticated API).

The MVP must satisfy rules R01 to R13, the simulated gateway table and the fixed partner API
contract of the brief, and must survive the public evaluator flow (steps 1 to 18) on `main`.

## 2. Stack decisions

| Decision | Choice | Reason |
|---|---|---|
| App | TanStack Start (React, TypeScript), one app for storefront, organizer area and partner API | Same origin for pages and API, typed server functions, route loaders deny access on the server (R13) |
| Database | PostgreSQL | Row locks and transactions enforce R07 in the database |
| Data access | Drizzle ORM with SQL migrations | Typed queries, explicit SQL for the locking purchase path |
| Gateway worker | Second container from the same image, polling due payments in the database | Survives app restarts, no in-memory timers, shares the domain code |
| Domain code | `src/domain/` used by routes, server functions and worker | One enforcement point per invariant (constitution III) |
| Tests | Vitest, integration tests against a real Postgres | Concurrency proof needs the real database |
| Runtime | Everything in Docker Compose; host needs only Docker, Git and bash | Evaluator machine constraint |
| Agent support | context7 for docs, official TanStack skills installed with `@tanstack/intent` | Skills are versioned with the installed packages |

Addresses: `$WEB` and `$API` are both `http://localhost:3000`.

Harness commands: `./scripts/up.sh`, `./scripts/down.sh`, `./scripts/gates.sh`.

Load test: `./scripts/load.sh`, run against the stack already up. It is not part of the gates, so
the gates stay fast and deterministic; the gates keep the 30-purchase concurrency test.

Simulated gateway delays always follow the brief; tests inject the clock instead of shortening
the delays (F03 plan, grilling decision 2).

## 3. Features

| ID | Name | Rules | Wave |
|---|---|---|---|
| F01 | Foundation: harness, schema, seed, accounts | R13 | 1 |
| F02 | Organizer events | R01, R02, R03, R04, R13 | 2 |
| F03 | Storefront, purchase and gateway | R02, R03, R05, R06, R07, R08, R09 | 3 |
| F04 | Partner API | R02, R05, R06, R07 | 4 |
| F05 | Check-in | R10, R13 | 4 |
| F06 | Cancellation | R02, R05, R11, R13 | 4 |
| F07 | Dashboard | R03, R05, R12, R13 | 4 |
| F08 | Integration and delivery | R06, R10, R11, R12 | 5 |

### F01 Foundation: harness, schema, seed, accounts

Provides:
- Docker Compose stack (app, Postgres, one-shot migrate and seed) and the three harness scripts.
- Base database schema and migrations: users, sessions, events, tickets (all statuses and `checkedIn`
  included), partner keys.
- Idempotent seed: organizer A, organizer B, one participant, one partner key.
- Participant sign-up, login and logout for both roles, server-side session, role guards
  (`requireParticipant`, `requireOrganizer`).
- App shell, test setup, `AGENTS.md`, `CLAUDE.md` pointer, state file `docs/state.json`.

Consumes: nothing.

Acceptance criteria:
- **AC-F01-1** From a clean clone, `./scripts/up.sh` leaves the product reachable at `$WEB` with the
  seed loaded, with no other step and no payment key.
- **AC-F01-2** `./scripts/down.sh` stops everything the bring-up started: no product port answers and
  no project container is running. Bringing up again works, the seed re-runs without error and the
  seeded credentials still log in.
- **AC-F01-3** `./scripts/gates.sh` runs lint, typecheck and automated tests and exits 0.
- **AC-F01-4** A visitor signs up as participant with name, e-mail and password, logs out and logs in
  again. Seeded organizers A and B and the seeded participant log in.
- **AC-F01-5** A participant and a visitor requesting an organizer-area URL get no organizer content
  (R13).
- **AC-F01-6** `AGENTS.md` at the root has the three commands, the project rules and the artifact
  map; `CLAUDE.md` points to it.

### F02 Organizer events

Provides:
- Organizer area: list of own events, create, edit, publish.
- Management page per event at its own URL, guarded by ownership, where wave 4 features add their
  sections (check-in, cancel, dashboard).
- Event validation and the ownership guard `requireEventOwner`.

Consumes: F01 (organizer session, schema, shell).

Acceptance criteria:
- **AC-F02-1** An organizer creates an event with name, start date and time, location, capacity
  (integer, minimum 1) and price (in reais, greater than zero). A start date not in the future is
  rejected on create and on edit, as is any invalid field (R01).
- **AC-F02-2** Every event is born as draft and becomes published only by the publish action (R02).
- **AC-F02-3** Each event has a management page at its own URL where the owner edits and publishes
  (R04).
- **AC-F02-4** Reducing capacity below the occupied seats (pending plus confirmed tickets) is
  rejected; increasing it is accepted (R03, R05).
- **AC-F02-5** The organizer list shows only the organizer's own events. Opening the management URL
  of another organizer's event shows no data of that event, and no operation on it succeeds (R13).

### F03 Storefront, purchase and gateway

Provides:
- Public storefront listing events on sale with available seats.
- Single purchase path `purchaseTicket` (used by storefront and partner API), atomic seat
  accounting, `availableSeats`, unique ticket codes, price stored on the ticket.
- Ticket status transition module (the only place that changes ticket status).
- Simulated gateway and the worker container that applies its responses.
- "Meus ingressos" page.

Consumes: F01 (participant session, schema, Compose stack and image), F02 (published events).

Acceptance criteria:
- **AC-F03-1** The storefront, without login, lists only published and non-cancelled events (R02).
- **AC-F03-2** A participant buys one ticket with a 16-digit card. The ticket is born pending, already
  occupies a seat and the response does not wait for the gateway. A card without 16 digits is
  rejected before any ticket is created (R05, R06).
- **AC-F03-3** The gateway follows the brief table: final `0001` approved in 2 to 5 s, `0002` declined
  in 2 to 5 s, `0003` approved in 30 to 40 s, `0004` declined in 30 to 40 s, any other final declined
  in 2 to 5 s. Approval makes the ticket confirmed; decline makes it declined and frees the seat
  (R08). These windows are measured from the purchase to the moment the new status is readable
  (page or API), worker latency included: a fast card is never still pending after 5 s, and a slow
  card stays pending for at least 30 s and is resolved by 40 s.
- **AC-F03-4** With no seat available the purchase is refused and the storefront shows
  `Ingressos esgotados` (R07).
- **AC-F03-5** With 30 concurrent purchases on an event of capacity 5, exactly 5 succeed and occupied
  seats never exceed capacity. The automated test repeats this on fresh events (R05, R07).
- **AC-F03-6** "Meus ingressos" shows event, status label and code of each ticket the participant
  bought, and no ticket of anyone else. Codes are unique. The interface labels are `pendente`,
  `confirmado`, `recusado`, `cancelado` and `estornado` (R09).
- **AC-F03-7** The ticket stores the price at purchase time; a later price change does not alter it
  (R03).
- **AC-F03-8** Illegal status transitions are rejected by the transition module: `declined`,
  `cancelled` and `refunded` are terminal (R08, R11).

### F04 Partner API

Provides: the three routes of the fixed contract under `/api/partner`, authenticated by `X-Api-Key`.

Consumes: F01 (seeded partner key), F02 (events), F03 (`purchaseTicket`, `availableSeats`, tickets).

Acceptance criteria:
- **AC-F04-1** Without the header or with an invalid key, the three routes answer `401` with
  `{"error":"unauthorized"}`.
- **AC-F04-2** `GET /api/partner/events` answers `200` with exactly `id`, `name`, `startsAt`,
  `priceCents`, `availableSeats` for each event on sale: `id` is a string, `startsAt` is ISO 8601 with
  offset, `priceCents` is the price in integer cents (R$ 100,00 is `10000`) and `availableSeats`
  follows R05 (R02, R05).
- **AC-F04-3** `POST /api/partner/events/{eventId}/purchases` answers `202` with `ticketId`, `code`
  and `status: "pending"`. After the key, errors are checked in this order: invalid body (missing
  field, malformed e-mail or card without 16 digits) answers `422 invalid_request`, even for an
  unknown event; a nonexistent, draft or cancelled event answers `404 event_not_available`; no seat
  answers `409 sold_out`. Every error body is `{"error":"<code>"}` (R02, R06, R07).
- **AC-F04-4** `GET /api/partner/tickets/{ticketId}` answers `200` with `ticketId`, `code`, `eventId`,
  `status`, `checkedIn`; an unknown ticket answers `404` with `ticket_not_found`.
- **AC-F04-5** In two rounds, each on a new event of capacity 5, 30 simultaneous HTTP purchases give
  exactly 5 answers `202` and 25 answers `409`, and within 10 s the 5 tickets are confirmed (R07,
  R08).
- **AC-F04-6** API purchases are not linked to any participant account (R06).
- **AC-F04-7** `./scripts/load.sh` runs a load test over HTTP against the running stack, beyond what
  the evaluator flow fires, and exits 0 only if both scenarios hold (R05, R07, R08):
  - Burst: 5 rounds, each on a new event of capacity 5 with 200 simultaneous purchases, give exactly
    5 answers `202` and 195 answers `409` per round, with no `5xx`, timeout or dropped connection.
  - Spread: 10 new events of capacity 20 receive 50 purchases each at the same time (500 in total,
    fast approved card). Each event sells exactly 20, and each of the 200 tickets is readable as
    `confirmed` within 5 s of its own purchase.

### F05 Check-in

Provides: check-in section on the management page and the check-in domain operation.

Consumes: F02 (management page, `requireEventOwner`), F03 (tickets and codes).

Acceptance criteria:
- **AC-F05-1** The first true situation, in order, defines the exact message: `Ingresso inválido para
  este evento`, `Evento cancelado`, `Ingresso não confirmado`, `Ingresso já utilizado`, `Entrada
  liberada` (R10).
- **AC-F05-2** `Entrada liberada` marks the ticket as checked in exactly once; the status stays
  confirmed and `checkedIn` becomes true (R10).
- **AC-F05-3** Only the owner of the event can check in on it (R13).

### F06 Cancellation

Provides: cancel action on the management page, event cancellation with ticket propagation, edit and
publish lock for cancelled events.

Consumes: F02 (management page, edit and publish actions, `requireEventOwner`), F03 (transition
module, gateway worker, storefront).

Acceptance criteria:
- **AC-F06-1** The owner cancels a published event. The cancellation is irreversible: the event
  cannot be edited or republished (R11).
- **AC-F06-2** A cancelled event leaves the storefront, has zero available seats and refuses purchases
  (R02, R05, R11).
- **AC-F06-3** Within 10 seconds of the cancellation, confirmed tickets become refunded and pending
  tickets become cancelled (R11).
- **AC-F06-4** A gateway response arriving after the cancellation changes no ticket status (R11).
- **AC-F06-5** Only the owner of the event can cancel it (R13).

### F07 Dashboard

Provides: dashboard section on the management page.

Consumes: F02 (management page, `requireEventOwner`), F03 (tickets, `availableSeats`).

Acceptance criteria:
- **AC-F07-1** The dashboard shows Confirmados (confirmed, checked in or not), Pendentes, Check-ins
  (confirmed and checked in), Vagas disponíveis (per R05), Receita and Estornados, each matching the
  ticket state at read time. Receita is formatted in reais, as in `R$ 350,00` (R05, R12).
- **AC-F07-2** Receita is the sum of the price stored on each confirmed ticket; refunded, cancelled,
  declined and pending tickets add nothing (R03, R12).
- **AC-F07-3** Only the owner of the event sees its dashboard (R13).

### F08 Integration and delivery

Provides: the evaluator flow executed against `main`, fixes for regressions it finds, the final
README and the final state file.

Consumes: F04, F05, F06, F07 (and, through them, F01 to F03).

Acceptance criteria:
- **AC-F08-1** Evaluator flow steps 1 to 17 pass on `main` from a clean clone, with evidence per step.
- **AC-F08-6** `./scripts/load.sh` passes on `main` after the wave 4 merges, three runs in a row
  (R07, R08).
- **AC-F08-2** The README has the sections Como rodar, Endereços, Credenciais, Mapa dos artefatos
  (with the links of the wave 4 PRs) and Decisões.
- **AC-F08-3** `docs/state.json` lists F01 to F07 as completed with the path of the most recent
  evaluation report of each, every path exists, and each of those reports approves every contract
  item. The F08 entry is completed in the commit that adds the F08 report.
- **AC-F08-4** The four wave 4 PRs are merged and listed in the README, and the first commit of each
  PR is earlier than the last commit of the others.
- **AC-F08-5** Every evaluation report appears in exactly one commit (`git log -- <report>`) and
  records date, evaluated commit, tool, model and a verdict with evidence per contract item.

## 4. Dependency graph

```mermaid
graph TD
  F01 --> F02
  F01 --> F03
  F02 --> F03
  F01 --> F04
  F02 --> F04
  F03 --> F04
  F02 --> F05
  F03 --> F05
  F02 --> F06
  F03 --> F06
  F02 --> F07
  F03 --> F07
  F04 --> F08
  F05 --> F08
  F06 --> F08
  F07 --> F08
```

An arrow `A --> B` means B consumes what A provides.

## 5. Waves

| Wave | Features | Mode |
|---|---|---|
| 1 | F01 | single |
| 2 | F02 | single |
| 3 | F03 | single |
| 4 | F04, F05, F06, F07 | **parallel**: one branch and worktree per feature, at the same time, one PR each |
| 5 | F08 | single, on `main` after the wave 4 merges |

Handoff rule: a wave starts only when every feature of the previous wave is merged into `main` and
its most recent evaluation report approves every contract item.

## 6. Cross-feature acceptance criteria

One or more per dependency edge. Each is covered by the contract of the feature in the "Contract"
column and is verified against the real provider, never a mock.

| ID | Edge | Criterion | Rules | Contract |
|---|---|---|---|---|
| XC-01 | F01 → F02 | Seeded organizer A logs in and creates an event; organizer B does not see it in the list nor at its management URL; the seeded participant and a visitor opening that URL see no data of the event | R13 | F02 |
| XC-02 | F01 → F03 | An account created through sign-up buys a ticket, and it appears only in that account's "Meus ingressos" | R06, R09 | F03 |
| XC-03 | F02 → F03 | An event published in the organizer area appears on the storefront and accepts purchases, a draft does not; after real purchases, reducing capacity below occupied seats is rejected, and a price change applies only to later tickets | R02, R03, R05 | F03 |
| XC-04 | F01 → F04 | The seeded partner key authenticates the three routes; any other value answers `401` | (API contract) | F04 |
| XC-05 | F02 → F04 | An event created and published in the organizer area appears in `GET /api/partner/events` with its `priceCents` and `availableSeats`; a draft does not; a price or capacity edit is reflected | R02, R03 | F04 |
| XC-06 | F03 → F04 | Storefront and API purchases share the same seats: with capacity 2, one purchase per channel leaves `availableSeats` 0, the next API purchase answers `409` and the storefront shows `Ingressos esgotados`; a declined API ticket frees the seat; the ticket route returns a storefront ticket | R05, R06, R07, R08 | F04 |
| XC-07 | F02 → F05 | The check-in field is on the management page of the event, and a non-owner cannot reach it or check in | R04, R13 | F05 |
| XC-08 | F03 → F05 | Codes from real purchases give the right message: gateway-confirmed gives `Entrada liberada`, declined or pending gives `Ingresso não confirmado`, a code from another event gives `Ingresso inválido para este evento` | R09, R10 | F05 |
| XC-09 | F02 → F06 | The cancel action is on the management page; after cancelling, the edit and publish actions of F02 are rejected | R04, R11 | F06 |
| XC-10 | F03 → F06 | With a real pending ticket (slow card) and a real confirmed ticket, cancelling makes them cancelled and refunded within 10 s, the late gateway response changes nothing, and the event leaves the storefront | R08, R11 | F06 |
| XC-11 | F02 → F07 | The dashboard is on the management page; after a capacity edit, Vagas disponíveis reflects the new capacity | R04, R12 | F07 |
| XC-12 | F03 → F07 | After real purchases at two different prices, Receita is the sum of the prices paid; a pending ticket counts in Pendentes until the gateway answers; a declined ticket counts nowhere | R03, R08, R12 | F07 |
| XC-13 | F04 → F08 | API purchases count for capacity, dashboard, check-in and cancellation exactly like storefront purchases (flow steps 6 to 14) | R06, R12 | F08 |
| XC-14 | F05 → F08 | After a check-in the dashboard shows Check-ins 1 with Confirmados unchanged, the ticket route shows `checkedIn: true`, and check-in on a cancelled event gives `Evento cancelado` | R10, R12 | F08 |
| XC-15 | F06 → F08 | After a cancellation the event leaves the API listing, an API purchase answers `404 event_not_available`, the ticket route shows `refunded` and `cancelled`, and the dashboard shows 0 confirmed, 0 pending, 0 seats, `R$ 0,00` and the refunded count | R11, R12 | F08 |
| XC-16 | F07 → F08 | Every dashboard number checked in flow steps 9, 10, 14 and 15 matches the ticket state | R12 | F08 |

## 7. Rule traceability

| Rule | Criteria |
|---|---|
| R01 | AC-F02-1 |
| R02 | AC-F02-2, AC-F03-1, AC-F04-2, AC-F04-3, AC-F06-2, XC-03, XC-05 |
| R03 | AC-F02-4, AC-F03-7, AC-F07-2, XC-03, XC-05, XC-12 |
| R04 | AC-F02-3, XC-07, XC-09, XC-11 |
| R05 | AC-F02-4, AC-F03-2, AC-F03-5, AC-F04-2, AC-F04-7, AC-F06-2, AC-F07-1, XC-03, XC-06 |
| R06 | AC-F03-2, AC-F04-3, AC-F04-6, XC-02, XC-06, XC-13 |
| R07 | AC-F03-4, AC-F03-5, AC-F04-3, AC-F04-5, AC-F04-7, AC-F08-6, XC-06 |
| R08 | AC-F03-3, AC-F03-8, AC-F04-5, AC-F04-7, AC-F08-6, XC-06, XC-10, XC-12 |
| R09 | AC-F03-6, XC-02, XC-08 |
| R10 | AC-F05-1, AC-F05-2, XC-08, XC-14 |
| R11 | AC-F03-8, AC-F06-1, AC-F06-2, AC-F06-3, AC-F06-4, XC-09, XC-10, XC-15 |
| R12 | AC-F07-1, AC-F07-2, XC-11, XC-12, XC-13, XC-14, XC-15, XC-16 |
| R13 | AC-F01-5, AC-F02-5, AC-F05-3, AC-F06-5, AC-F07-3, XC-01, XC-07 |

## 8. Artifacts per feature

Each feature has a Spec Kit folder `specs/<NNN>-<name>/` with:

- `spec.md`, `plan.md`, `tasks.md` (Spec Kit).
- `contract.md`: environment prerequisites, verifiable items and the mapping from each criterion of
  this PRD (AC and XC assigned to the feature) to one or more items.
- `evaluations/<date>-<n>.md`: one immutable report per evaluation, written by an agent with a
  context separate from the implementer.

`docs/state.json` records, per feature, the status and the path of the most recent report.

## 9. Out of scope

- Deploy and any environment other than local.
- Real payment gateway, e-mail and notifications.
- Mobile app and visual quality.
- Organizer sign-up through the product.
- More than one ticket per purchase, seat maps, ticket cancellation or transfer by the participant.
- Real-time updates: reloading the page is enough.
- Time zone handling beyond a single fixed zone.
- Partner key management (one seeded key), password recovery, e-mail verification.
- Pagination, search and filters on any list.
