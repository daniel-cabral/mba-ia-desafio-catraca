# Interfaces provided by F02

What F03 to F07 and the evaluator can rely on. Everything from
[F01 interfaces](../../001-foundation/contracts/interfaces.md) still holds.

## Pages (organizer area, guard from F01)

| Path | Behavior |
|---|---|
| `GET /organizador` | F01 home with the greeting, plus a `Meus eventos` link to the list |
| `GET /organizador/eventos` | List of the organizer's own events: name, start, location, capacity, price, state, link to the management page. Empty state: `Você ainda não tem eventos.` Link `Novo evento` |
| `GET /organizador/eventos/novo` | Create form: `Nome`, `Data e hora de início`, `Local`, `Lotação`, `Preço (R$)`; button `Criar evento`. On success goes to the management page |
| `GET /organizador/eventos/$eventId` | Management page of an owned event: details, edit form (button `Salvar alterações`), `Publicar` button while in draft, then the wave 4 sections. Non-owner or missing event: HTTP `404`, `Evento não encontrado`, no event data |

The management page root element carries `data-testid="event-management"`; it is absent on the
not-found page, so "no event data" is checkable in the returned HTML.

## Interface texts fixed by F02 (PT-BR)

| Situation | Text |
|---|---|
| State labels | `Rascunho`, `Publicado`, `Cancelado` |
| Empty name | `Informe o nome do evento` |
| Empty location | `Informe o local` |
| Missing or invalid start | `Informe a data e hora de início` |
| Start not in the future | `A data de início precisa estar no futuro` |
| Invalid capacity | `A lotação deve ser um número inteiro maior ou igual a 1` |
| Invalid price | `O preço deve ser um valor em reais maior que zero` |
| Capacity below occupied | `A lotação não pode ficar abaixo das vagas ocupadas (N)` |
| Cancelled event edited or published | `Evento cancelado não pode ser alterado` |
| Event saved | `Alterações salvas` |
| Missing or foreign event | `Evento não encontrado` |

Dates are shown in Brasília time as `dd/mm/aaaa hh:mm` (four-digit year, no comma). Prices as
`R$ 49,90`; the space after `R$` may be a non-breaking space (output of `Intl.NumberFormat`).

### Field error to text

| Field | `FieldError` | Text |
|---|---|---|
| `name` | `required` | `Informe o nome do evento` |
| `location` | `required` | `Informe o local` |
| `startsAt` | `required` or `invalid` | `Informe a data e hora de início` |
| `startsAt` | `not_future` | `A data de início precisa estar no futuro` |
| `capacity` | `required` or `invalid` | `A lotação deve ser um número inteiro maior ou igual a 1` |
| `price` | `required` or `invalid` | `O preço deve ser um valor em reais maior que zero` |

`parseEventInput` assigns: empty or spaces-only value of any field → `required`; `startsAt` that does
not parse as `YYYY-MM-DDTHH:mm` → `invalid`; `startsAt` not strictly later than `now` → `not_future`;
non-empty `capacity` that is not a whole number >= 1 → `invalid`; non-empty `price` that does not
match `\d+([.,]\d{1,2})?` or equals zero → `invalid`.

## Server-side building blocks

### Domain signatures (fixed; tests assert these shapes)

