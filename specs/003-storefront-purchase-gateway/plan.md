# Implementation Plan: F03 Storefront, purchase and gateway

**Branch**: `003-storefront-purchase-gateway` | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/003-storefront-purchase-gateway/spec.md`

## Summary

F03 turns the home into the storefront, adds the single purchase operation `purchaseTicket` (event
row lock, seat count, pending ticket with the price and the simulated gateway answer stored on it),
the ticket status transition module, a gateway worker container that applies due answers, and the
"Meus ingressos" page. The concurrency guarantee is proven by an automated test at the purchase
operation. Decisions are in [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript on Node.js 24 (as F01)

**Primary Dependencies**: TanStack Start 1.170.x, React, Drizzle ORM, `pg`, Zod (shape only). No new dependency

**Storage**: PostgreSQL 17; one migration adding `gateway_outcome` and `gateway_due_at` to `tickets`
([data-model.md](data-model.md))

**Testing**: Vitest integration tests against the gates Postgres: `tests/gateway.test.ts`,
`tests/tickets.test.ts`, `tests/purchases.test.ts`

**Target Platform**: Linux containers under Docker Compose; new service `worker` from the app image

**Project Type**: web application, single full-stack project

**Performance Goals**: 30 simultaneous purchases on one event resolved without overselling; fast card
readable as resolved within 5 s of purchase, slow card within 40 s

**Constraints**: seats enforced by the database under the event row lock (constitution III); status
changes only through the transition module; gateway default mode needs no key; PT-BR texts from
[contracts/interfaces.md](contracts/interfaces.md)

**Scale/Scope**: 1 changed page (`/`), 1 new page, 3 domain modules, 3 server functions, 1 worker
script, 1 Compose service, 1 migration, 3 test files

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Result |
|---|---|---|
| I. Brief is the source of truth | R02, R03, R05 to R09 map to requirements and tests; gateway table and 16-digit rule as in the brief; exact labels and `Ingressos esgotados` | Pass |
| II. Integration over isolation | XC-02 (F01 to F03) and XC-03 (F02 to F03) owned here and checked on the running stack with real purchases; interfaces for F04 and F06 written in `contracts/interfaces.md` | Pass |
| III. Invariants live in one place | One purchase path for both channels under the F02 event row lock; one transition module; occupied seats counted at read time, no counter | Pass |
| IV. Independent evaluation | `contract.md` for an evaluator with empty context; report in `evaluations/` | Pass |
| V. Reproducible harness | Worker added to Compose, started by `up.sh` and stopped by `down.sh` unchanged; concurrency test in the gates, repeated on fresh events; default gateway delays match the brief | Pass |
| VI. Simplicity | No new dependency; no delay environment variable (time is injected in tests, research R9); no event detail page | Pass |

Post-design re-check: no violations.

## Project Structure

### Documentation (this feature)

```text
specs/003-storefront-purchase-gateway/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md
├── contract.md                  # evaluator contract (after grilling)
├── contracts/interfaces.md      # what F03 provides to F04 to F07
├── checklists/requirements.md
├── tasks.md                     # /speckit-tasks
└── evaluations/
```

### Source Code (changes only)

```text
src/
├── db/schema.ts                    # CHANGED: gateway_outcome enum, two ticket columns, partial index
├── domain/
│   ├── gateway.ts                  # NEW: simulateGateway, isValidCardNumber (pure)
│   ├── tickets.server.ts           # NEW: ALLOWED_TRANSITIONS, transitionTickets, resolveDueTickets
│   ├── purchases.server.ts         # NEW: purchaseTicket, listEventsOnSale, listMyTickets, ticket code
│   └── purchases.functions.ts      # NEW: listEventsOnSaleFn, purchaseTicketFn, listMyTicketsFn
├── lib/format.ts                   # CHANGED: ticketStatusLabel
└── routes/
    ├── index.tsx                   # CHANGED: storefront
    └── meus-ingressos.tsx          # NEW: participant tickets page
drizzle/0001_*.sql                  # NEW: generated migration
scripts/worker.ts                   # NEW: poll loop calling resolveDueTickets every 250 ms
compose.yaml                        # CHANGED: service worker
tests/
├── gateway.test.ts                 # NEW
├── tickets.test.ts                 # NEW
└── purchases.test.ts               # NEW: includes the concurrency rounds
```

**Structure Decision**: three domain modules beside `events.server.ts`, one per concern the PRD names
(gateway, status transitions, purchase). `events.server.ts` is not changed: `occupiedSeats` and the
lock pattern are reused.

## Implementation Steps

1. **Schema**: add enum and columns, generate the migration, check `tests/setup.ts` applies it.
2. **Domain, tests first**: `simulateGateway` and `isValidCardNumber`; `transitionTickets` (every
   allowed pair, every illegal pair, stale `from` changes nothing); `resolveDueTickets` with injected
   `now` (not due, due approved, due declined, already cancelled untouched); `purchaseTicket` (each
   error in order, price copy, code format, pending, partner buyer) and the concurrency rounds.
3. **Server functions and pages**: storefront on `/`, purchase with `participantMiddleware` and
   redirect, `/meus-ingressos` with guard and loader.
4. **Worker**: `scripts/worker.ts` and the Compose service; check `up.sh` waits and `down.sh` stops it.
5. **Self-check**: gates, then [quickstart.md](quickstart.md) on the running stack; hand over to the
   independent evaluator with `contract.md`.

## Risks

| Risk | Mitigation |
|---|---|
| Worker poll plus page read pushes a fast card past 5 s | Delays capped at 4.5 s and 39.5 s, poll 250 ms (research R3) |
| App and worker clocks differ | Both containers use the host clock; `gateway_due_at` is written and compared with app time |
| Unique code collision aborts the transaction | Retry the whole purchase transaction up to 3 times (research R2) |
| `pg` pool too small to create real contention | Default pool of 10 still runs 10 transactions at once on the lock; assertions count results, not timing |
| F06 cancels while the worker resolves the same ticket | Conditional update `status = 'pending'` re-checked after the row lock (research R4) |

## Decisions confirmed in the grilling session (2026-12-07)

1. The gateway answer is drawn at purchase and stored on the ticket; a separate `worker` container
   applies due answers every 250 ms (research R3, R4).
2. No environment variable for gateway delays: the brief only allows it ("Dicas finais"); tests
   inject `now` and `random`. The PRD stack note is updated to match.
3. Purchase is inline on the storefront `/` (card field and `Comprar` per event); no event detail
   page.
4. Delay windows keep a 0.5 s margin: 2.0 to 4.5 s and 30.0 to 39.5 s.
5. Organizers cannot buy: no purchase option for them, and `purchaseTicketFn` attaches
   `participantMiddleware`.
6. Gates run 5 rounds of 30 concurrent purchases on fresh events of capacity 5, plus rounds of
   purchases racing a capacity reduction (the proof deferred from F02).
7. The contract includes a worker restart item: slow-card purchase, `docker compose restart worker`,
   ticket resolved by 40 s (FR-015).

## Complexity Tracking

No violations to justify.
