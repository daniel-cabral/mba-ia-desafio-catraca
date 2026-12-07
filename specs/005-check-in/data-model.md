# Data model: F05 Check-in

No schema change and no migration.

| Table | Used how | Columns |
|---|---|---|
| `tickets` (F01, F03) | Locked and read by `code` and `event_id`; written only on `admitted` | read `id`, `code`, `event_id`, `status`, `checked_in_at`; write `checked_in_at` (from null to the check-in time, once) |
| `events` (F02) | Read for `status` | `status` |

Rules:

- `tickets.checked_in_at` is null until the first `admitted`; it is never cleared or overwritten.
- `tickets.status` is not written by F05 (F03 transition module stays its only writer).
- `checkedIn` in the partner API and Check-ins in the dashboard both derive from
  `tickets.checked_in_at is not null`.
