# Feature Specification: F02 Organizer events

**Feature Branch**: `002-organizer-events`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "F02" (feature F02 of [`docs/prd.md`](../../docs/prd.md): Organizer events)

**PRD criteria owned by this feature**: AC-F02-1, AC-F02-2, AC-F02-3, AC-F02-4, AC-F02-5, XC-01.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Create an event as draft (Priority: P1)

A logged-in organizer opens the organizer area, fills in name, start date and time, location,
capacity and price, and saves. The event is created as a draft and appears in their list of events.
Invalid data is rejected with a message, and nothing is created (R01, R02).

**Why this priority**: no other feature has anything to sell, check in, cancel or report on without
events.

**Independent Test**: log in as organizer A, create an event with valid data, check it appears in
the list as draft; try again with each invalid field and check nothing is created.

**Acceptance Scenarios**:

1. **Given** a logged-in organizer, **When** they submit a name, a future start date and time, a
   location, a whole-number capacity of at least 1 and a price in reais greater than zero, **Then**
   the event is created, owned by them, in draft state, and appears in their list.
2. **Given** the create form, **When** the start date and time is now or in the past, **Then** the
   event is rejected with a message and not created (R01).
3. **Given** the create form, **When** the name or location is empty, the capacity is missing, not
   a whole number or less than 1, or the price is missing, zero, negative or not a valid amount in
   reais, **Then** the event is rejected with a message that names the invalid field, and not
   created (R01).
4. **Given** a newly created event, **When** the organizer looks at it, **Then** its state is draft;
   there is no way to create an event directly as published (R02).

---

### User Story 2 - Manage one event at its own address: edit and publish (Priority: P2)

Each event has a management page at its own address. From it, the owner edits any field and
publishes the draft. The same rules as creation apply on every edit (R01, R02, R04).

**Why this priority**: the management page is where the owner operates the event, and the place
where check-in, cancellation and the dashboard are added later (wave 4).

**Independent Test**: open the management page of an event from the list, copy its address, open it
again directly, edit a field, publish, and check the list and the page show the new values and the
published state.

**Acceptance Scenarios**:

1. **Given** an event of the organizer, **When** they open it from the list, **Then** they reach a
   management page whose address identifies that event and stays valid when opened directly.
2. **Given** the management page of a draft, **When** the owner uses the publish action, **Then** the
   event becomes published and the page and list show it (R02).
3. **Given** the management page, **When** the owner edits name, start, location, capacity or price
   with valid values, **Then** the changes are saved and shown.
4. **Given** the management page, **When** the owner saves a start date and time that is not in the
   future, or any other invalid field, **Then** the edit is rejected with a message and the event
   keeps its previous values (R01).
5. **Given** a published event, **When** the owner edits it with valid values, **Then** the changes
   are saved and the event stays published.
6. **Given** a cancelled event, **When** an edit or a publish is attempted, **Then** it is rejected
   and the event is unchanged (R11, cancellation itself arrives in F06).

---

### User Story 3 - Capacity never below occupied seats (Priority: P3)

The owner can raise the capacity at any time. Lowering it is accepted only while it stays at or
above the occupied seats, which are the pending plus the confirmed tickets (R03, R05).

**Why this priority**: it protects tickets already sold; it matters once sales exist (F03), but the
rule lives in the edit action built here.

**Independent Test**: on an event with some pending and confirmed tickets (and some declined,
cancelled or refunded ones), lower the capacity to exactly the occupied seats, then one below, then
raise it.

**Acceptance Scenarios**:

1. **Given** an event with 3 occupied seats (pending plus confirmed), **When** the owner sets the
   capacity to 2, **Then** the edit is rejected with a message and the capacity is unchanged (R03).
2. **Given** the same event, **When** the owner sets the capacity to 3, **Then** the edit is accepted.
3. **Given** the same event, **When** the owner raises the capacity, **Then** the edit is accepted.
4. **Given** an event whose only tickets are declined, cancelled or refunded, **When** the owner
   lowers the capacity to 1, **Then** the edit is accepted, because those tickets occupy no seat
   (R05).