```ts
type EventStatus = 'draft' | 'published' | 'cancelled'
type OrganizerEvent = {
  id: string; organizerId: string; name: string; startsAt: Date; location: string
  capacity: number; priceCents: number; status: EventStatus
}
type EventInput = {            // raw form values, as typed
  name: string; startsAt: string /* YYYY-MM-DDTHH:mm, Brasília */; location: string
  capacity: string; price: string /* reais, "49,90" */
}
type EventField = 'name' | 'startsAt' | 'location' | 'capacity' | 'price'
// Exported from events.server.ts (no edit to src/db/client.server.ts):
type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]
type FieldError = 'required' | 'not_future' | 'invalid'

// src/domain/events.server.ts
parseEventInput(input: EventInput, now?: Date):
  | { ok: true; value: { name: string; startsAt: Date; location: string; capacity: number; priceCents: number } }
  | { ok: false; error: 'invalid_input'; fields: Partial<Record<EventField, FieldError>> }   // pure
createEvent(organizerId: string, input: EventInput): Promise<
  | { ok: true; event: OrganizerEvent }                                                     // status 'draft'
  | { ok: false; error: 'invalid_input'; fields: Partial<Record<EventField, FieldError>> }>
updateEvent(organizerId: string, eventId: string, input: EventInput): Promise<
  | { ok: true; event: OrganizerEvent }
  | { ok: false; error: 'not_found' | 'event_cancelled' }
  | { ok: false; error: 'invalid_input'; fields: Partial<Record<EventField, FieldError>> }
  | { ok: false; error: 'capacity_below_occupied'; occupied: number }>   // checked in this order after not_found
publishEvent(organizerId: string, eventId: string): Promise<
  | { ok: true; event: OrganizerEvent }                                  // idempotent when already published
  | { ok: false; error: 'not_found' | 'event_cancelled' }>
listOrganizerEvents(organizerId: string): Promise<OrganizerEvent[]>      // ordered by startsAt ascending
getOwnedEvent(organizerId: string, eventId: string): Promise<OrganizerEvent | null>
requireEventOwner(user: SessionUser, eventId: string): Promise<OrganizerEvent>   // throws notFound()
occupiedSeats(tx: Database | Transaction, eventId: string): Promise<number>      // pending + confirmed

// src/components/EventForm.tsx (presentational; the route calls the server function)
type EventFormProps = {
  initial?: EventInput                                       // prefill (edit); empty fields when absent
  submitLabel: string                                        // 'Criar evento' | 'Salvar alterações'
  onSubmit: (input: EventInput) => void                      // raw values as typed
  fields?: Partial<Record<EventField, FieldError>>           // last server answer; text per table above
  message?: string                                           // form-level text, e.g. 'Alterações salvas',
                                                             // capacity-below-occupied or cancelled message
  pending?: boolean                                          // disables the submit button
}
EventForm(props: EventFormProps): JSX.Element
// Client files import only types from events.server.ts (`import type`), never values.

// src/lib/format.ts (client-safe, pure)
formatDateTime(date: Date): string        // 'dd/mm/aaaa hh:mm', Brasília
formatPrice(cents: number): string        // 'R$ 49,90'
statusLabel(status: EventStatus): string  // 'Rascunho' | 'Publicado' | 'Cancelado'
toDateTimeLocal(date: Date): string       // 'YYYY-MM-DDTHH:mm', Brasília (edit form prefill)

// src/domain/events.functions.ts (all attach organizerMiddleware)
listMyEventsFn(): Promise<OrganizerEvent[]>                                         // GET
getMyEventFn({ eventId }): Promise<OrganizerEvent>                                  // GET, throws notFound() via requireEventOwner
createEventFn(EventInput): Promise<{ ok: false; error: 'invalid_input'; fields }>   // POST; success throws redirect to /organizador/eventos/<id>
updateEventFn({ eventId, ...EventInput }): Promise<updateEvent result without 'not_found'>   // POST; not_found → thrown notFound()
publishEventFn({ eventId }): Promise<publishEvent result without 'not_found'>       // POST; not_found → thrown notFound()
// Dates cross the server-function boundary as Date (TanStack serializer); if they arrive as string, convert with new Date() in the route and record it in the notes.
```

### Rules for consumers

- Wave 4 server functions that act on one event (check-in, cancel, dashboard) attach
  `organizerMiddleware` and call `requireEventOwner(context.user, eventId)` first.
- **Seat lock**: any write that adds occupied seats or changes capacity takes
  `select ... from events where id = $1 for update` in its transaction before counting with
  `occupiedSeats(tx, eventId)`. F03 purchase (both channels) follows this rule, and F03 proves with
  real concurrent purchases that a capacity edit never ends below the occupied seats (F02 tests only
  the sequential cases).
- Cancellation (F06) sets `status = 'cancelled'`; `updateEvent` and `publishEvent` already reject that
  state.
- Wave 4 sections: fill `src/components/event-sections/CheckInSection.tsx` (F05),
  `CancelSection.tsx` (F06), `DashboardSection.tsx` (F07). Each receives `{ event: OrganizerEvent }`
  and is already rendered by the management page; do not edit the page to add a section.
