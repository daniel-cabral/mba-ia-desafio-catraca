# Evaluation Contract: F03 Storefront, purchase and gateway

Agreement between the implementer and the independent evaluator. The evaluator runs with an empty
context, receives only this file and the repository, and writes a new report in
`specs/003-storefront-purchase-gateway/evaluations/<YYYY-MM-DD>-<n>.md` with date, evaluated commit,
tool, model and one verdict with evidence per item below. Reports are never edited after being
committed.

## Environment prerequisites

- Linux, macOS or WSL with Docker (Compose v2), Git, bash and curl. Port 3000 free.
- A clean clone of the repository at the commit under evaluation, with no project container and no
  leftover volume (`docker ps` and `docker volume ls` filtered by
  `label=com.docker.compose.project=catraca` are empty; remove if present). Then `./scripts/up.sh`.
- A browser automation tool for the interface items (evidence: screenshot or page text), able to
  capture network requests (URL, method, headers and body) and to keep separate sessions.
- `WEB=http://localhost:3000`. Seed accounts: see `README.md`.
  `PSQL="docker compose -p catraca exec -T db psql -U catraca -d catraca -At -c"`.
- Prices: the space after `R$` may be a non-breaking space; compare with whitespace normalized.
- "Tomorrow" means a date and time at least one day ahead. Times are Brasília time.
- **Timing**: record `T0` right after the purchase response arrives; then every 0.5 s run
  `$PSQL "select status from tickets where code='<code>'"` and print the elapsed time since `T0`. The
  page reads the same row, so the first non-`pending` read is the moment the new status is readable.
- **Replaying a purchase**: capture the storefront purchase request in the browser (URL, method,
  body, headers). Replays keep the browser's `Origin` and other headers (the framework answers `403`
  to cross-origin calls before any check) and change only the field named in the item.
- Ticket codes, ids and event ids noted in one item are reused by later items with the names given.

## Items

