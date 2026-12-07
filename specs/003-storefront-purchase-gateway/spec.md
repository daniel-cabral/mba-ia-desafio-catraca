# Feature Specification: F03 Storefront, purchase and gateway

**Feature Branch**: `003-storefront-purchase-gateway`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "F03" (feature F03 of [`docs/prd.md`](../../docs/prd.md): Storefront,
purchase and gateway)

**PRD criteria owned by this feature**: AC-F03-1 to AC-F03-8, XC-02, XC-03.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Visitor browses the storefront (Priority: P1)

Anyone, logged in or not, opens the storefront and sees the events on sale: published and not
cancelled. Each event shows name, start date and time, location, price and available seats. An
event with no seat left shows `Ingressos esgotados` instead of the purchase option (R02, R05, R07).

**Why this priority**: nothing can be bought until events on sale are visible.

**Independent Test**: with one draft, one published and one cancelled event in the data, open the
storefront logged out and check only the published one is listed, with its seats.

**Acceptance Scenarios**:

1. **Given** a draft event and a published event, **When** a visitor opens the storefront, **Then**
   only the published event is listed (R02).
2. **Given** a published event later set to cancelled, **When** the storefront is opened, **Then** the
   event is not listed (R02).
3. **Given** a published event with capacity 2 and one pending ticket, **When** the storefront is
   opened, **Then** it shows 1 available seat (R05).
4. **Given** a published event whose seats are all occupied, **When** the storefront is opened,
   **Then** the event shows `Ingressos esgotados` in place of the purchase option (R07).

---

### User Story 2 - Participant buys one ticket (Priority: P1)

A logged-in participant chooses an event on sale, enters a 16-digit card number and buys one ticket.
The answer comes right away: the ticket exists as pending and already holds a seat, without waiting
for the payment answer (R05, R06).

**Why this priority**: the purchase is the core of the product and the only path every later
feature (partner API, check-in, cancellation, dashboard) builds on.

**Independent Test**: as a participant, buy a ticket with card `4000000000000001`; the response is
immediate, the ticket shows as `pendente` and the event's available seats drop by one.

**Acceptance Scenarios**:

1. **Given** a logged-in participant and an event with seats, **When** they buy with a 16-digit card,
   **Then** one ticket is created as pending, the event has one seat fewer, and the answer arrives
   without waiting for the payment result (R05, R06).
2. **Given** the purchase form, **When** the card number does not have exactly 16 digits, **Then** the
   purchase is rejected with a message and no ticket is created (gateway rule of the brief).
3. **Given** an event with no seat left, **When** the participant tries to buy, **Then** the purchase
   is refused, no ticket is created and the storefront shows `Ingressos esgotados` (R07).
4. **Given** a visitor (not logged in), **When** they try to buy, **Then** they are asked to log in
   and no ticket is created.
5. **Given** an event that is draft or cancelled, **When** a purchase is attempted on it by any means,
   **Then** it is refused and no ticket is created (R02).
6. **Given** a price change made by the organizer after some purchases, **When** a new purchase is
   made, **Then** the new ticket records the new price and earlier tickets keep the price they were
   bought at (R03).

---

### User Story 3 - Payment answer updates the ticket (Priority: P1)

The simulated payment gateway answers according to the card's final four digits. Approval makes
the ticket confirmed; decline makes it declined and frees its seat (R08).

**Why this priority**: without it tickets stay pending forever and seats are never freed.

**Independent Test**: buy with each card final (`0001`, `0002`, `0003`, `0004`, another) and reload
until the status changes, timing it from the purchase.

**Acceptance Scenarios**:

1. **Given** a purchase with card final `0001`, **When** 5 seconds have passed, **Then** the ticket is
   confirmed, and it was not confirmed before 2 seconds (R08).
2. **Given** a purchase with card final `0002`, or any final other than `0001` to `0004`, **When** 5
   seconds have passed, **Then** the ticket is declined and its seat is available again (R08).
3. **Given** a purchase with card final `0003`, **When** the status is read before 30 seconds,
   **Then** it is still pending; **when** read at 40 seconds, **Then** it is confirmed (R08).
4. **Given** a purchase with card final `0004`, **When** read before 30 seconds, **Then** it is still
   pending and still holds its seat; **when** read at 40 seconds, **Then** it is declined and the
   seat is free (R05, R08).
5. **Given** a ticket that is already declined, cancelled or refunded, **When** any later status
   change is attempted, including a late payment answer, **Then** it is rejected and the status is
   unchanged (R08, R11).
6. **Given** pending tickets awaiting a payment answer, **When** the product is restarted, **Then**
   every one of them still receives its answer and ends confirmed or declined.

---

### User Story 4 - "Meus ingressos" (Priority: P2)

A logged-in participant opens "Meus ingressos" and sees, for every ticket they bought, the event, the
status label and the ticket code. Reloading the page shows status changes (R09).

**Why this priority**: it is how the participant gets the code used at check-in, and how the
evaluator watches a ticket go from pending to confirmed.

