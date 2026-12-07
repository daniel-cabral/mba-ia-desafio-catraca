# Data model: F07 Dashboard

No schema change and no migration. Read only.

| Number | Source |
|---|---|
| Confirmados | `count(tickets) where event_id = $1 and status = 'confirmed'` |
| Pendentes | `count(tickets) where event_id = $1 and status = 'pending'` |
| Check-ins | `count(tickets) where event_id = $1 and status = 'confirmed' and checked_in_at is not null` |
| Vagas disponíveis | `0` if `events.status = 'cancelled'`, else `events.capacity - occupiedSeats(db, $1)` |
| Receita | `coalesce(sum(tickets.price_cents) where event_id = $1 and status = 'confirmed', 0)`, shown with `formatPrice` |
| Estornados | `count(tickets) where event_id = $1 and status = 'refunded'` |

`declined` and `cancelled` tickets appear in no number.