5. **Given** a purchase reserving a seat at the same moment the owner lowers the capacity, **When**
   both finish, **Then** the capacity is never left below the occupied seats (proven in F03, when
   purchases exist).

---

### User Story 4 - Each organizer sees and operates only their own events (Priority: P4)

The organizer list shows only the logged-in organizer's events. Opening the management address of
another organizer's event, or calling any event operation on it, reveals no data of that event and
changes nothing. Participants and visitors get no organizer content (R13).

**Why this priority**: it is the access rule the evaluator tests by direct address (XC-01), and wave
4 features reuse the ownership check built here.

**Independent Test**: organizer A creates an event and notes its management address; organizer B,
the seeded participant and a visitor each open that address and try its operations.

**Acceptance Scenarios**:

1. **Given** organizers A and B each with events, **When** A opens the organizer list, **Then** only
   A's events are listed.
2. **Given** an event of A, **When** B opens its management address, **Then** the page answers "not
   found" (HTTP 404) and B sees no data of that event (no name, location, date, capacity, price or
   state), the same way as for an address that does not exist.
3. **Given** an event of A, **When** B attempts to edit or publish it by any means, including calling
   the operation directly with that event's identifier, **Then** the operation fails and the event is
   unchanged.
4. **Given** an event of A, **When** the seeded participant or a visitor opens its management
   address, **Then** they receive no organizer content (visitor sent to login, participant sent
   away) (R13).

### Edge Cases

- An address naming an event that does not exist behaves exactly like an event of another
  organizer: no data, no operation, no hint of which case it is.
- A start time that is in the future when the form is opened but in the past when it is saved is
  rejected.
- Editing a published event whose start time has meanwhile passed: the edit is rejected unless the
  new start is in the future (R01 applies on every edit).
- Price with more than two decimal places, or written with a comma as decimal separator
  (`49,90`): the comma form is accepted as reais; more than two decimals is rejected.
- Capacity with decimals (`10.5`) or non-numeric text is rejected.
- Name or location made only of spaces counts as empty.
- Publishing an event that is already published changes nothing and does not fail.
- Organizer list with no events shows an empty-state message instead of an empty table.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Organizers MUST be able to create an event with name, start date and time, location,
  capacity and price; the event is owned by the organizer who created it.
- **FR-002**: The product MUST reject, on create and on every edit, an empty name or location, a
  capacity that is not a whole number of at least 1, a price that is not an amount in reais greater
  than zero with at most two decimal places, and a start date and time not in the future (R01).
  Rejections MUST show a message naming the invalid field and MUST change nothing.
- **FR-003**: Every event MUST be created as draft. The only way to make it published MUST be the
  publish action on its management page (R02).
- **FR-004**: Each event MUST have a management page at its own stable address, reachable from the
  organizer list and by direct access, where the owner edits and publishes it (R04).
- **FR-005**: The management page MUST be built so that later features can add their sections
  (check-in, cancellation, dashboard) to it without changing the edit and publish behavior.
- **FR-006**: Owners MUST be able to edit name, start, location, capacity and price of a draft or
  published event. Edits MUST NOT change the event's state.
- **FR-007**: An edit that sets the capacity below the occupied seats (pending plus confirmed
  tickets) MUST be rejected with a message; raising the capacity MUST always be accepted. The check
  MUST hold even when a purchase happens at the same moment (R03, R05).
- **FR-008**: Edit and publish MUST be rejected for a cancelled event (R11).
- **FR-009**: The organizer list MUST show only the logged-in organizer's events, each with name,
  start, location, capacity, price and state, and a link to its management page.
- **FR-010**: Every read and every operation on an event in the organizer area MUST be checked on
  the server against the event's owner, including direct address access and direct calls to the
  operations. A non-owner and a missing event MUST get the same "not found" outcome with no event
  data (R13).
- **FR-011**: The ownership check MUST be one reusable building block that the wave 4 features
  (check-in, cancellation, dashboard) use for their own operations on the management page.
- **FR-012**: Participants and visitors MUST receive no organizer content on any event address of the
  organizer area (R13, guard from F01).
