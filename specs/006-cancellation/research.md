# Research: F06 Cancellation

Base APIs from [F01 research](../001-foundation/research.md); seat lock, ownership and the cancelled
lock on edit and publish from [F02 interfaces](../002-organizer-events/contracts/interfaces.md);
transitions and worker from [F03 interfaces](../003-storefront-purchase-gateway/contracts/interfaces.md).

## R1. Cancel and propagate in one transaction (R11)

- **Decision**: `cancelEvent(organizerId, eventId)` in `src/domain/cancellation.server.ts`, one
  transaction: `select ... from events where id = $1 and organizer_id = $2 for update`; missing is
  `not_found`; status other than `published` is `not_cancellable`; then
  `update events set status = 'cancelled'`,
  `transitionTickets(tx, 'pending', 'cancelled', eq(tickets.eventId, eventId))` and
  `transitionTickets(tx, 'confirmed', 'refunded', eq(tickets.eventId, eventId))`. Returns the counts
  of changed tickets.
- **Rationale**: F03's consumer rule asks for exactly this. Propagation commits with the event state,
  so "within 10 seconds" is met at once and no background job is needed. Holding the event row lock
  serializes the cancel with purchases (they take the same lock), so a purchase either commits before
  (its pending ticket is then cancelled here) or reads `cancelled` and is refused.
- **Alternatives**: mark the event and let the worker propagate (a second moving part and a window
  where tickets are still confirmed); delete tickets (loses the refunded count the dashboard needs).

## R2. Late gateway answers (R11)

- **Decision**: no new code. `resolveDueTickets` updates only rows with `status = 'pending'` (F03
  `transitionTickets` condition), so a cancelled ticket keeps its state when its due answer arrives.
- **Rationale**: already locked by F03 tests (`resolveDueTickets` leaves an already cancelled ticket
  untouched). F06 asserts it end to end on the stack (contract X06).

## R3. Ownership and allowed states (R13)

- **Decision**: `cancelEventFn` (POST) attaches `organizerMiddleware` and calls
  `requireEventOwner(context.user, eventId)` first (non-owner: `notFound()`). `cancelEvent` also
  filters by `organizer_id` inside the lock. `not_cancellable` returns `{ ok: false, error }` and the
  section shows `Somente evento publicado pode ser cancelado`.
- **Rationale**: F02 consumer rule; the domain filter keeps the operation safe if called elsewhere.

## R4. Section

- **Decision**: `CancelSection` renders, only when `event.status === 'published'`, a button
  `Cancelar evento`. On success it calls `router.invalidate()`; the page then shows state
  `Cancelado` and the section renders nothing. No confirmation dialog.
- **Page change (user decision, 2026-12-07)**: the management page renders `EventForm` only when
  `event.status !== 'cancelled'`, so a cancelled event shows no edit form (flow step 13: "não
  permite editar"). The `Publicar` button already shows only for drafts. This is the only edit to the
  page in wave 4; F02's server-side rejection stays as the guard.
- **Rationale**: F02 asks sections not to edit the page; `invalidate` refreshes the event the page and every
  section receive. Browser dialogs block automated evaluation.
