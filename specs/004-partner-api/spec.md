# Feature Specification: F04 Partner API

**Feature Branch**: `004-partner-api`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "F04 Partner API (docs/prd.md, seção F04; requisitos R02, R05, R06,
R07)" (feature F04 of [`docs/prd.md`](../../docs/prd.md))

**PRD criteria owned by this feature**: AC-F04-1 to AC-F04-7, XC-04, XC-05, XC-06.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Partner is authenticated by its key (Priority: P1)

An external partner system calls the API with the `X-Api-Key` header holding the partner key
documented in the README. Any call without the header, or with a value that is not a valid partner
key, is refused before anything else is checked.

**Why this priority**: every other route depends on it, and the brief fixes the exact answer.

**Independent Test**: call each of the three routes without the header and with a wrong key; each
answers `401` with `{"error":"unauthorized"}`. With the seeded key, each answers normally.

**Acceptance Scenarios**:

1. **Given** any of the three routes, **When** it is called without `X-Api-Key`, **Then** it answers
   `401` with body `{"error":"unauthorized"}`.
2. **Given** any of the three routes, **When** it is called with a key that is not a partner key,
   **Then** it answers `401` with body `{"error":"unauthorized"}`.
3. **Given** a purchase call with a wrong key and an invalid body, **When** it is sent, **Then** the
   answer is `401`, not `422` (the key is checked first).
4. **Given** the seeded partner key, **When** any route is called, **Then** it is not refused as
   unauthorized (XC-04).

---

### User Story 2 - Partner lists the events on sale (Priority: P1)

The partner asks for the events on sale and gets, for each one, exactly `id`, `name`, `startsAt`,
`priceCents` and `availableSeats`, so it can show them in its own channel (R02, R05).

**Why this priority**: the partner needs an event id before it can buy.

**Independent Test**: with a draft, a published and a cancelled event, list events with the seeded
key; only the published one appears, with the five fields in the brief's format.

**Acceptance Scenarios**:

1. **Given** a draft event and a published event, **When** the partner lists events, **Then** only the
   published one appears (R02).
2. **Given** a published event that is cancelled, **When** the partner lists events, **Then** it does
   not appear (R02).
3. **Given** an event at R$ 100,00 with capacity 2 and no tickets, **When** it is listed, **Then**
   `priceCents` is `10000` and `availableSeats` is `2`, `id` is a string and `startsAt` is ISO 8601
   with an offset (e.g. `2026-12-05T21:00:00-03:00`).
4. **Given** each listed item, **When** its fields are inspected, **Then** it has exactly the five
   fields and no other.
5. **Given** an event published in the organizer area whose price and capacity are then edited,
   **When** it is listed, **Then** the new price and the new available seats are shown (XC-05).
6. **Given** no event on sale, **When** the partner lists events, **Then** the answer is `200` with an
   empty list.

---

### User Story 3 - Partner buys one ticket (Priority: P1)

The partner buys one ticket for an event on sale, giving the buyer's e-mail and a 16-digit card
number. The answer comes at once with the ticket id, its code and status `pending`; the payment is
resolved later by the same simulated gateway as the storefront (R06).

**Why this priority**: selling is the reason the API exists.

**Independent Test**: buy with card `4000000000000001`; the answer is `202` with `ticketId`, `code`
and `status: "pending"`, and the event's available seats drop by one.

**Acceptance Scenarios**:

1. **Given** an event on sale with seats, **When** the partner sends a valid purchase, **Then** the
   answer is `202` with `ticketId`, `code` and `status: "pending"`, without waiting for the gateway
   (R06).
2. **Given** a body missing `buyerEmail` or `cardNumber`, with a malformed e-mail, with a card number
   that is not exactly 16 digits, or that is not valid JSON, **When** it is sent, **Then** the answer
   is `422` with `{"error":"invalid_request"}`, even when the event does not exist, and no ticket is
   created.
3. **Given** a valid body, **When** the event does not exist, is a draft or is cancelled, **Then** the
   answer is `404` with `{"error":"event_not_available"}` and no ticket is created (R02).
4. **Given** a valid body and an event on sale with no seat, **When** it is sent, **Then** the answer
   is `409` with `{"error":"sold_out"}` and no ticket is created (R07).
5. **Given** a ticket bought by the partner, **When** its buyer is inspected, **Then** it is linked to
   no participant account and does not appear in any participant's "Meus ingressos" (R06).
6. **Given** an event with capacity 2, **When** one ticket is bought on the storefront and one through
   the API, **Then** the listing shows `availableSeats` 0, the next API purchase answers `409`, and
   the storefront shows `Ingressos esgotados` (XC-06).
7. **Given** an API purchase with card final `0002`, **When** the gateway declines it, **Then** the
   seat is freed and the listing shows one more available seat (XC-06).

---

### User Story 4 - Partner checks a ticket (Priority: P1)

