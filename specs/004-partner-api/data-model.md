# Data model: F04 Partner API

No schema change and no migration. F04 reads and writes only through what F01 and F03 created.

| Table | Used how | Columns read or written |
|---|---|---|
| `partner_keys` (F01) | Lookup of `X-Api-Key` | `key` (unique) |
| `events` (F02) | Through `listEventsOnSale()` and `purchaseTicket()` only | none directly |
| `tickets` (F03) | Created through `purchaseTicket()` with `channel = 'partner'`, `participant_id = null`, `buyer_email`; read by id | `id`, `code`, `event_id`, `status`, `checked_in_at` |

## Mappings

| API field | Source |
|---|---|
| events `id` | `events.id` (string, `evt_` prefix) |
| events `startsAt` | `events.starts_at` in `America/Sao_Paulo`, `YYYY-MM-DDTHH:mm:ss-03:00` |
| events `priceCents` | `events.price_cents` |
| events `availableSeats` | `EventOnSale.availableSeats` (capacity minus pending and confirmed, R05) |
| purchase `ticketId`, `code`, `status` | `PurchasedTicket.id`, `.code`, `'pending'` |
| ticket `checkedIn` | `tickets.checked_in_at is not null` |
| ticket `status` | `tickets.status` as stored (`pending`, `confirmed`, `declined`, `cancelled`, `refunded`) |

The database check `tickets_channel_participant_check` already forbids a partner ticket with a
participant (R06).
