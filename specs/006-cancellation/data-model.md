# Data model: F06 Cancellation

No schema change and no migration.

| Table | Used how | Columns |
|---|---|---|
| `events` (F02) | Locked by id and owner; written once | read `id`, `organizer_id`, `status`; write `status` (`published` to `cancelled`) |
| `tickets` (F03) | Changed only through `transitionTickets` | `status`: `confirmed` to `refunded`, `pending` to `cancelled`; `declined` untouched; `checked_in_at` untouched |

State rules:

- `events.status`: `published` to `cancelled` only; `cancelled` is final (F02 already rejects edit and
  publish from it).
- `tickets.status`: allowed pairs come from F03 `ALLOWED_TRANSITIONS`; `cancelled` and `refunded` are
  terminal, so a later gateway answer changes nothing.