The partner asks for one ticket by id, from either sales channel, and gets `ticketId`, `code`,
`eventId`, `status` and `checkedIn`.

**Why this priority**: the evaluator flow checks every status change through this route.

**Independent Test**: buy through the API and read the ticket: `pending`, then `confirmed` within
5 seconds with card `0001`; read a storefront ticket by id; read an unknown id and get `404`.

**Acceptance Scenarios**:

1. **Given** an existing ticket, **When** the partner reads it, **Then** the answer is `200` with
   exactly `ticketId`, `code`, `eventId`, `status` and `checkedIn`.
2. **Given** a ticket, **When** it is read, **Then** `status` is one of `pending`, `confirmed`,
   `declined`, `cancelled`, `refunded`, and `checkedIn` is a boolean.
3. **Given** a ticket bought on the storefront, **When** the partner reads it by id, **Then** it is
   returned like an API ticket (XC-06).
4. **Given** an id that matches no ticket, **When** it is read, **Then** the answer is `404` with
   `{"error":"ticket_not_found"}`.

---

### User Story 5 - Seats never oversold over HTTP (Priority: P1)

Many purchases arrive at the same time over HTTP. Exactly as many succeed as there are seats; the
rest are refused as sold out (R07).

**Why this priority**: the evaluator fires this burst (flow step 15) and the brief makes it a hard
criterion.

**Independent Test**: on a new event of capacity 5, fire 30 simultaneous HTTP purchases; exactly 5
answer `202` and 25 answer `409`; repeat on a second new event. Within 10 s the 5 tickets of each
event are confirmed.

**Acceptance Scenarios**:

1. **Given** a new event of capacity 5, **When** 30 purchases are fired at once over HTTP, **Then**
   exactly 5 answers are `202` and 25 are `409 sold_out`, in each of two rounds on new events (R07).
2. **Given** those 5 tickets bought with card `0001`, **When** 10 seconds have passed, **Then** all 5
   read as `confirmed` (R08).

---

### User Story 6 - Load test beyond the evaluator flow (Priority: P2)

A maintainer runs `./scripts/load.sh` against the running stack and gets a pass or fail answer for
two scenarios heavier than the evaluator's burst (R05, R07, R08).

**Why this priority**: gives evidence that the guarantee holds at higher load; it is not part of the
gates.

**Independent Test**: with the stack up, run `./scripts/load.sh`; it exits 0 and prints the result of
each scenario; on a stack that oversells it would exit non-zero.

**Acceptance Scenarios**:

1. **Given** the stack is up, **When** the burst scenario runs (5 rounds, each on a new event of
   capacity 5 with 200 simultaneous purchases), **Then** each round has exactly 5 answers `202` and
   195 answers `409`, and no `5xx`, timeout or dropped connection.
2. **Given** the stack is up, **When** the spread scenario runs (10 new events of capacity 20, 50
   purchases each at the same time with card `0001`, 500 in total), **Then** each event sells exactly
   20, and each of the 200 tickets reads as `confirmed` within 5 s of its own purchase.
3. **Given** either scenario fails, **When** the script ends, **Then** it exits non-zero and says
   which check failed.

---

### Edge Cases

- `X-Api-Key` present but empty is treated as missing: `401`.
- Extra fields in the purchase body are ignored; the two required fields must still be valid.
- A `cardNumber` sent as a JSON number instead of a string is invalid: `422`.
- A body that is not JSON, or no body at all, is `422 invalid_request`.
- A purchase on an event whose id has no valid format answers `404 event_not_available` (not `422`),
  because the event id is not part of the body.
- A ticket id with no valid format answers `404 ticket_not_found`.
- The same buyer e-mail may buy several tickets for the same event.
- An event past its start time but still published stays on sale (same as F03).
- Routes under `/api/partner` never answer with an HTML page, including on errors.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Every route under `/api/partner` MUST require the `X-Api-Key` header matching a stored
  partner key, checked before anything else; otherwise it MUST answer `401` with
  `{"error":"unauthorized"}`.
- **FR-002**: `GET /api/partner/events` MUST answer `200` with a JSON array of the events that are
  published and not cancelled, each with exactly `id` (string), `name`, `startsAt` (ISO 8601 with
  offset), `priceCents` (integer cents) and `availableSeats` (per R05) (R02, R05).
- **FR-003**: `POST /api/partner/events/{eventId}/purchases` MUST validate, in this order after the
  key: body (`buyerEmail` well-formed e-mail string, `cardNumber` string of exactly 16 digits),
  answering `422 invalid_request`; event exists, is published and not cancelled, answering
  `404 event_not_available`; a seat is available, answering `409 sold_out` (R02, R07).
- **FR-004**: A successful purchase MUST answer `202` with `ticketId`, `code` and
  `status: "pending"`, without waiting for the gateway (R06).
