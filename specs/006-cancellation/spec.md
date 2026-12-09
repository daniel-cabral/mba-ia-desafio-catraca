# Feature Specification: F06 Cancellation

**Feature Branch**: `006-cancellation`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "F06 Cancellation" (feature F06 of [`docs/prd.md`](../../docs/prd.md);
rules R02, R05, R11, R13)

**PRD criteria owned by this feature**: AC-F06-1 to AC-F06-5, XC-09, XC-10.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Organizer cancels a published event (Priority: P1)

On the management page of a published event, the owner cancels it. The cancellation is
irreversible: the event leaves the storefront and the partner API, sells nothing more, shows zero
available seats and can no longer be edited or republished. Its confirmed tickets become refunded and
its pending tickets become cancelled within 10 seconds (R11).

**Why this priority**: it is the whole feature (evaluator flow steps 12 to 14).

**Independent Test**: on a published event with one confirmed and one pending ticket, cancel; within
10 s the tickets are `refunded` and `cancelled`, the event is gone from the storefront, and editing
or publishing it is rejected.

**Acceptance Scenarios**:

1. **Given** a published event with a confirmed and a pending ticket, **When** the owner cancels it,
   **Then** within 10 seconds the confirmed ticket is refunded and the pending one is cancelled (R11).
2. **Given** a cancelled event, **When** the storefront and the partner listing are read, **Then** it
   is in neither, and its available seats are zero (R02, R05).
3. **Given** a cancelled event, **When** a purchase is attempted through any channel, **Then** it is
   refused as not available and no ticket is created (R02, R11).
4. **Given** a cancelled event, **When** the owner opens its management page, **Then** no edit form
   and no publish action are shown; an edit or publish request sent anyway is rejected and nothing
   changes (R11; rejection built in F02).
5. **Given** a cancelled event, **When** the management page is opened, **Then** no cancel action is
   offered and the state shows `Cancelado`.
6. **Given** a declined ticket, **When** its event is cancelled, **Then** it stays declined.

---

### User Story 2 - Late gateway answers change nothing (Priority: P1)

A pending ticket cancelled with its event may still have a gateway answer on the way (slow cards take
30 to 40 seconds). When it arrives, the ticket stays cancelled (R11).

**Why this priority**: the evaluator waits for exactly this (flow step 14).

**Independent Test**: buy with card `4000000000000003`, cancel the event within 30 s, read the ticket
after 45 s: still `cancelled`.

**Acceptance Scenarios**:

1. **Given** a pending ticket with a slow approval on the way, **When** the event is cancelled and the
   approval time passes, **Then** the ticket stays cancelled (R11).
2. **Given** a pending ticket with a slow decline on the way, **When** the event is cancelled and the
   decline time passes, **Then** the ticket stays cancelled.

---

### User Story 3 - Only the owner cancels (Priority: P1)

Only the organizer who owns the event can cancel it (R13).

**Why this priority**: cancelling refunds every ticket; a wrong actor would destroy another
organizer's sales.

**Independent Test**: as organizer B, send a cancel request for organizer A's event; it is refused
and the event stays published.

**Acceptance Scenarios**:

1. **Given** organizer B, a participant or a visitor, **When** sending a cancel request for A's
   event, **Then** it is refused and the event and its tickets are unchanged (R13).

---

### Edge Cases

- A draft event offers no cancel action, and a cancel request for it is refused (the brief allows
  cancelling a published event).
- Cancelling an already cancelled event is refused and changes nothing.
- A purchase arriving at the same moment as the cancellation either completes before it (and its
  ticket is then cancelled with the others) or is refused as not available; no ticket of a cancelled
  event ends pending or confirmed.
- A checked-in confirmed ticket is refunded like any other confirmed ticket; its check-in record
  stays.
- An event with no tickets cancels the same way.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The management page of a published event MUST offer its owner a cancel action
  (`Cancelar evento`).
- **FR-002**: Cancelling MUST set the event to cancelled, and within 10 seconds turn every confirmed
  ticket of the event into refunded and every pending one into cancelled; declined tickets stay
  declined (R11).
- **FR-003**: The cancellation MUST be irreversible: no action moves the event out of cancelled, and
  edit and publish stay rejected (R11). The management page of a cancelled event MUST NOT show the
  edit form (evaluator flow step 13).
- **FR-004**: After cancellation the event MUST leave the storefront and the partner listing, show
  zero available seats and refuse every purchase (R02, R05, R11).
- **FR-005**: A gateway answer arriving after the cancellation MUST NOT change any ticket status (R11).
- **FR-006**: Only the event owner MUST be able to cancel; requests from anyone else MUST be refused
  on the server and change nothing (R13).
- **FR-007**: Only a published event MUST be cancellable; draft and cancelled events are refused.
- **FR-008**: Ticket status changes MUST go through the existing transition module (F03).

### Key Entities

- **Event** (from F02): state moves from published to cancelled, never back.
- **Ticket** (from F03): confirmed to refunded, pending to cancelled, through the transition module.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of confirmed and pending tickets of a cancelled event reach refunded or cancelled
  within 10 seconds.
- **SC-002**: 0 tickets of a cancelled event end pending or confirmed, including under purchases
  racing the cancellation.
- **SC-003**: 0 status changes from gateway answers after a cancellation.
- **SC-004**: 0 cancellations accepted from a non-owner.

## Technical Decisions

Summary; reasons and alternatives are in [research.md](research.md), structure and steps in
[plan.md](plan.md).

- **Operation**: `cancelEvent(organizerId, eventId)` in `src/domain/cancellation.server.ts`, one
  transaction under the event row lock shared with purchases (research R1).
- **Propagation**: the event becomes `cancelled`, pending tickets become `cancelled` and confirmed
  tickets become `refunded` through `transitionTickets`, committed with the event state; no
  background job, no ticket deletion (R1).
- **Late gateway answers**: no new code; `resolveDueTickets` only updates `pending` rows (R2).
- **Ownership and states (R13)**: `cancelEventFn` attaches `organizerMiddleware` and calls
  `requireEventOwner`; the operation also filters by `organizer_id`; a state other than `published`
  is `not_cancellable` (R3).
- **Section**: `CancelSection` shows `Cancelar evento` only for published events, no confirmation
  dialog, and calls `router.invalidate()` on success (R4).
- **Page change (user decision, 2026-12-07)**: the management page does not render `EventForm` for a
  cancelled event; the only wave 4 edit to that page (R4, [plan.md](plan.md)).
- **Isolation**: new files only, except the empty section and that page change; no schema change, no
  new dependency ([plan.md](plan.md), Structure Decision).

## Assumptions

- Product behavior comes from `ENUNCIADO.md`; feature boundaries from `docs/prd.md`.
- F02 already rejects edit and publish of a cancelled event; F03 already excludes cancelled events
  from sale, reports zero seats for them and makes late gateway answers change nothing on
  non-pending tickets. F06 adds the cancel action and the ticket propagation.
- No schema change.
- No confirmation dialog: one click cancels (the brief does not ask for one, and browser
  dialogs get in the way of evaluation).
- Refunds are status changes only (the gateway is simulated; no money moves).
- No UI preview step (one button and one message; same decision as F02 and F03).
