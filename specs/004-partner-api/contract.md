# Evaluation Contract: F04 Partner API

Agreement between the implementer and the independent evaluator. The evaluator runs with an empty
context, receives only this file and the repository, and writes a new report in
`specs/004-partner-api/evaluations/<YYYY-MM-DD>-<n>.md` with date, evaluated commit, tool, model and
one verdict with evidence per item below. Reports are never edited after being committed.

## Environment prerequisites

- Linux, macOS or WSL with Docker (Compose v2), Git, bash and curl. Port 3000 free.
- A clean clone of the repository at the commit under evaluation, with no project container and no
  leftover volume (`docker ps` and `docker volume ls` filtered by
  `label=com.docker.compose.project=catraca` are empty; remove if present). Then `./scripts/up.sh`.
- A browser automation tool for the organizer and storefront steps (evidence: screenshot or page
  text).
- `WEB=http://localhost:3000`, `API=http://localhost:3000`, `KEY=pk_test_catraca_parceiro` (README).
  Seed accounts: see `README.md`.
  `PSQL="docker compose -p catraca exec -T db psql -U catraca -d catraca -At -c"`.
- `H=(-H "X-Api-Key: $KEY" -H "Content-Type: application/json")`. Every API call prints status and
  body: `curl -s -w ' %{http_code}\n' "${H[@]}" ...`.
- "Tomorrow" means a date and time at least one day ahead. Times are Brasília time.
- **Timing**: record `T0` right after the API response arrives; then every 0.5 s read
  `GET $API/api/partner/tickets/<id>` and print the elapsed time since `T0`.
- Ids and codes noted in one item are reused by later items with the names given.

## Items