- **FR-005**: API purchases MUST go through the same purchase operation as the storefront, so they
  share seats, the price-at-purchase rule, ticket codes and the simulated gateway (R05, R06, R07,
  R08). The API MUST NOT create tickets by any other path.
- **FR-006**: API purchases MUST NOT be linked to any participant account; the buyer e-mail is
  recorded with the ticket (R06).
- **FR-007**: `GET /api/partner/tickets/{ticketId}` MUST answer `200` with exactly `ticketId`,
  `code`, `eventId`, `status` and `checkedIn` for a ticket of any sales channel, and `404` with
  `{"error":"ticket_not_found"}` for an unknown id.
- **FR-008**: Every error body MUST be exactly `{"error":"<code>"}` and every answer MUST be JSON.
- **FR-009**: Status values MUST be the brief's English names: `pending`, `confirmed`, `declined`,
  `cancelled`, `refunded`.
- **FR-010**: An automated test in the gates MUST fire 30 simultaneous purchase requests through the
  API request handler at a new event of capacity 5 and check exactly 5 `202` and 25 `409`, in at
  least two rounds on new events (R07; constitution principle V). The real-network proof is the load
  script (FR-011) and the evaluator's burst.
- **FR-011**: `./scripts/load.sh` MUST run the burst and spread scenarios of AC-F04-7 over HTTP
  against the running stack and exit 0 only if both hold. It MUST NOT be part of the gates.
- **FR-012**: The partner API address and the seeded partner key MUST be documented in the README.

### Key Entities

- **Partner key** (from F01): secret value that authenticates the partner; seeded, documented in the
  README.
- **Event** (from F02): only events on sale are listed or purchasable.
- **Ticket** (from F03): created by the shared purchase operation with channel `partner`, buyer
  e-mail and no participant account; read by id from any channel.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of calls without a valid key, on all three routes, answer `401 unauthorized`.
- **SC-002**: Every field, status code and error code of the three routes matches the brief's fixed
  contract in 100% of the evaluator flow calls (steps 2, 4, 6, 7, 8, 11, 12, 13, 15, 16).
- **SC-003**: In every round of 30 simultaneous HTTP purchases on a new event of capacity 5, exactly 5
  succeed and 25 are refused; occupied seats exceed capacity 0 times.
- **SC-004**: Under the burst scenario (200 simultaneous purchases per round), 0 server errors,
  timeouts or dropped connections.
- **SC-005**: Under the spread scenario, 100% of the 200 sold tickets read as confirmed within 5 s of
  their own purchase.
- **SC-006**: 0 API tickets appear in any participant's "Meus ingressos".

## Technical Decisions

Summary; reasons and alternatives are in [research.md](research.md), structure, steps and the
decisions confirmed by the user in [plan.md](plan.md).

- **Routes**: three thin route files under `src/routes/api/partner/`; all behavior in
  `src/domain/partner.server.ts` as `Request` to `Response` functions, each starting with
  `authenticatePartner` (research R1).
- **Key check**: `X-Api-Key` looked up in `partner_keys`; empty, missing or unknown answers
  `401 {"error":"unauthorized"}` before the body or the path param is read (R2).
- **Errors**: non-JSON body or non-string `buyerEmail` or `cardNumber` is `422`; card and e-mail
  format, availability and seats are decided by `purchaseTicket`, mapped to `422`, `404`, `409`,
  success `202`; no Zod schema, so the rules stay in one place (R3).
- **Listing**: `listEventsOnSale()` mapped to the five brief fields; `startsAt` with the fixed
  `-03:00` offset through `toIsoWithOffset` (R4).
- **Ticket read**: `{ ticketId, code, eventId, status, checkedIn }` for any channel; no row is
  `404 ticket_not_found` (R5).
- **Concurrency proof**: the gates fire 30 concurrent `handlePurchase` calls on events of capacity 5
  (3 rounds); the real-socket proof is `./scripts/load.sh` (R6).
- **Load script**: `scripts/load.sh` runs `scripts/load.ts` inside the app image on the stack
  network, creating events through the domain; burst of 200 and spread of 500, each ticket
  confirmed within 5 s of its own `202` (R7).
- **Isolation**: new files only, no schema change, no new dependency, so F05 to F07 run in parallel
  ([plan.md](plan.md), Structure Decision).
- **Interfaces provided to later features**: [contracts/interfaces.md](contracts/interfaces.md).

## Assumptions

- Product behavior comes from `ENUNCIADO.md`; feature boundaries come from `docs/prd.md`.
- F01 already stores the partner key and F03 already provides the shared purchase operation,
  `availableSeats`, ticket codes, the `partner` channel with buyer e-mail and the gateway worker;
  this feature adds no schema change.
- One partner key is enough (the seed creates one); key management screens are out of scope.
- E-mail format check is the same one the shared purchase operation already applies.
- The load script runs on the host with only Docker, Git and bash available, against
  `http://localhost:3000`.
- No UI preview step: this feature has no screens.
