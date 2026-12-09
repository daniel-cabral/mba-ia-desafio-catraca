# Feature Specification: F05 Check-in

**Feature Branch**: `005-check-in`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "F05 Check-in" (feature F05 of [`docs/prd.md`](../../docs/prd.md);
rules R10, R13)

**PRD criteria owned by this feature**: AC-F05-1 to AC-F05-3, XC-07, XC-08.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Organizer checks a ticket in at the door (Priority: P1)

On the management page of an event, the organizer types the code a buyer shows and gets one of five
exact messages. The first true situation, in order, decides the message (R10):

1. The code does not exist or belongs to another event: `Ingresso inválido para este evento`
2. The event is cancelled: `Evento cancelado`
3. The ticket is not confirmed: `Ingresso não confirmado`
4. The ticket was already checked in: `Ingresso já utilizado`
5. Otherwise: `Entrada liberada`

**Why this priority**: it is the whole feature and the evaluator checks every message (flow steps
10, 11 and 14).

**Independent Test**: on an event with one confirmed, one pending and one declined ticket, enter each
code, the confirmed one twice, and an unknown code; each message matches the list.

**Acceptance Scenarios**:

1. **Given** a confirmed ticket never checked in, **When** its code is entered, **Then**
   `Entrada liberada` is shown and the ticket is checked in, still confirmed (R10).
2. **Given** that ticket, **When** its code is entered again, **Then** `Ingresso já utilizado`.
3. **Given** a pending or declined ticket of the event, **When** its code is entered, **Then**
   `Ingresso não confirmado`.
4. **Given** a code that matches no ticket (e.g. `ZZZZZZZZ`), **When** it is entered, **Then**
   `Ingresso inválido para este evento`.
5. **Given** a confirmed ticket of another event (also of another organizer), **When** its code is
   entered here, **Then** `Ingresso inválido para este evento`.
6. **Given** a cancelled event and a code of one of its tickets (refunded or cancelled), **When** it is
   entered, **Then** `Evento cancelado`; a code of another event on that page still gives
   `Ingresso inválido para este evento` (order of the list).
7. **Given** a check-in, **When** the dashboard of the event is read, **Then** it counts it under
   Check-ins (shown by F07; F05 only records the check-in).

---

### User Story 2 - Only the owner checks in (Priority: P1)

Only the organizer who owns the event can reach its check-in field or check a ticket in (R13).

**Why this priority**: an organizer must not admit people to, or learn ticket data of, another
organizer's event.

**Independent Test**: as organizer B, open organizer A's management URL (no data, no field), and send
a check-in request for A's event with B's session; it is refused and the ticket is not checked in.

**Acceptance Scenarios**:

1. **Given** organizer B, **When** opening the management page of A's event, **Then** no check-in
   field and no event data are shown (XC-07; the page guard is F02's).
2. **Given** organizer B, a participant or a visitor, **When** sending a check-in request for A's event
   with a valid code, **Then** it is refused without revealing any message from the list and the
   ticket stays unchanged (R13).

---

### Edge Cases

- Leading and trailing spaces in the typed code are ignored; letters are compared in upper case, so
  `k7q2m9xa` checks in `K7Q2M9XA`.
- An empty code gives `Ingresso inválido para este evento`.
- Two check-ins of the same confirmed code at the same time: exactly one gets `Entrada liberada`, the
  other `Ingresso já utilizado`.
- A refunded or cancelled ticket of a non-cancelled event cannot happen (both come only from event
  cancellation); if it did, it would get `Ingresso não confirmado`.
- Partner API tickets check in exactly like storefront tickets.
- Check-in on a draft event: its tickets cannot exist (drafts do not sell); an unknown code gives
  `Ingresso inválido para este evento`.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The management page of an event MUST offer a check-in field and a submit action to its
  owner.
- **FR-002**: Checking a code MUST answer exactly one of the five messages of R10, chosen by the
  first true situation in the brief's order.
- **FR-003**: `Entrada liberada` MUST record the check-in on the ticket exactly once, also under
  simultaneous attempts, and MUST NOT change the ticket's status (R10).
- **FR-004**: The check-in record MUST be what the partner API reports as `checkedIn` and what the
  dashboard counts as Check-ins.
- **FR-005**: Only the event owner MUST be able to check in; requests from anyone else MUST be refused
  on the server and change nothing (R13).
- **FR-006**: The check-in field MUST stay available on a cancelled event, so the list order decides
  the message (the brief allows either).
- **FR-007**: After a check-in, the management page MUST refresh its event data so other sections show
  current numbers.

### Key Entities

- **Ticket** (from F03): code, event, status; F05 adds only the moment it was checked in.
- **Event** (from F02): owner and status (cancelled or not).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Each of the five situations gives its exact message in 100% of tries, in the brief's
  order of precedence.
- **SC-002**: 0 tickets checked in twice, also under simultaneous attempts.
- **SC-003**: 0 check-ins accepted from a non-owner.
- **SC-004**: An organizer checks a code in under 10 seconds from typing it to reading the message.

## Technical Decisions

Summary; reasons and alternatives are in [research.md](research.md), structure and steps in
[plan.md](plan.md).

- **Operation**: `checkIn(eventId, code)` in `src/domain/checkin.server.ts` returns one of five
  results in the R10 order, inside one transaction (research R1).
- **Exactly once**: the ticket row is locked with `for update`, so a concurrent attempt waits and
  then reads `checked_in_at` set; a code of another event is the same as a missing one (R1).
- **Status untouched**: only `checked_in_at` is written, so F03's transition module stays the only
  writer of ticket status; no check-ins table (R1).
- **Ownership (R13)**: `checkInFn` attaches `organizerMiddleware` and calls `requireEventOwner`
  first; a non-owner gets `notFound()` (R2).
- **Code input**: trimmed and upper-cased before `checkIn` (R3).
- **Section**: `CheckInSection` with field `Código do ingresso`, button `Validar` and the message in
  an element with `data-testid="checkin-result"`; the field is cleared and `router.invalidate()` is
  called after every answer, so F07 refetches (R4).
- **Isolation**: new files only, except the empty section F02 reserved; no schema change, no new
  dependency ([plan.md](plan.md), Structure Decision).
- **Interfaces provided to later features**: [contracts/interfaces.md](contracts/interfaces.md).

## Assumptions

- Product behavior comes from `ENUNCIADO.md`; feature boundaries from `docs/prd.md`.
- The ticket column for the check-in moment already exists (F01 schema); no schema change.
- The page and its access guard are F02's; F05 fills the empty check-in section F02 created and adds
  no page.
- Organizers learn the result on the same page; no history of check-ins is shown.
- No UI preview step: the section is one field, one button and one message (same decision as F02 and
  F03; no criterion evaluates design).
