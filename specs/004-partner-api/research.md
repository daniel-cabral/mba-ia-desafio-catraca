# Research: F04 Partner API

Decisions for F04. Stack and base APIs come from [F01 research](../001-foundation/research.md); the
purchase operation, `listEventsOnSale` and the ticket model come from
[F03 interfaces](../003-storefront-purchase-gateway/contracts/interfaces.md).

## R1. Thin routes over one partner module

- **Decision**: one new module `src/domain/partner.server.ts` holds the whole API behavior as three
  functions that take a `Request` (plus the path param) and return a `Response`:
  `handleListEvents`, `handlePurchase`, `handleGetTicket`. Each starts with `authenticatePartner`.
  The three route files under `src/routes/api/partner/` only forward `request` and `params`.
- **Rationale**: tests drive the exact `Request` to `Response` path the server uses (status, body,
  header handling) without a running server; the route files stay one line per handler. Keeping all
  F04 code in new files avoids merge conflicts with F05 to F07, which run in parallel.
- **Alternatives**: logic inline in route files (not importable by tests without the router);
  server middleware for the key (TanStack request middleware works, but a single function call is
  simpler and keeps the `401` body in one place).

## R2. Key check

- **Decision**: `authenticatePartner(request)` reads `X-Api-Key`; empty or missing is unauthorized;
  otherwise one `select 1 from partner_keys where key = $1`. Answer `401 {"error":"unauthorized"}`
  before reading the body or the path param.
- **Rationale**: the brief fixes the check order (key first). The `unique` index on `partner_keys.key`
  makes the lookup one index probe.
- **Alternatives**: constant-time compare against a key loaded at startup (the key lives in the
  database per F01, and timing attacks on a seeded local test key are out of scope).

## R3. Body validation and error order (R02, R07)

- **Decision**: `request.json()` inside `try`; failure is `422`. The parsed body must be an object
  with `buyerEmail` and `cardNumber` both of type string, else `422`. Then `purchaseTicket({ eventId,
  cardNumber, buyer: { channel: 'partner', email: buyerEmail } })`, which already checks card digits
  and e-mail format first (`invalid_request`), then `event_not_available`, then `sold_out`. Mapping:
  `invalid_request` 422, `event_not_available` 404, `sold_out` 409, success 202.
- **Rationale**: the F03 operation already follows the brief's order, so F04 adds only the shape
  check the operation cannot do (non-JSON, missing or non-string fields). An event id with no valid
  format simply finds no event: `404`.
- **Alternatives**: a Zod schema for the body (a Zod dependency exists, but two `typeof` checks are
  shorter and the format rules must stay in `purchaseTicket` to avoid duplication, constitution
  III).

## R4. Listing format (R02, R05)

- **Decision**: map `listEventsOnSale()` to `{ id, name, startsAt, priceCents, availableSeats }`.
  `startsAt` is formatted in `America/Sao_Paulo` as `YYYY-MM-DDTHH:mm:ss-03:00` by a new
  `toIsoWithOffset(date)` in `src/lib/format.ts`.
- **Rationale**: the brief's example uses `-03:00`; Brazil has had no daylight saving time since
  2019, so the offset is fixed. Showing the organizer's local time matches the storefront.
- **Alternatives**: `Date.toISOString()` (UTC with `Z`; valid ISO 8601 but differs from the example
  and from the time the organizer typed).

## R5. Ticket read

- **Decision**: `handleGetTicket` selects `id, code, event_id, status, checked_in_at` by id and
  answers `{ ticketId, code, eventId, status, checkedIn: checked_in_at !== null }`; no row is
  `404 ticket_not_found`. Any channel, no ownership check (the brief gives the partner every ticket).
- **Rationale**: F05 sets `checked_in_at` (F03 interfaces); reading it here makes `checkedIn` follow
  check-in with no F05 change.

## R6. Concurrency proof in the gates (R07)

- **Decision**: `tests/partner.test.ts` fires 30 `handlePurchase` calls with `Promise.all` on a new
  event of capacity 5, counts `202` and `409`, and repeats on 3 new events. The real-socket proof is
  `./scripts/load.sh` and the evaluator's flow step 15.
- **Rationale**: the handler is the full path below the HTTP server (key, body, purchase, mapping);
  starting the built server inside the gates container would need a build step and a port, and the
  F03 tests already prove the lock at the operation level (5 rounds).
- **Alternatives**: start `.output/server/index.mjs` from the test (slow, needs `vite build` in the
  gates).

## R7. Load script

- **Decision**: `scripts/load.sh` (bash, host) runs
  `docker compose run --rm --no-deps -e LOAD_BASE_URL=http://app:3000 app npx tsx scripts/load.ts`
  on the running stack's network. `scripts/load.ts` creates its events directly with the domain
  (`createEvent` and `publishEvent` as seeded organizer A), then fires purchases with `fetch` over
  HTTP to the app container and polls `GET /api/partner/tickets/{id}`. It prints one line per round
  and per event and exits 1 on the first failed check.
- **Rationale**: the host has only Docker, Git and bash (constitution); `curl | xargs` can fire the
  burst but cannot time each ticket's confirmation within 5 s of its own purchase. Running inside the
  app image reuses Node, `tsx` and the domain code. Creating events through the domain avoids
  scripting a login.
- **Alternatives**: a k6 or autocannon container (a new tool for one script); bash with `curl` and
  `xargs` (no per-ticket timing); creating events through the organizer UI (needs session cookies).
- **Timing detail**: spread fires 500 purchases at once (`Promise.all`), records each `202` time,
  and polls every pending ticket every 250 ms until confirmed; a ticket confirmed more than 5000 ms
  after its own `202` fails the check. The script ends with a 60 s overall limit.
- **Connections**: Node's `fetch` (undici) opens enough sockets for 200 or 500 concurrent requests to
  one origin by default; the app's `pg` pool (default 10) queues the rest, which is what the burst
  measures.