**Independent Test**: two participants each buy a ticket; each sees only their own ticket, with
event, label and code; after the payment answer, a reload shows the new label.

**Acceptance Scenarios**:

1. **Given** a participant who bought tickets, **When** they open "Meus ingressos", **Then** each
   ticket shows the event name, the status label and the code (R09).
2. **Given** two participants with tickets, **When** each opens "Meus ingressos", **Then** neither sees
   the other's tickets (R09).
3. **Given** a pending ticket, **When** the payment is approved and the page is reloaded, **Then** the
   label changes from `pendente` to `confirmado` (R08, R09).
4. **Given** tickets in every status, **When** the page is shown, **Then** the labels are `pendente`,
   `confirmado`, `recusado`, `cancelado` and `estornado`.
5. **Given** an account just created through sign-up, **When** it buys a ticket, **Then** the ticket
   appears in that account's "Meus ingressos" only (XC-02).

---

### User Story 5 - Seats never oversold, even under concurrent purchases (Priority: P1)

When many purchases arrive at the same moment for the last seats, exactly as many succeed as there
are seats; occupied seats never exceed capacity. The same holds when a purchase and a capacity
reduction by the organizer happen at the same moment (R03, R05, R07).

**Why this priority**: overselling (100 seats, 112 tickets) is the failure the brief names; the
partner API (F04) and the evaluator's 30-purchase burst depend on this guarantee.

**Independent Test**: an automated test fires 30 simultaneous purchases at a fresh event of capacity
5, checks exactly 5 succeed and 25 are refused as sold out, and repeats on new events.

**Acceptance Scenarios**:

1. **Given** a fresh event of capacity 5, **When** 30 purchases arrive at the same moment, **Then**
   exactly 5 tickets are created and 25 purchases are refused as sold out (R07).
2. **Given** the scenario above, **When** it is repeated on several fresh events, **Then** every round
   gives the same result.
3. **Given** an event with seats left, **When** a purchase and a capacity reduction by the owner happen
   at the same moment, **Then** occupied seats never end above capacity (R03, R05; deferred from F02).
4. **Given** an event with 2 occupied seats (one pending, one confirmed), **When** the owner tries to
   lower capacity to 1, **Then** it is rejected; raising it is accepted (R03, XC-03).

### Edge Cases

- A card number with spaces or dashes, letters, or 15 or 17 digits is rejected before any ticket is
  created.
- A declined ticket frees its seat at the moment it becomes declined; a pending ticket keeps holding
  its seat until then, even for the 30 to 40 second cards.
- The same participant may buy several tickets for the same event, one per purchase; each is a
  separate ticket with its own code.
- Two tickets never share a code, across all events and both sales channels.
- An organizer is not a participant: the organizer area offers no purchase, and an organizer session
  cannot buy on the storefront.
- An event whose start time has passed but is still published stays on sale; the brief restricts
  sales only by state and seats.
- An event with no tickets shows all of its capacity as available.
- Storefront with no event on sale shows an empty-state message.
- "Meus ingressos" with no ticket shows an empty-state message.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The storefront MUST be reachable without login and MUST list only events that are
  published and not cancelled, each with name, start date and time, location, price and available
  seats (R02, R05).
- **FR-002**: Available seats MUST equal capacity minus occupied seats (pending plus confirmed
  tickets), and zero for a cancelled event (R05).
- **FR-003**: A logged-in participant MUST be able to buy one ticket per purchase for an event on sale
  by entering a card number. Visitors MUST be asked to log in; organizers MUST NOT be able to buy.
- **FR-004**: A card number that is not exactly 16 digits MUST be rejected before any ticket is
  created.
- **FR-005**: A purchase on an event that is not on sale (missing, draft or cancelled) MUST be refused
  and create nothing (R02).
- **FR-006**: A purchase with no seat available MUST be refused; the storefront MUST then show
  `Ingressos esgotados`, and MUST show it in place of the purchase option for any event with zero
  available seats (R07).
- **FR-007**: A successful purchase MUST create one ticket in the pending state that holds a seat at
  once, and MUST answer without waiting for the payment result (R05, R06).
- **FR-008**: Occupied seats MUST never exceed capacity, including under simultaneous purchases and
  when a purchase coincides with a capacity reduction (R03, R05, R07).
- **FR-009**: There MUST be one purchase operation that every sales channel uses (storefront here,
  partner API in F04), carrying the buyer account when there is one and none for partner purchases.
  It MUST report its outcome as one of: created, invalid request, event not available, sold out.
- **FR-010**: Each ticket MUST get a unique code, usable at check-in (R09).
- **FR-011**: Each ticket MUST record the event price at the moment of purchase; later price changes
  MUST NOT alter it (R03).