| Item | Verification | Expected |
|---|---|---|
| P01 | For each route (`GET $API/api/partner/events`, `POST $API/api/partner/events/x/purchases` with body `{"cardNumber":"123"}`, `GET $API/api/partner/tickets/x`) call with no `X-Api-Key`, with an empty `X-Api-Key` (`-H "X-Api-Key;"`), and with `X-Api-Key: wrong` (9 calls) | Each answers `401` with body exactly `{"error":"unauthorized"}` |
| P02 | Same three routes with `$KEY` | None answers `401` |
| P03 | As organizer A, create `Api Rascunho` (tomorrow at 21:00, capacity 2, `100`) and leave it as draft; create and publish `Api Show` (same values) and `Api Cancelada` (same values), then `$PSQL "update events set status='cancelled' where name='Api Cancelada'"`. Call `GET /api/partner/events` | `200`; `Api Show` is listed, the other two are not; its object has exactly the keys `id`, `name`, `startsAt`, `priceCents`, `availableSeats`; `id` is a string (note it as `$E1`), `startsAt` matches `^\d{4}-\d{2}-\d{2}T21:00:00-03:00$`, `priceCents` is `10000`, `availableSeats` is `2` |
| P04 | As organizer A, create and publish `Api Edit` (tomorrow, capacity 2, `100`); then edit it to capacity `4` and price `150`; call the listing | `Api Edit` shows `priceCents` `15000` and `availableSeats` `4` |
| P05 | `POST /api/partner/events/$E1/purchases` with `{"buyerEmail":"t1@example.com","cardNumber":"4000000000000001"}`; time the request; note `ticketId` as `$T1`; time `$T1` | `202`, answered in under 1 s, body has exactly `ticketId`, `code` (matches `^[A-Z0-9]{8}$`), `status` `"pending"`; first non-pending read of `$T1` is `confirmed` within 5 s; `$PSQL "select channel, participant_id is null, buyer_email from tickets where id='$T1'"` gives `partner\|t\|t1@example.com` |
| P06 | Sign up a new participant `P1` through `/cadastro`, buy `Api Show` on `/` with `4000000000000001` (code `K1`). Call the listing; `POST` a purchase on `$E1` with card `4000000000000001`; open `/` as `P1`; then `GET /api/partner/tickets/<id of K1>` (id from `$PSQL "select id from tickets where code='K1'"`) | Listing shows `Api Show` with `availableSeats` `0`; the purchase answers `409 {"error":"sold_out"}`; `/` shows `Ingressos esgotados` for `Api Show`; the ticket route answers `200` with exactly `ticketId`, `code` `K1`, `eventId` `$E1`, `status`, `checkedIn` `false` |
| P07 | As organizer A, create and publish `Api Recusa` (tomorrow, capacity 1, `100`); buy it through the API with `4000000000000002` (`$T2`); call the listing right after; time `$T2`; call the listing again | First listing shows `availableSeats` `0`; `$T2` is `declined` at 2 to 5 s; second listing shows `availableSeats` `1` |
| P08 | On `$E1`, `POST` each body: `{"buyerEmail":"a@example.com","cardNumber":"123"}`; `{"buyerEmail":"a@example.com","cardNumber":4000000000000001}`; `{"cardNumber":"4000000000000001"}`; `{"buyerEmail":"a@example.com"}`; `{"buyerEmail":"nope","cardNumber":"4000000000000001"}`; `not json`; then the first body on event id `nope`. Count tickets before and after with `$PSQL "select count(*) from tickets"` | Each answers `422` with exactly `{"error":"invalid_request"}`; ticket count unchanged |
| P09 | `POST` `{"buyerEmail":"a@example.com","cardNumber":"4000000000000001"}` on event id `nope`, on the id of `Api Rascunho` and on the id of `Api Cancelada` | Each answers `404` with exactly `{"error":"event_not_available"}`; ticket count unchanged |
| P10 | `GET /api/partner/tickets/nope`; then `$PSQL "update tickets set checked_in_at=now() where id='$T1'"` (stands in for F05) and `GET /api/partner/tickets/$T1` | First answers `404` with exactly `{"error":"ticket_not_found"}`; second answers `200` with `status` `confirmed` and `checkedIn` `true` |
| P11 | As organizer A, create and publish `Rajada API 1` (tomorrow, capacity 5, `10`), take its id from the listing (`$E4`) and run flow step 15 of `ENUNCIADO.md` (30 parallel purchases with `xargs -P 30`, card `4000000000000001`); after 10 s run `$PSQL "select t.status, count(*) from tickets t join events e on e.id=t.event_id where e.name='Rajada API 1' group by t.status"`. Repeat with `Rajada API 2` | For each event: exactly `5 202` and `25 409`; after 10 s exactly 5 tickets, all `confirmed` |
| P12 | `./scripts/load.sh; echo "exit $?"` on the running stack | Prints one result line per burst round (5) and per spread event (10), each passing; exit `0` |
| P13 | `curl -s -D - -o /dev/null "$API/api/partner/events"` and `curl -s -D - -o /dev/null "${H[@]}" "$API/api/partner/tickets/nope"` | Both `Content-Type` headers are `application/json` |
| P14 | Read `src/domain/partner.server.ts`, the three files under `src/routes/api/partner/`, `tests/partner.test.ts`; `grep -rn "insert(tickets)" src` | API purchases go through `purchaseTicket` with `channel: 'partner'`; ticket insert only in `src/domain/purchases.server.ts`; route files only forward to the module; the test fires 30 concurrent purchases at a new event of capacity 5 in at least 2 rounds expecting 5 `202` and 25 `409` |
| P15 | `./scripts/gates.sh; echo $?` | Exit `0` |

## Mapping: PRD criteria to items

| PRD criterion | Items |
|---|---|
| AC-F04-1 (no key or invalid key: `401 unauthorized` on the three routes) | P01 |
| AC-F04-2 (listing fields, formats, only events on sale, `availableSeats` per R05; R02, R05) | P03, P06, P07 |
| AC-F04-3 (`202` pending; error order `422`, `404`, `409`; R02, R06, R07) | P05, P06, P08, P09 |
| AC-F04-4 (ticket route fields, `ticket_not_found`) | P06, P10 |
| AC-F04-5 (30 simultaneous purchases on capacity 5 in two rounds, confirmed within 10 s; R07, R08) | P11, P14 |
| AC-F04-6 (API purchases not linked to a participant; R06) | P05 |
| AC-F04-7 (load script burst and spread; R05, R07, R08) | P12 |
| XC-04 (F01 → F04: seeded key authenticates, any other value `401`) | P01, P02 |
| XC-05 (F02 → F04: published event listed with price and seats, draft not, edits reflected; R02, R03) | P03, P04 |
| XC-06 (F03 → F04: shared seats, `409` and `Ingressos esgotados`, decline frees seat, storefront ticket readable; R05, R06, R07, R08) | P06, P07 |

Also checked: every answer is JSON (P13, FR-008), gates green (P15).
