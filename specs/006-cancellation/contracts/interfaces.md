# Interfaces provided by F06

Everything from [F03 interfaces](../../003-storefront-purchase-gateway/contracts/interfaces.md)
still holds.

## Page section

On `GET /organizador/eventos/$eventId` (owner only, F02 guard), `CancelSection` shows, only while the
event is published, a button `Cancelar evento`. Draft and cancelled events: the section renders
nothing.

## Interface texts fixed by F06 (PT-BR)

| Situation | Text |
|---|---|
| Cancel action | `Cancelar evento` |
| Cancel refused (not published, e.g. stale page) | `Somente evento publicado pode ser cancelado` |

## Signatures (fixed; tests assert these shapes)

```ts
// src/domain/cancellation.server.ts
cancelEvent(organizerId: string, eventId: string): Promise<
  | { ok: true; refunded: number; cancelled: number }
  | { ok: false; error: 'not_found' | 'not_cancellable' }>
//   one transaction under the event row lock; ticket changes through transitionTickets only

// src/domain/cancellation.functions.ts
cancelEventFn({ eventId }): Promise<
  | { ok: true; refunded: number; cancelled: number }
  | { ok: false; error: 'not_cancellable' }>
//   POST, organizerMiddleware, requireEventOwner first (non-owner or missing: notFound)
```

## Rules for consumers

- After `cancelEvent`, the event has `status = 'cancelled'` and none of its tickets is `pending` or
  `confirmed`; F07 reads refunded tickets for Estornados and shows zero available seats for it.
