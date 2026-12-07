# Research: F03 Storefront, purchase and gateway

Decisions for F03. Stack and base APIs come from [F01 research](../001-foundation/research.md); the
event rules, the seat lock and the ownership guard come from
[F02 interfaces](../002-organizer-events/contracts/interfaces.md).

## R1. One purchase operation, seat lock in the database (R05, R06, R07)

- **Decision**: `purchaseTicket` in `src/domain/purchases.server.ts` is the only code that creates a
  ticket. Order of checks: input (`invalid_request`), then inside one transaction
  `select ... from events where id = $1 for update`; event missing or not `published`
  (`event_not_available`); `occupiedSeats(tx, eventId) >= capacity` (`sold_out`); insert the ticket
  as `pending` with the locked row's `price_cents`. The order matches the partner API error order of
  the brief, so F04 only maps results to HTTP.
- **Rationale**: constitution III requires the database to enforce seats inside the purchase
  transaction. The event row lock is the same mutex F02's `updateEvent` takes, so a capacity edit and
  a purchase serialize (spec US5 scenario 3). Under READ COMMITTED, the count runs after the lock is
  granted, so it sees every ticket committed by the previous holder.
- **Alternatives**: conditional `insert ... select ... where count < capacity` without lock (two
  concurrent statements can both see the old count); a `seats_taken` counter column (a parallel
  counter the dashboard rules forbid, and declines would have to decrement it); `SERIALIZABLE` with
  retries (retry loops under a 200-request burst, more moving parts).

## R2. Ticket code (R09)

- **Decision**: 8 characters from `A-Z0-9`, drawn with `crypto.randomInt`. The existing unique
  constraint on `tickets.code` is the guarantee; on a unique violation the whole purchase transaction
  is retried, up to 3 attempts.
- **Rationale**: matches the brief example (`K7Q2M9XA`); 36^8 (about 2.8 x 10^12) makes a collision
  practically absent, and the retry covers it without a pre-check query.
- **Alternatives**: sequential or id-derived codes (guessable); longer codes (unlike the brief
  example, harder to type at check-in).

## R3. Simulated gateway: decided at purchase, applied by a worker (R08)

- **Decision**: a pure function `simulateGateway(cardNumber, random)` returns the outcome
  (`approved` or `declined`) and the delay from the card's last four digits. `purchaseTicket` stores
  `gateway_outcome` and `gateway_due_at = now + delay` on the ticket; the card number itself is not
  stored. Delays are drawn uniformly from 2000 to 4500 ms (fast cards) and 30000 to 39500 ms (slow
  cards).
- **Rationale**: the answer survives restarts (it is data, not a timer; spec FR-015) and needs no
  external process. The windows leave 500 ms for the worker's poll and the page read, so a fast card
  is readable as resolved by 5 s and a slow one by 40 s (AC-F03-3), never earlier than 2 s or 30 s.
- **Alternatives**: `setTimeout` in the app process (lost on restart, runs in every app replica);
  a separate fake gateway HTTP service with callbacks (one more container and an endpoint to secure,
  no gain for the brief).

## R4. Gateway worker

- **Decision**: `scripts/worker.ts` loops every 250 ms calling `resolveDueTickets(now)`, which runs
  two set-based conditional updates through the transition module: pending to confirmed for due
  tickets with outcome `approved`, pending to declined for due tickets with outcome `declined`. A
  Compose service `worker` runs it from the same image (`npx tsx scripts/worker.ts`), after `setup`
  completes, with `restart: unless-stopped`. It stops with `./scripts/down.sh` like every other
  service.
- **Rationale**: one statement per outcome resolves any number of due tickets (the load scenario of
  AC-F04-7 resolves up to 200 within the window). The `where status = 'pending'` condition makes it
  idempotent and safe under F06's cancellation: Postgres re-checks the condition after waiting on a
  row lock, so a ticket cancelled meanwhile is skipped (R11, AC-F03-8).
- **Alternatives**: worker inside the app process (couples the web server lifecycle and doubles with
  replicas; the PRD fixes a second container); `LISTEN/NOTIFY` (still needs the delay, polling is
  enough).

## R5. Status transition module (R08, R11)

- **Decision**: `src/domain/tickets.server.ts` holds the allowed transitions: `pending` to
  `confirmed`, `declined` or `cancelled`; `confirmed` to `refunded`. `transitionTickets(tx, from, to,
  where)` throws on any other pair and runs `update tickets set status = to where status = from and
  <where>`, returning the changed ids. It is the only writer of `tickets.status` after the insert.
- **Rationale**: constitution III. Terminal states have no outgoing pair, so no caller can move them;
  the `status = from` condition makes a stale caller (late gateway answer) change nothing.
- **Alternatives**: a database trigger rejecting transitions (harder to test and to read; the
  conditional update already gives the guarantee for every writer that uses the module).

## R6. Storefront and purchase pages

- **Decision**: the home `/` becomes the storefront: list of events on sale (name, start, location,
  price, available seats). For each event with seats, a participant sees a card number field and a
  `Comprar` button; a visitor sees `Entre para comprar` linking to `/entrar?redirect=/`; an organizer
  sees no purchase option. An event with zero seats shows `Ingressos esgotados` instead. A successful
  purchase goes to `/meus-ingressos`; a refused one shows the message on the storefront and reloads
  the list.
- **Rationale**: fewest pages; the evaluator buys from the storefront and checks "Meus ingressos".
- **Alternatives**: an event detail page (one more route, nothing in the brief needs it).

## R7. "Meus ingressos"

- **Decision**: `/meus-ingressos` (the link F01 already shows), guarded in `beforeLoad` (visitor to
  `/entrar`, organizer to `/`), loader calls `listMyTicketsFn` with `participantMiddleware`. Rows:
  event name, status label, code; newest first. Query filters by `participant_id`.
- **Rationale**: same guard pattern as `_organizer`; the server function is the real barrier
  (AGENTS.md consumer rule).

## R8. Concurrency proof (R07, constitution V)

- **Decision**: `tests/purchases.test.ts` fires 30 `purchaseTicket` calls with `Promise.all` on a
  fresh event of capacity 5, asserts 5 `ok` and 25 `sold_out` and at most 5 occupied seats, and
  repeats it in 5 rounds on new events. A second test races purchases against `updateEvent` lowering
  capacity and asserts occupied never ends above capacity, in several rounds. The `pg` pool (10
  connections by default) gives real parallel transactions contending on the lock.
- **Rationale**: proves the guarantee at the single purchase path both channels use; the HTTP burst
  is F04's (AC-F04-5).

## R9. Testing the gateway timing

- **Decision**: `simulateGateway` is tested as a pure function with injected `random` (bounds 0 and
  near 1 for each final); `resolveDueTickets(now)` is tested with an injected `now`. No environment
  variable shortens delays.
- **Rationale**: tests never wait real seconds, so the configurable delay the PRD allows is not
  needed (constitution VI). The real windows are checked by the evaluator on the running stack.
