# Interfaces provided by F04

What F08 and the evaluator can rely on. Everything from
[F03 interfaces](../../003-storefront-purchase-gateway/contracts/interfaces.md) still holds.

## HTTP routes (fixed by the brief)

All routes require `X-Api-Key`; missing, empty or unknown key answers `401 {"error":"unauthorized"}`
before any other check. Every answer is JSON.

| Route | Success | Errors (in check order) |
|---|---|---|
| `GET /api/partner/events` | `200` array of `{ id, name, startsAt, priceCents, availableSeats }`, events published and not cancelled, ordered by `startsAt` | none |
| `POST /api/partner/events/{eventId}/purchases` body `{ buyerEmail, cardNumber }` | `202 { ticketId, code, status: "pending" }` | `422 invalid_request`, `404 event_not_available`, `409 sold_out` |
| `GET /api/partner/tickets/{ticketId}` | `200 { ticketId, code, eventId, status, checkedIn }` | `404 ticket_not_found` |

## Server-side building blocks

### Signatures (fixed; tests assert these shapes)

```ts
// src/domain/partner.server.ts
authenticatePartner(request: Request): Promise<boolean>
//   true only when X-Api-Key is non-empty and equals a partner_keys.key
handleListEvents(request: Request): Promise<Response>
handlePurchase(request: Request, eventId: string): Promise<Response>
handleGetTicket(request: Request, ticketId: string): Promise<Response>
//   each answers 401 first when authenticatePartner is false;
//   error bodies are exactly { error: string }

// src/lib/format.ts (added)
toIsoWithOffset(date: Date): string   // "2026-12-05T21:00:00-03:00", America/Sao_Paulo
```

### Route files

| File | Route id | Handler |
|---|---|---|
| `src/routes/api/partner/events.ts` | `/api/partner/events` | `GET: ({ request }) => handleListEvents(request)` |
| `src/routes/api/partner/events/$eventId/purchases.ts` | `/api/partner/events/$eventId/purchases` | `POST: ({ request, params }) => handlePurchase(request, params.eventId)` |
| `src/routes/api/partner/tickets/$ticketId.ts` | `/api/partner/tickets/$ticketId` | `GET: ({ request, params }) => handleGetTicket(request, params.ticketId)` |

Route files import the domain module dynamically inside the handler, as `src/routes/api/health.ts`
does with the database client, so no server code reaches the client bundle.

### Rules for consumers

- **F08** checks API purchases against capacity, dashboard, check-in and cancellation through these
  routes only.
- `checkedIn` follows `tickets.checked_in_at`, written by F05; F04 needs no change for it.
- A cancelled event (F06) leaves the listing and answers `404 event_not_available` through
  `purchaseTicket`; F04 needs no change for it.
