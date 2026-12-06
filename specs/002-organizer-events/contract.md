# Evaluation Contract: F02 Organizer events

Agreement between the implementer and the independent evaluator. The evaluator runs with an empty
context, receives only this file and the repository, and writes a new report in
`specs/002-organizer-events/evaluations/<YYYY-MM-DD>-<n>.md` with date, evaluated commit, tool, model
and one verdict with evidence per item below. Reports are never edited after being committed.

## Environment prerequisites

- Linux, macOS or WSL with Docker (Compose v2), Git, bash and curl. Port 3000 free.
- A clean clone of the repository at the commit under evaluation, with no project container and no
  leftover volume (`docker ps` and `docker volume ls` filtered by
  `label=com.docker.compose.project=catraca` are empty; remove if present). Then `./scripts/up.sh`.
- A browser automation tool for the interface items (evidence: screenshot or page text), able to
  capture network requests (status and request body) and to keep separate sessions.
- `WEB=http://localhost:3000`. Seed accounts: see `README.md`. `PSQL="docker compose -p catraca exec -T db psql -U catraca -d catraca -At -c"`.
- Prices: the space after `R$` may be a non-breaking space; compare with whitespace normalized.
- "Tomorrow" below means a date and time at least one day ahead; "past" means at least one minute
  before now. Times are Brasília time.

## Items

| Item | Verification | Expected |
|---|---|---|
| C01 | As organizer A, open `$WEB/organizador`, follow `Meus eventos` | Lands on `/organizador/eventos`; fresh database shows `Você ainda não tem eventos.` |
| C02 | `Novo evento`: name `Show A`, start tomorrow 20:00, location `Teatro`, capacity `10`, price `49,90`; submit | Lands on the management page at `/organizador/eventos/<id>`; shows state `Rascunho` and `R$ 49,90` |
| C03 | `$PSQL "select status, price_cents, capacity from events where name='Show A'"` | `draft\|4990\|10` |
| C04 | Back to `/organizador/eventos` | `Show A` listed with start, location, capacity, price and `Rascunho`, linking to its management page |
| C05 | Create form with start in the past (all else valid); then with start equal to the current minute | Both rejected with `A data de início precisa estar no futuro`; no new row in `events` |
| C06 | Create form, one invalid field at a time: empty name; name of spaces only; empty location; capacity `0`; capacity `1.5`; capacity `abc`; price `0`; price `-5`; price `1.000,00`; price `10,999`; empty start | Each rejected with the field message of `contracts/interfaces.md` naming that field; `select count(*) from events` unchanged |
| C07 | Create form with price `50` and with price `12.5` | Accepted; `price_cents` 5000 and 1250 |
| C08 | Inspect the create form and its request body (network capture) | No field sets the state; every created event is `draft` (C03) |
| C09 | Copy the management address of `Show A`; open it in a new browser session after logging in as A | Same event shown |
| C10 | On the management page of `Show A`, change location to `Teatro Municipal` and save | `Alterações salvas`; page and list show the new location; state still `Rascunho` |
| C11 | On the same page, set the start to the past and save; then empty the name and save | Both rejected with their field messages; `$PSQL "select location, starts_at from events where name='Show A'"` unchanged from C10 |
| C12 | Click `Publicar`; reload | State `Publicado`; `Publicar` no longer offered; DB `status = published` |
| C13 | Edit the published `Show A` price to `60` | Accepted; still `Publicado`; `price_cents = 6000` |
| C14 | Insert tickets for `Show A`: `$PSQL "insert into tickets (id,event_id,code,channel,buyer_email,price_cents,status) select 'tkt_e'\|\|g, e.id, 'code_e'\|\|g, 'partner', 'x@example.com', 6000, s::ticket_status from events e, (values (1,'pending'),(2,'pending'),(3,'confirmed'),(4,'declined'),(5,'cancelled'),(6,'refunded')) v(g,s) where e.name='Show A'"`; then set capacity `2` | Rejected with `A lotação não pode ficar abaixo das vagas ocupadas (3)`; capacity unchanged |
| C15 | Same event: set capacity `3`; then `20` | Both accepted (declined, cancelled and refunded occupy no seat) |
| C16 | Create a second event `Show C`, then `$PSQL "update events set status='cancelled' where name='Show C'"`; on its management page try to save an edit and to publish | Both rejected with `Evento cancelado não pode ser alterado`; row unchanged |
| C17 | As organizer B, open `/organizador/eventos` | `Show A` and `Show C` are not listed |
| C18 | As organizer B, open the address copied in C09; check status of the document request and the page text | HTTP `404`; `Evento não encontrado`; none of name, location, start, capacity, price or state of `Show A`; no element `data-testid="event-management"` |
| C19 | As organizer B, open `/organizador/eventos/evt_doesnotexist` | Same outcome as C18 (status, text), indistinguishable from it |
| C20 | As A, capture the network request of an edit and of `Publicar` on `Show A` (URL, method, body and headers). Replay both with B's session cookie, keeping the browser's `Origin` and other request headers (the framework rejects cross-origin calls with `403` before any check), changing name to `Hacked`; as a control, the same replay with A's cookie succeeds | Both fail; `$PSQL "select name, location, capacity, price_cents, status from events where name in ('Show A','Hacked')"` unchanged from C15 |
| C21 | As the seeded participant, open the address of C09; as visitor run `curl -s -L $WEB/organizador/eventos/<id> \| grep -c 'data-testid="event-management"'` and `curl -s -L $WEB/organizador/eventos/<id> \| grep -c 'Teatro Municipal'` | Participant gets no organizer content; visitor `0` and `0` (sent to login) |
| C22 | Read `src/routes/_organizer/organizador.eventos.$eventId.tsx` and `src/components/event-sections/` | The page renders `CheckInSection`, `CancelSection` and `DashboardSection`, each in its own file, receiving the event |
| C23 | `grep -rn "organizerMiddleware" src/domain/events.functions.ts` and read the file | Every exported server function attaches `organizerMiddleware`; those taking an `eventId` go through the owner check in `src/domain/events.server.ts` |
| C24 | `./scripts/gates.sh; echo $?` | Lint, typecheck and tests run, including `tests/events.test.ts`; exit 0 |

## Mapping: PRD criteria to items

| PRD criterion | Items |
|---|---|
| AC-F02-1 (create with fields; invalid and non-future start rejected on create and edit, R01) | C02, C05, C06, C07, C11 |
| AC-F02-2 (born draft, published only by publish, R02) | C03, C08, C10, C12, C13 |
| AC-F02-3 (management page at own URL, edit and publish, R04) | C02, C09, C10, C12, C22 |
| AC-F02-4 (capacity not below occupied, increase accepted, R03, R05) | C14, C15 |
| AC-F02-5 (own list only; foreign management URL shows no data; no operation succeeds, R13) | C17, C18, C19, C20, C23 |
| XC-01 (F01 → F02: A creates; B, participant and visitor see nothing, R13) | C02, C17, C18, C21 |

Also checked: cancelled events refuse edit and publish (C16, consumed by F06), gates (C24).
The concurrent capacity-versus-purchase case is out of this contract (F03, see plan decision 6).
