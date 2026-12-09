# Feature Specification: F07 Dashboard

**Feature Branch**: `007-dashboard`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "F07 Dashboard" (feature F07 of [`docs/prd.md`](../../docs/prd.md);
rules R03, R05, R12, R13)

**PRD criteria owned by this feature**: AC-F07-1 to AC-F07-3, XC-11, XC-12.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Organizer reads the event dashboard (Priority: P1)

On the management page of an event, the owner sees six numbers that count storefront and partner
sales together, each matching the ticket state at the moment the page is read (R12):

- **Confirmados**: confirmed tickets, checked in or not
- **Pendentes**: pending tickets
- **Check-ins**: confirmed tickets that were checked in
- **Vagas disponíveis**: capacity minus pending and confirmed tickets; zero on a cancelled event (R05)
- **Receita**: sum of the price stored on each confirmed ticket, in reais (`R$ 350,00`) (R03)
- **Estornados**: refunded tickets

**Why this priority**: it is the whole feature; the evaluator reads it in flow steps 9, 10, 14 and 15.

**Independent Test**: with tickets in every status at two prices, open the management page and compare
the six numbers with the ticket rows.

**Acceptance Scenarios**:

1. **Given** two confirmed tickets bought at R$ 100,00 and R$ 150,00, one pending and one declined,
   on an event of capacity 3, **When** the dashboard is read, **Then** it shows Confirmados 2,
   Pendentes 1, Check-ins 0, Vagas disponíveis 0, Receita `R$ 250,00`, Estornados 0 (R03, R05, R12).
2. **Given** one of those confirmed tickets checked in, **When** the dashboard is read, **Then**
   Check-ins is 1 and Confirmados stays 2.
3. **Given** the pending ticket is later declined by the gateway, **When** the page is reloaded,
   **Then** Pendentes is 0 and Vagas disponíveis is 1; a declined ticket counts nowhere (XC-12).
4. **Given** the event is cancelled (confirmed tickets refunded, pending cancelled), **When** the
   dashboard is read, **Then** Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0,
   Receita `R$ 0,00` and Estornados equals the refunded tickets.
5. **Given** the owner saves a new capacity, **When** the page refreshes after the save, **Then**
   Vagas disponíveis reflects the new capacity without a manual reload (XC-11).
6. **Given** an event with no tickets, **When** the dashboard is read, **Then** every count is 0,
   Receita is `R$ 0,00` and Vagas disponíveis equals the capacity.

---

### User Story 2 - Only the owner sees the dashboard (Priority: P1)

Only the organizer who owns the event can read its numbers (R13).

**Why this priority**: sales and revenue of one organizer must not leak to another.

**Independent Test**: as organizer B, open organizer A's management URL and send a dashboard request
for A's event; neither shows any number.

**Acceptance Scenarios**:

1. **Given** organizer B, a participant or a visitor, **When** requesting the dashboard of A's event,
   **Then** the request is refused and no number is returned (R13).

---

### Edge Cases

- Partner API tickets count exactly like storefront tickets.
- Receita uses the price stored on each ticket, never the current event price.
- A refunded ticket that had been checked in counts under Estornados only.
- The numbers change when tickets change (worker, check-in, cancellation); the organizer sees new
  values on reload or after any action on the page (real-time updates are out of scope).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The management page MUST show the dashboard to the event owner with the six labels
  `Confirmados`, `Pendentes`, `Check-ins`, `Vagas disponíveis`, `Receita`, `Estornados`.
- **FR-002**: Every number MUST be derived from the ticket rows at read time, with no stored counter
  (constitution III), using the definitions of R12.
- **FR-003**: Vagas disponíveis MUST follow R05: capacity minus pending and confirmed, zero for a
  cancelled event.
- **FR-004**: Receita MUST be the sum of the stored price of confirmed tickets, formatted as
  `R$ 1.234,56` (R03, R12).
- **FR-005**: The dashboard MUST refresh after any action on the management page that refreshes the
  page data (edit, publish, check-in, cancel), and on reload.
- **FR-006**: Only the event owner MUST be able to read the dashboard; anyone else MUST be refused on
  the server (R13).

### Key Entities

- **Ticket** (from F03, F05): status, stored price, check-in moment.
- **Event** (from F02, F06): capacity and status.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of reads, the six numbers equal counts taken directly from the ticket rows.
- **SC-002**: The numbers of evaluator flow steps 9, 10, 14 and 15 are all shown as expected.
- **SC-003**: 0 dashboard numbers returned to a non-owner.

## Technical Decisions

Summary; reasons and alternatives are in [research.md](research.md), structure and steps in
[plan.md](plan.md).

- **Derived at read time**: `getEventDashboard(eventId)` in `src/domain/dashboard.server.ts` runs one
  grouped query over the event's tickets; no stored counters (research R1).
- **Numbers**: confirmed, pending, checked-in (confirmed with `checked_in_at`), refunded and revenue
  (sum of `price_cents` of confirmed tickets); available seats is `0` for a cancelled event,
  otherwise `capacity - occupiedSeats` (the F02 helper, so the R05 count stays in one place) (R1).
- **Ownership (R13)**: `getEventDashboardFn` attaches `organizerMiddleware` and calls
  `requireEventOwner` first; a non-owner gets `notFound()` (R2).
- **Section and refresh**: `DashboardSection` fetches in a `useEffect` keyed on the event id and the
  route match `updatedAt`, so every `router.invalidate()` and reload refetches; the page loader is
  not changed; values show `…` until the first answer; no polling (R3).
- **Isolation**: new files only, except the empty section F02 reserved; no schema change, no new
  dependency ([plan.md](plan.md), Structure Decision).

## Assumptions

- Product behavior comes from `ENUNCIADO.md`; feature boundaries from `docs/prd.md`.
- No schema change: the numbers come from existing ticket and event columns.
- The page and its guard are F02's; F07 fills the empty dashboard section F02 created and does not
  edit the page.
- Check-ins (F05) and cancellation (F06) are built in parallel; F07 is tested against ticket rows set
  directly in those states.
- No UI preview step (six labelled numbers; same decision as F02 and F03).
