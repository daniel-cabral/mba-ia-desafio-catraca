# Research: F05 Check-in

Base APIs from [F01 research](../001-foundation/research.md); ownership and page from
[F02 interfaces](../002-organizer-events/contracts/interfaces.md); tickets from
[F03 interfaces](../003-storefront-purchase-gateway/contracts/interfaces.md).

## R1. One domain operation decides the message (R10)

- **Decision**: `checkIn(eventId, code, now?)` in `src/domain/checkin.server.ts` returns one of
  `invalid_ticket`, `event_cancelled`, `not_confirmed`, `already_used`, `admitted`. Inside one
  transaction: `select` the ticket by `code` and `event_id` with `for update`, joined with the
  event's status; evaluate the five situations in order; on `admitted`,
  `update tickets set checked_in_at = now where id = $1`.
- **Rationale**: the row lock serializes concurrent attempts on the same ticket, so the second waits
  and then reads `checked_in_at` set (exactly once, FR-003). Matching on `event_id` makes a code of
  another event indistinguishable from a missing one (situation 1). The status column is untouched,
  so F03's transition module stays the only writer of status.
- **Alternatives**: conditional `update ... where checked_in_at is null and status = 'confirmed'`
  then a second read to choose the message (two statements, the message could be read from a state
  after a concurrent change); a separate check-ins table (a second source for `checkedIn` and the
  dashboard).

## R2. Ownership (R13)

- **Decision**: `checkInFn` (POST) attaches `organizerMiddleware` and calls
  `requireEventOwner(context.user, eventId)` before `checkIn`, as F02's consumer rule requires. A
  non-owner gets `notFound()`, same as a missing event, and no message from the list.
- **Rationale**: one guard for every wave 4 function; the domain operation takes an event already
  known to be owned.

## R3. Code input

- **Decision**: the server function trims and upper-cases the code before `checkIn`. The validator
  accepts any string.
- **Rationale**: codes are 8 upper-case letters and digits (F03 R2); a door operator typing lower
  case or a trailing space should not be rejected.

## R4. Section and refresh

- **Decision**: `CheckInSection` renders heading `Check-in`, a field labelled `Código do ingresso`,
  a button `Validar` and the result message in an element with `role="status"` and
  `data-testid="checkin-result"`. The message map lives in the component. After every answer the
  component clears the field and calls `router.invalidate()`. The field stays on a cancelled event.
- **Rationale**: F02 forbids editing the page; the section is self-contained. `invalidate` reloads the
  page loader, which gives the sections a new `event` object, so F07's dashboard refreshes (FR-007).
  `src/lib/format.ts` is not edited, to keep wave 4 merges apart (F04 edits it).