| Item | Verification | Expected |
|---|---|---|
| C01 | As organizer A, create `Loja Rascunho` (tomorrow, capacity 2, `100`) and leave it as draft; create and publish `Loja Show` (same values) and `Loja Cancelada` (same values); then `$PSQL "update events set status='cancelled' where name='Loja Cancelada'"` | Three rows in `events`, states `draft`, `published`, `cancelled` |
| C02 | Logged out, open `$WEB/` | Only `Loja Show` is listed, with name, start, location, `R$ 100,00` and `Vagas disponíveis: 2`, and the link `Entre para comprar` (to `/entrar?redirect=/`); no element `data-testid="storefront-event"` for the other two |
| C03 | Logged in as organizer A, open `$WEB/` | `Loja Show` listed with no field `Número do cartão` and no button `Comprar` |
| C04 | Sign up a new participant `P1` through `/cadastro`; on `/`, buy `Loja Show` with `4000000000000001`; capture the purchase request (keep it for C13, C14, C20) and its response time | Response time under 1 s; lands on `/meus-ingressos` with one row: `Loja Show`, `pendente`, a code `K1` matching `^[A-Z0-9]{8}$`; `$PSQL "select status, channel, price_cents from tickets where code='K1'"` right after gives `pending\|storefront\|10000` |
| C05 | Timing of `K1` from C04 | First non-pending read is `confirmed` at 2 to 5 s; reloading `/meus-ingressos` then shows `confirmado` |
| C06 | As `P1`, buy `Loja Show` with `4000000000000004` (code `K2`); right after, open `/` | `/` shows `Ingressos esgotados` for `Loja Show` in place of the purchase option, and `Vagas disponíveis: 0` |
| C07 | While `K2` is pending (before 30 s from C06), as organizer A set the capacity of `Loja Show` to `1` | Rejected with `A lotação não pode ficar abaixo das vagas ocupadas (2)`; capacity still 2 |
| C08 | While `K2` is pending, replay the C04 request unchanged (as `P1`) | Refused; the storefront shows `Ingressos esgotados`; `$PSQL "select count(*) from tickets t join events e on e.id=t.event_id where e.name='Loja Show'"` still 2 |
| C09 | Timing of `K2` from C06 | Still `pending` at every read before 30 s; `declined` by 40 s; then `/` shows `Vagas disponíveis: 1` and `/meus-ingressos` shows `recusado` |
| C10 | As organizer A, set capacity of `Loja Show` to `3` and price to `150`; as `P1`, buy it with `4000000000000001` (code `K3`) | Both edits accepted; `$PSQL "select code, price_cents from tickets where code in ('K1','K3') order by code"` gives `K1` 10000 and `K3` 15000 |
| C11 | As organizer A, create and publish `Loja Lenta` (tomorrow, capacity 10, `10`). As `P1` buy it with `4000000000000002` (`K4`), `4000000000009999` (`K5`) and `4000000000000003` (`K6`) | `K4` and `K5` are `declined` at 2 to 5 s each; `K6` is `pending` at every read before 30 s and `confirmed` by 40 s |
| C12 | On `/` as `P1`, buy `Loja Lenta` with each of: `123`, `4000 0000 0000 0001`, `400000000000001` (15 digits), `40000000000000011` (17 digits), `400000000000000a` | Each rejected with `Informe os 16 dígitos do cartão`; `$PSQL "select count(*) from tickets"` unchanged |
| C13 | Replay the C04 request as `P1` with the event id changed to `Loja Rascunho`'s id, then to `Loja Cancelada`'s id | Both refused (`Evento indisponível` or an `event_not_available` result); ticket count unchanged |
| C14 | Replay the C04 request with organizer A's session cookie; then with no cookie | Both fail; ticket count unchanged |
| C15 | Sign up participant `P2`; buy `Loja Lenta` with `4000000000000001` (`K7`). Open `/meus-ingressos` as `P1`, then as `P2` | `P1` sees `K1` to `K6` and not `K7`; `P2` sees only `K7`, with event `Loja Lenta`, its status label and code |
| C16 | Logged out, `curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" $WEB/meus-ingressos` and `curl -s -L $WEB/meus-ingressos \| grep -c 'data-testid="my-ticket"'`; as organizer A open `/meus-ingressos` | Visitor sent to `/entrar`, count `0`; organizer sent to `/` |
| C17 | `$PSQL "insert into tickets (id,event_id,code,channel,participant_id,buyer_email,price_cents,status) select 'tkt_c17'\|\|g, e.id, 'C17CODE'\|\|g, 'storefront', u.id, u.email, 1000, s::ticket_status from events e, users u, (values (1,'cancelled'),(2,'refunded')) v(g,s) where e.name='Loja Lenta' and u.email='<P1 e-mail>'"`; reload `/meus-ingressos` as `P1` | Labels `pendente` or `confirmado`, `recusado`, `cancelado` and `estornado` all appear on the page, in lower case as written |
| C18 | As `P1`, buy `Loja Lenta` with `4000000000000003` (`K8`); within 10 s run `$PSQL "update tickets set status='cancelled' where code='K8'"` (stands in for F06); read `K8` at 45 s | Still `cancelled` (the late gateway answer changed nothing) |
| C19 | As `P1`, buy `Loja Lenta` with `4000000000000003` (`K9`); within 10 s run `docker compose -p catraca restart worker`; read `K9` at 40 s | `confirmed` |
| C20 | As organizer A, create and publish `Rajada 1` (tomorrow, capacity 5, `10`). Replay the C04 request 30 times in parallel as `P1` with the event id of `Rajada 1` (e.g. `seq 30 \| xargs -P 30 -I{} curl ...`). Then `$PSQL "select count(*) from tickets t join events e on e.id=t.event_id where e.name='Rajada 1' and t.status in ('pending','confirmed')"`. Repeat with a new event `Rajada 2` | Exactly `5` for each event, and `/` shows `Ingressos esgotados` for both |
| C21 | `$PSQL "select count(*), count(distinct code) from tickets"`; `$PSQL "select count(*) from tickets t where row_to_json(t)::text ~ '[0-9]{16}'"` | The two counts are equal; `0` (no card number stored) |
| C22 | `grep -rn "insert(tickets)" src`; `grep -rnE "update\(tickets\)" src`; read `src/domain/tickets.server.ts` | Ticket insert only in `src/domain/purchases.server.ts`; ticket updates only in `src/domain/tickets.server.ts`; `ALLOWED_TRANSITIONS` allows exactly pending to confirmed, declined, cancelled and confirmed to refunded |
| C23 | Read `src/domain/purchases.functions.ts` and `src/domain/purchases.server.ts` | `purchaseTicketFn` and `listMyTicketsFn` attach `participantMiddleware`; `purchaseTicket` locks the event row (`for update`) before counting occupied seats |
| C24 | `docker compose -p catraca ps --format '{{.Service}} {{.State}}'`; then `./scripts/down.sh` and `docker ps --filter label=com.docker.compose.project=catraca -q \| wc -l`; then `./scripts/up.sh` | `worker running` listed; after down `0`; up again succeeds with `worker running` |
| C25 | Read `tests/purchases.test.ts`; `./scripts/gates.sh; echo $?` | The test fires 30 concurrent purchases at a fresh event of capacity 5 in at least 5 rounds expecting 5 created and 25 `sold_out`, and races purchases against a capacity reduction in several rounds; gates exit 0 |

## Mapping: PRD criteria to items

| PRD criterion | Items |
|---|---|
| AC-F03-1 (storefront without login lists only published, non-cancelled, R02) | C01, C02 |
| AC-F03-2 (16-digit card, born pending, holds a seat, answer without waiting, R05, R06) | C04, C06, C12 |
| AC-F03-3 (gateway table and windows, decline frees seat, R08) | C05, C09, C11, C19 |
| AC-F03-4 (no seat: refused, `Ingressos esgotados`, R07) | C06, C08 |
| AC-F03-5 (30 concurrent on capacity 5, never above capacity, repeated, R05, R07) | C20, C25 |
| AC-F03-6 ("Meus ingressos" event, label, code, own only; unique codes; labels, R09) | C04, C15, C16, C17, C21 |
| AC-F03-7 (price stored at purchase, R03) | C10 |
| AC-F03-8 (illegal transitions rejected, terminal states, R08, R11) | C18, C22 |
| XC-02 (F01 → F03: signed-up account buys, ticket only in its "Meus ingressos", R06, R09) | C04, C15 |
| XC-03 (F02 → F03: published on sale, draft not; capacity below occupied rejected after real purchases; price change only for later tickets, R02, R03, R05) | C01, C02, C07, C10, C13 |

Also checked: organizers cannot buy (C03, C14), worker survives restart (C19, FR-015), worker lifecycle
in the harness (C24), card number not stored (C21), single purchase path and middleware (C22, C23).
