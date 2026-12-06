# Data Model: F01 Foundation

F01 creates the whole base schema so that the wave 4 features (F04 to F07) never compete for
structural migrations. F01 only reads and writes `users`, `sessions` and `partner_keys`; `events` and `tickets`
are created empty and operated from F02 and F03 on.

IDs are opaque strings with a prefix (`usr_`, `evt_`, `tkt_`, `pk_`) followed by a random suffix.
All timestamps are `timestamptz`. Money is integer cents.

## users

| Column | Type | Rules |
|---|---|---|
| `id` | text, PK | `usr_` prefix |
| `name` | text | not null, not empty |
| `email` | text | not null, stored lowercased and trimmed, unique |
| `password_hash` | text | not null; never the readable password (FR-009) |
| `role` | enum `user_role` | `participant` or `organizer` |
| `created_at` | timestamptz | default now |

Validation (FR-007): well-formed e-mail, name not empty, password of 8 or more characters.
Organizer rows are created only by the seed (FR-006).

## sessions

| Column | Type | Rules |
|---|---|---|
| `token_hash` | text, PK | SHA-256 of the random token sent in the cookie; the token itself is never stored |
| `user_id` | text, FK `users.id` | not null, on delete cascade |
| `expires_at` | timestamptz | not null, 7 days after login |
| `created_at` | timestamptz | default now |

A session is valid when the row exists and `expires_at` is in the future. Logout deletes the row.

## partner_keys

| Column | Type | Rules |
|---|---|---|
| `id` | text, PK | `pk_` prefix |
| `name` | text | not null (partner label) |
| `key` | text | not null, unique; a test value, documented in the README |
| `created_at` | timestamptz | default now |

## events

| Column | Type | Rules |
|---|---|---|
| `id` | text, PK | `evt_` prefix |
| `organizer_id` | text, FK `users.id` | not null |
| `name` | text | not null |
| `starts_at` | timestamptz | not null |
| `location` | text | not null |
| `capacity` | integer | not null, check `capacity >= 1` (R01) |
| `price_cents` | integer | not null, check `price_cents > 0` (R01) |
| `status` | enum `event_status` | `draft` (default), `published`, `cancelled` (R02, R11) |
| `created_at` | timestamptz | default now |

Index: `(organizer_id)`.

State transitions (enforced from F02 and F06): `draft → published → cancelled`. `cancelled` is
terminal. "Start date in the future" is a rule of the create and edit operations (F02), not a table
constraint, because it depends on the current time.

## tickets

| Column | Type | Rules |
|---|---|---|
| `id` | text, PK | `tkt_` prefix |
| `event_id` | text, FK `events.id` | not null |
| `code` | text | not null, unique, 8 uppercase alphanumeric characters (R09) |
| `channel` | enum `sales_channel` | `storefront` or `partner` (R06) |
| `participant_id` | text, FK `users.id` | null for partner purchases |
| `buyer_email` | text | not null |
| `price_cents` | integer | not null, check `> 0`; price at purchase time (R03) |
| `status` | enum `ticket_status` | `pending` (default), `confirmed`, `declined`, `cancelled`, `refunded` |
| `checked_in_at` | timestamptz | null until check-in; `checkedIn` is `checked_in_at is not null` (R10) |
| `created_at` | timestamptz | default now |

Check: `channel = 'storefront'` requires `participant_id`; `channel = 'partner'` requires it null.

Indexes: `(event_id, status)` for seat accounting and dashboard, `(participant_id)` for "Meus
ingressos".

Occupied seats (R05) are `count(*) where status in ('pending','confirmed')`; nothing is stored as a
counter (constitution III).

## What F01 leaves to later features

- F03 adds the columns the gateway worker needs (for example the scheduled gateway answer), in its
  own migration. Wave 3 is sequential, so there is no migration conflict.
- F04 to F07 are expected to need no structural change.

## Seed (idempotent, FR-004)

Upsert by natural key (`users.email`, `partner_keys.key`), so any number of runs leaves exactly:

| Kind | Identifier |
|---|---|
| Organizer A | `organizador.a@catraca.test` |
| Organizer B | `organizador.b@catraca.test` |
| Participant | `participante@catraca.test` |
| Partner key | one fixed test key |

Passwords and the key value live in the seed script and in the README.