- **FR-013**: The event rules (validation, draft-on-create, capacity versus occupied seats,
  cancelled is final, ownership) MUST be enforced in one place, shared by every screen and
  operation that uses them.
- **FR-014**: Dates and times MUST be entered and shown in the single fixed time zone of the product
  (Brasília time). Prices MUST be shown in reais (`R$ 49,90`).
- **FR-015**: Interface text MUST be in Brazilian Portuguese, with state labels `Rascunho`,
  `Publicado` and `Cancelado`.

### Key Entities

- **Event**: owned by one organizer. Name, start date and time, location, capacity, price in reais
  and a state (draft, published, cancelled). Created here; draft to published here; published to
  cancelled in F06.
- **Ticket** (read only here): counted to compute occupied seats. Pending and confirmed occupy a
  seat; declined, cancelled and refunded do not (R05). Created from F03 on.
- **Organizer**: seeded account (A or B) that owns events and is the only one who sees and operates
  them.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An organizer creates a valid event and sees it in their list as draft in under one
  minute.
- **SC-002**: 100% of create and edit attempts with a start not in the future, or any invalid field,
  are rejected and leave the data unchanged.
- **SC-003**: 0 events reach the published state without the publish action.
- **SC-004**: 100% of capacity reductions below occupied seats are rejected (the concurrent case is
  proven in F03); 100% of capacity increases are accepted.
- **SC-005**: For an event of organizer A, organizer B, the participant and a visitor see 0 fields
  of that event through the list, the direct address or a direct operation call, and 0 of their
  operations on it succeed.
- **SC-006**: Opening a copied management address in a new browser session of the owner shows the
  same event.

## Technical Decisions

Summary of the decisions taken for this feature; reasons and alternatives are in
[research.md](research.md), structure, steps and the grilling decisions in [plan.md](plan.md).

- **Pages**: `/organizador` (home, adds `Meus eventos`), `/organizador/eventos` (list),
  `/organizador/eventos/novo` (create), `/organizador/eventos/$eventId` (management page).
- **Rules**: all in `src/domain/events.server.ts`; server functions in `events.functions.ts` attach
  `organizerMiddleware`; no schema change.
- **Ownership (R13)**: every query filters by id and owner; missing and foreign events are the same
  `not_found`; the management page answers HTTP 404; `requireEventOwner` is reused by wave 4.
- **Seat lock (R03, R05)**: capacity edits lock the event row and count pending plus confirmed
  tickets; F03 purchases take the same lock and prove the concurrent case.
- **Dates and money**: start read as Brasília time (`-03:00`), stored as `timestamptz`; price typed
  in reais with `,` or `.` and up to two decimals, stored as integer cents.
- **Publish**: draft to published only; no date re-check; cancelled events reject edit and publish.
- **Wave 4**: three empty section components in separate files, filled by F05, F06 and F07.
- **Interfaces provided to later features**: [contracts/interfaces.md](contracts/interfaces.md).

## Assumptions

- Product behavior comes from `ENUNCIADO.md`; feature boundaries come from `docs/prd.md`. Technical
  decisions for this feature will be recorded in `plan.md`.
- Sales do not exist until F03. Occupied-seat scenarios in this feature are verified with tickets
  inserted directly into the shared data (pending, confirmed, declined, cancelled, refunded); F03
  proves the same rule with real purchases (XC-03).
- Publishing does not re-check the start date: R01 governs create and edit only. An event whose start
  has passed can still be published if it was valid when last saved.
- There is no unpublish action; the brief defines only publish and cancel. Delete is out of scope.
- Price changes after sales are allowed; making them apply only to later purchases is F03's concern,
  since the price paid is stored on each ticket (R03).
- The cancel action itself is F06; F02 only refuses edit and publish on an event already in the
  cancelled state, so F06 reuses these actions unchanged.
- Organizers come only from the seed (F01). No list pagination, search or filters.
- No UI preview (mockup) step is run: the brief states no criterion evaluates design, and the
  existing app has no styling to preview against (same decision as F01). Screens only need to be
  usable and show the brief's exact texts.
