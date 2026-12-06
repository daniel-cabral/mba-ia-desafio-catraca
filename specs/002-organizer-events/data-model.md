# Data Model: F02 Organizer events

No schema change. F02 reads and writes `events` and reads `tickets`, both created by F01
([F01 data-model](../001-foundation/data-model.md)). No migration.

## events (as used by F02)

| Column | Set by F02 | Rules |
|---|---|---|
| `id` | create | `evt_` prefix (`newId`) |
| `organizer_id` | create | the logged-in organizer; never changed |
| `name` | create, edit | trimmed, not empty |
| `starts_at` | create, edit | strictly in the future at save time (R01); input read as `-03:00` |
| `location` | create, edit | trimmed, not empty |
| `capacity` | create, edit | integer >= 1 (DB check); on edit also >= occupied seats (R03) |
| `price_cents` | create, edit | integer > 0 (DB check); from reais with at most 2 decimals |
| `status` | create, publish | `draft` on create; `published` only by publish |

## State transitions

```text
draft ──publish──▶ published ──cancel (F06)──▶ cancelled
  │                    │
  └── edit (stays) ────┘── edit (stays)          cancelled: edit and publish rejected
```

- Create always yields `draft` (R02); the input has no status field.
- Publish: `draft` to `published`; `published` stays `published` (no error); `cancelled` is rejected
  with `event_cancelled`.
- Edit: allowed in `draft` and `published`, never changes `status`; rejected in `cancelled`.

## Occupied seats (R05)

`occupied = count(tickets where event_id = $id and status in ('pending','confirmed'))`.
`declined`, `cancelled` and `refunded` occupy nothing. Computed at read time, never stored
(constitution III). Counted inside the edit transaction after `select ... for update` on the event
row ([research.md R4](research.md)).

## Validation summary

| Field | Rejected when | Field key |
|---|---|---|
| name | empty after trim | `name` |
| start | missing, unparseable, or not later than now | `startsAt` |
| location | empty after trim | `location` |
| capacity | not a whole number, or < 1 | `capacity` |
| price | not `\d+([.,]\d{1,2})?`, or 0 | `price` |
| capacity (edit) | < occupied seats | (error `capacity_below_occupied`) |

All invalid fields are reported together; nothing is written when any fails.