- **FR-012**: The simulated gateway MUST answer according to the card's last four digits: `0001`
  approved and `0002` declined in 2 to 5 seconds, `0003` approved and `0004` declined in 30 to 40
  seconds, any other final declined in 2 to 5 seconds. The windows are measured from the purchase to
  the moment the new status is readable. The product MUST run in this mode by default with no
  payment key, and the delays MUST NOT be configurable.
- **FR-013**: An approval MUST make the ticket confirmed; a decline MUST make it declined and free its
  seat (R08).
- **FR-014**: Every ticket status change MUST go through one place that allows only these
  transitions: pending to confirmed, pending to declined, pending to cancelled and confirmed to
  refunded. `declined`, `cancelled` and `refunded` MUST be terminal, and a payment answer for a
  ticket that is no longer pending MUST change nothing (R08, R11).
- **FR-015**: Pending tickets MUST receive their payment answer even if the product restarts while
  they wait.
- **FR-016**: "Meus ingressos" MUST be available only to logged-in participants and MUST show, for
  each ticket the participant bought and only those, the event name, the status label and the code
  (R09).
- **FR-017**: Status labels in the interface MUST be `pendente`, `confirmado`, `recusado`,
  `cancelado` and `estornado`; checked-in is not a status.
- **FR-018**: Interface text MUST be in Brazilian Portuguese; dates and prices are shown as in F02
  (Brasília time, `R$ 49,90`).
- **FR-019**: An automated test in the gates MUST fire 30 simultaneous purchases at a fresh event of
  capacity 5 and check exactly 5 are created and 25 refused as sold out, repeated on several fresh
  events (R07; constitution principle V).

### Key Entities

- **Ticket**: one seat for one event. Code (unique), status (pending, confirmed, declined, cancelled,
  refunded), price paid, purchase time, buyer account (participant purchases only), checked-in flag
  (set in F05). Created here.
- **Event** (from F02): capacity, price and state determine whether it is on sale and how many seats
  are available.
- **Payment attempt**: the card's last four digits determine the simulated answer and its delay; the
  full card number is not kept beyond what is needed to decide the answer.
- **Participant** (from F01): account that buys tickets and sees them in "Meus ingressos".

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A participant goes from the storefront to a pending ticket in under one minute.
- **SC-002**: 100% of fast-card purchases (`0001`, `0002`, others) are resolved within 5 seconds and
  none before 2 seconds; 100% of slow-card purchases (`0003`, `0004`) stay pending for at least 30
  seconds and are resolved within 40 seconds.
- **SC-003**: In every repeated round of 30 simultaneous purchases on a fresh event of capacity 5,
  exactly 5 tickets are created and 25 refused; across all rounds, occupied seats exceed capacity 0
  times.
- **SC-004**: 0 tickets are created for invalid card numbers, events not on sale or sold-out events.
- **SC-005**: 0 tickets of another participant appear in a participant's "Meus ingressos".
- **SC-006**: 0 duplicate ticket codes.
- **SC-007**: 0 status changes on tickets in a terminal state.
- **SC-008**: 100% of tickets keep the price they were bought at after any later price change.

## Technical Decisions

Summary; reasons and alternatives are in [research.md](research.md), structure, steps and the
grilling decisions in [plan.md](plan.md).

- **Pages**: `/` becomes the storefront with inline purchase; `/meus-ingressos` for participants.
- **Purchase**: one `purchaseTicket` in `src/domain/purchases.server.ts` for both channels; takes the
  F02 event row lock, counts occupied seats, stores the price and the gateway answer on the ticket.
- **Gateway**: answer and due time drawn at purchase (2.0 to 4.5 s, 30.0 to 39.5 s); a `worker`
  container applies due answers every 250 ms; the card number is not stored.
- **Transitions**: `src/domain/tickets.server.ts` is the only writer of ticket status; terminal
  states have no outgoing transition.
- **Proof**: 5 rounds of 30 concurrent purchases plus purchase-versus-capacity rounds in the gates.
- **Interfaces provided to later features**: [contracts/interfaces.md](contracts/interfaces.md).

## Assumptions

- Product behavior comes from `ENUNCIADO.md`; feature boundaries come from `docs/prd.md`. Technical
  decisions will be recorded in `plan.md`.
- The partner API routes are F04; this feature provides the purchase operation they will use and
  proves the concurrency guarantee at that operation's level (FR-019). The HTTP burst over the API is
  proven in F04.
- The cancel action is F06; this feature only provides the transitions it needs (pending to
  cancelled, confirmed to refunded) and the rule that late payment answers change nothing.
  Scenarios involving cancelled events are set up by putting the event in the cancelled state
  directly in the shared data.
- Ticket codes follow the brief's example: 8 uppercase letters and digits.
- Events stay on sale after their start time passes (brief restricts sales only by state and seats).
- No limit on tickets per participant per event; each purchase is one ticket.
- The participant learns of status changes by reloading the page (real-time updates are out of
  scope).
- No UI preview (mockup) step is run: no criterion evaluates design and the app has no styling to
  preview against (same decision as F01 and F02). Screens only need to be usable and show the
  brief's exact texts.
