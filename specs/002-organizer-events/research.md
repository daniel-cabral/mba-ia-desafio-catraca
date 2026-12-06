# Research: F02 Organizer events

Decisions for F02. Stack and base APIs come from [F01 research](../001-foundation/research.md); the
TanStack skills in `node_modules/@tanstack/*/skills/` were read for not-found handling and server
function validation.

## R1. Pages and addresses

- **Decision**: four pages (the home changes, three are new), all children of the F01 `_organizer` guard layout.
  - `/organizador`: the organizer-area home keeps the greeting and gains a `Meus eventos` link.
  - `/organizador/eventos`: list of own events, with a `Novo evento` link.
  - `/organizador/eventos/novo`: create form.
  - `/organizador/eventos/$eventId`: management page (details, edit form, publish action, and the
    section slots for wave 4).
- **Rationale**: the brief asks for a management page with its own address (R04); a separate create
  page keeps the management page about one existing event.
- **Alternatives**: create form inline on the list (mixes two forms on one page); edit on its own
  page (R04 puts editing on the management page); list on the home itself (rejected in grilling: the
  list gets its own address, the menu entry `Área do organizador` still goes to the home).

## R2. Where the rules live

- **Decision**: `src/domain/events.server.ts` holds every event rule: input validation, create as
  draft, update, publish, list by organizer, ownership lookup, occupied seats. It returns result
  objects and never throws for business outcomes. `src/domain/events.functions.ts` holds thin server
  functions that attach `organizerMiddleware`, call the domain and translate `not_found` into a thrown
  `notFound()`.
- **Rationale**: constitution III (one enforcement point); domain functions are testable with Vitest
  against the real database without the HTTP layer, as in F01.
- **Alternatives**: validation in the server function validator (Zod schema). Rejected: rules would
  sit outside `src/domain/`, and wave 4 would reach into a functions file to reuse them. The validator
  only checks the shape (strings and an id).

## R3. Ownership guard (R13)

- **Decision**: ownership is part of every query: reads and writes select the event by
  `id = $eventId and organizer_id = $user.id`. A missing row (missing event or another owner's event)
  is the single outcome `not_found`. `requireEventOwner(user, eventId)` returns the event or throws
  `notFound()`; it is the building block for wave 4 server functions. The management page loader
  calls a server function that uses it, so the page never receives another owner's data.
- **Rationale**: one query shape cannot leak a different answer for "exists but not yours"; the
  server function check holds even when the function is called directly over HTTP.
- **Alternatives**: load by id, then compare owner (two outcomes, easy to leak by status or timing);
  check only in the route `beforeLoad` (does not protect server functions, per the TanStack skill).

## R4. Capacity versus occupied seats under concurrency (R03, R05)

- **Decision**: the event row is the seat mutex. `updateEvent` runs in a transaction that first takes
  `select ... for update` on the owned event row, then counts tickets with status `pending` or
  `confirmed`, rejects a capacity below that count, and writes. Every write that adds occupied seats
  (F03 purchase, both channels) MUST take the same row lock before counting and inserting.
- **Rationale**: under READ COMMITTED a conditional `update ... where capacity >= (select count ...)`
  does not see a purchase that is inserting but not yet committed; serializing both on the event row
  closes that gap and is the same lock F03 needs anyway for R07.
- **Alternatives**: SERIALIZABLE isolation with retries (more moving parts); a seat counter column
  (constitution III forbids counters maintained in parallel).
- **Verification**: F02 tests the sequential cases only. The race between a capacity edit and a
  purchase is proven in F03 with real purchases (decided in grilling).

## R5. Date and time of start (R01)

- **Decision**: the form uses `<input type="datetime-local">`. The server reads `YYYY-MM-DDTHH:mm`
  as Brasília time with the fixed offset `-03:00` (Brazil has had no daylight saving time since
  2019) and stores `timestamptz`. "In the future" means strictly later than the server clock at the
  moment of saving. Display uses `Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' })`.
- **Rationale**: the PRD fixes a single time zone; a fixed offset needs no time zone library.
- **Alternatives**: browser time zone (varies per machine, breaks the evaluator's expectations).

## R6. Price in reais

- **Decision**: the form sends the price as text. Accepted: digits with an optional `,` or `.`
  followed by one or two digits (`50`, `49,9`, `49,90`, `49.90`); converted to integer cents and
  required to be greater than zero. Display uses
  `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })` (`R$ 49,90`, with a non-breaking
  space).
- **Rationale**: brief says "in reais"; integer cents is the schema from F01 and avoids float error.
- **Alternatives**: number input in cents (unnatural for the organizer); thousands separators
  (`1.000,00`) are rejected rather than guessed.

## R7. Error reporting

- **Decision**: domain results are `{ ok: true, event }` or `{ ok: false, error }` with error codes
  `invalid_input` (with a per-field map), `capacity_below_occupied` (with the occupied count),
  `event_cancelled` and `not_found`. The UI maps codes to the PT-BR texts in
  [contracts/interfaces.md](contracts/interfaces.md). Pages call mutations through `useServerFn`, so
  a thrown `notFound()` reaches the router.
- **Rationale**: the spec requires the message to name the invalid field (closing the F01 evaluator
  remark about generic errors).

## R8. Wave 4 sections on the management page

- **Decision**: F02 creates three empty section components, each in its own file under
  `src/components/event-sections/` (`CheckInSection`, `CancelSection`, `DashboardSection`), rendered by
  the management page with the owned event as prop. F05, F06 and F07 each fill only their own file.
- **Rationale**: the four wave 4 branches run in parallel; editing separate files avoids conflicts in
  the management page itself.
- **Alternatives**: each feature inserts its section into the page (three branches editing the same
  lines; conflicts certain).
- **Confirmed in grilling**: the three consumers are already defined in the PRD, so this is not
  speculative (constitution VI); recorded in the plan's Complexity Tracking.

## R9. Not-found page

- **Decision**: the management route loader throws `notFound()` (through `requireEventOwner`) and the
  route sets a `notFoundComponent` with `Evento não encontrado` and no event data. A direct GET of the
  management address of a missing or foreign event MUST answer HTTP `404` (decided in grilling).
- **Evidence**: `node_modules/@tanstack/router-core/dist/esm/load-server.js` (`applyFailure`) sets
  status `404` when a loader throws `notFound()` during server rendering, so no extra code is needed;
  the gates or the evaluator confirm it on the running app.
- **Scope**: only the page. Direct calls to the edit and publish server functions on a foreign event
  must fail and change nothing; their HTTP status is not fixed (internal TanStack serialization).
