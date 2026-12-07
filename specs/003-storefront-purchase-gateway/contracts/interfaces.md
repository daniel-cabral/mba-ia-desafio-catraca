# Interfaces provided by F03

What F04 to F07 and the evaluator can rely on. Everything from
[F02 interfaces](../../002-organizer-events/contracts/interfaces.md) still holds.

## Pages

| Path | Behavior |
|---|---|
| `GET /` | Storefront, no login needed. Lists events on sale ordered by start: name, start, location, price, `Vagas disponíveis: N`. Per event: participant sees field `Número do cartão` and button `Comprar`; visitor sees link `Entre para comprar` (to `/entrar?redirect=/`); organizer sees no purchase option. Zero seats: `Ingressos esgotados` in place of the purchase option. Empty state: `Nenhum evento à venda no momento.` |
| `GET /meus-ingressos` | Participant only (visitor sent to `/entrar`, organizer to `/`). One row per own ticket, newest first: event name, status label, code. Empty state: `Você ainda não tem ingressos.` |

Each storefront event element carries `data-testid="storefront-event"` and `data-event-id="<id>"`;
each ticket row carries `data-testid="my-ticket"`.

## Interface texts fixed by F03 (PT-BR)

| Situation | Text |
|---|---|
| Ticket status labels | `pendente`, `confirmado`, `recusado`, `cancelado`, `estornado` |
| Sold out (list and refused purchase) | `Ingressos esgotados` |
| Card not 16 digits | `Informe os 16 dígitos do cartão` |
| Event no longer on sale | `Evento indisponível` |

## Server-side building blocks

### Domain signatures (fixed; tests assert these shapes)

```ts
type TicketStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'refunded'
type GatewayOutcome = 'approved' | 'declined'
type Buyer =
  | { channel: 'storefront'; participantId: string; email: string }
  | { channel: 'partner'; email: string }
type PurchaseError = 'invalid_request' | 'event_not_available' | 'sold_out'
type PurchasedTicket = { id: string; code: string; eventId: string; status: 'pending' }
type EventOnSale = {
  id: string; name: string; startsAt: Date; location: string
  priceCents: number; availableSeats: number
}
type MyTicket = { id: string; code: string; status: TicketStatus; eventName: string; createdAt: Date }

// src/domain/gateway.ts (pure, no database)
simulateGateway(cardNumber: string, random?: () => number): { outcome: GatewayOutcome; delayMs: number }
//   final 0001 → approved, 0002 → declined: delayMs in [2000, 4500]
//   final 0003 → approved, 0004 → declined: delayMs in [30000, 39500]
//   any other final → declined, delayMs in [2000, 4500]
isValidCardNumber(cardNumber: string): boolean   // exactly 16 ASCII digits

// src/domain/tickets.server.ts (the only writer of tickets.status after insert)
ALLOWED_TRANSITIONS: Record<TicketStatus, readonly TicketStatus[]>
//   pending → confirmed | declined | cancelled; confirmed → refunded; others → none
transitionTickets(tx: Database | Transaction, from: TicketStatus, to: TicketStatus, where: SQL): Promise<string[]>
//   throws Error on a pair not in ALLOWED_TRANSITIONS; updates rows with status = from AND where;
//   returns the ids it changed
resolveDueTickets(now?: Date): Promise<{ confirmed: string[]; declined: string[] }>
//   pending tickets with gateway_due_at <= now take their gateway_outcome

// src/domain/purchases.server.ts
purchaseTicket(input: { eventId: string; cardNumber: string; buyer: Buyer }, now?: Date): Promise<
  | { ok: true; ticket: PurchasedTicket }
  | { ok: false; error: PurchaseError }>
//   checks in this order: invalid_request (card not 16 digits; partner e-mail malformed or empty),
//   event_not_available (missing, draft or cancelled), sold_out. Takes the event row lock.
listEventsOnSale(): Promise<EventOnSale[]>               // published only, ordered by startsAt ascending
listMyTickets(participantId: string): Promise<MyTicket[]> // newest first

// src/domain/purchases.functions.ts
listEventsOnSaleFn(): Promise<EventOnSale[]>                                  // GET, no middleware (public)
purchaseTicketFn({ eventId, cardNumber }): Promise<{ ok: false; error: PurchaseError }>
//   POST, participantMiddleware; success throws redirect to /meus-ingressos
listMyTicketsFn(): Promise<MyTicket[]>                                        // GET, participantMiddleware

// src/lib/format.ts (added)
ticketStatusLabel(status: TicketStatus): string   // 'pendente' | 'confirmado' | 'recusado' | 'cancelado' | 'estornado'
```

`SQL` is drizzle-orm's `SQL` type; `Database` and `Transaction` are the F02 types. Dates cross the
server-function boundary as `Date` (as in F02).

### Rules for consumers

- **F04** calls `purchaseTicket` with `buyer: { channel: 'partner', email }` and maps the errors to
  `422`, `404` and `409`; it builds `GET /api/partner/events` from `listEventsOnSale()`
  (`priceCents`, `availableSeats`). It never inserts tickets itself.
- **F06** changes ticket status only with `transitionTickets(tx, 'pending', 'cancelled', ...)` and
  `transitionTickets(tx, 'confirmed', 'refunded', ...)`, inside the transaction that sets the event to
  `cancelled` and holds its row lock. The worker never overrides those states.
- **F05 and F07** read tickets directly; they do not change `status` (F05 sets only
  `checked_in_at`).
- The worker runs as the Compose service `worker`; consumers do not start their own.
