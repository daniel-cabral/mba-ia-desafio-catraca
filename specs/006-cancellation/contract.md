# Evaluation Contract: F06 Cancellation

Agreement between the implementer and the independent evaluator. The evaluator runs with an empty
context, receives only this file and the repository, and writes a new report in
`specs/006-cancellation/evaluations/<YYYY-MM-DD>-<n>.md` with date, evaluated commit, tool, model and
one verdict with evidence per item below. Reports are never edited after being committed.

## Environment prerequisites

- Linux, macOS or WSL with Docker (Compose v2), Git, bash and curl. Port 3000 free.
- A clean clone of the repository at the commit under evaluation, with no project container and no
  leftover volume (`docker ps` and `docker volume ls` filtered by
  `label=com.docker.compose.project=catraca` are empty; remove if present). Then `./scripts/up.sh`.
- A browser automation tool (evidence: screenshot or page text), able to capture network requests
  (URL, method, headers and body) and to keep separate sessions.
- `WEB=http://localhost:3000`. Seed accounts: see `README.md`.
  `PSQL="docker compose -p catraca exec -T db psql -U catraca -d catraca -At -c"`.
- "Tomorrow" means a date and time at least one day ahead.
- **Timing**: record `T0` at the moment named by the item; then every 0.5 s run
  `$PSQL "select status from tickets where code='<code>'"` and print the elapsed time since `T0`.
- **Replaying a request**: capture the browser request of `Cancelar evento` (URL, method, body,
  headers). Replays keep the browser's `Origin` and other headers and change only what the item
  names.
- Codes and event names noted in one item are reused by later items.

## Items

| Item | Verification | Expected |
|---|---|---|
| X01 | As organizer A, create `Fim Rascunho` (tomorrow, capacity 5, `50`) and leave it as draft; create and publish `Fim Show` (same values). Open both management pages | `Fim Rascunho` has no `Cancelar evento`; `Fim Show` has `Cancelar evento` |
| X02 | Sign up participant `P1`; on `/` buy `Fim Show` with `4000000000000003` (code `K5`), then with `4000000000000001` (code `K6`), and with `4000000000000002` (code `K7`); wait until `K6` is `confirmed` and `K7` `declined`. Before 30 s from the `K5` purchase, press `Cancelar evento` on `Fim Show` (record `T0`) | Page shows state `Cancelado` and no `Cancelar evento`; `$PSQL "select status from events where name='Fim Show'"` gives `cancelled` |
| X03 | Timing of `K6` and `K5` from `T0`; `$PSQL "select status from tickets where code='K7'"` | `K6` is `refunded` and `K5` is `cancelled` within 10 s; `K7` stays `declined`; `/meus-ingressos` as `P1` shows `estornado`, `cancelado`, `recusado` |
| X04 | Open `/` logged out; as `P1`, replay the storefront purchase request (captured in X02) for `Fim Show`; `$PSQL "select count(*) from tickets t join events e on e.id=t.event_id where e.name='Fim Show'"` before and after | `Fim Show` not listed; the purchase is refused; count unchanged |
| X05 | Open `Fim Show`'s management page. Then, as A on `Fim Rascunho` (X01), capture the `Salvar alterações` request; replay it with the event id of `Fim Show` and a new name; `$PSQL "select name, status from events where name like 'Fim Show%'"` | No edit form and no `Publicar` on `Fim Show`'s page; the replay is rejected (`event_cancelled`); name unchanged, status `cancelled` |
| X06 | Read `K5` 45 s after its purchase | Still `cancelled` (the slow approval changed nothing) |
| X07 | As organizer B, open `Fim Show`'s management URL | No `Cancelar evento`, no data of `Fim Show` (F02 guard) |
| X08 | As organizer A, create and publish `Fim Alvo` (tomorrow, capacity 5, `50`). Replay the X02 cancel request with the event id of `Fim Alvo`: with organizer B's session cookie, with the seed participant's, and with no cookie. Then, as A, replay it for `Fim Rascunho` | The three replays for `Fim Alvo` are refused and `$PSQL "select status from events where name='Fim Alvo'"` stays `published`; the one for `Fim Rascunho` is refused (`not_cancellable`) and it stays `draft` |
| X09 | Read `src/domain/cancellation.server.ts`, `src/domain/cancellation.functions.ts`, `tests/cancellation.test.ts`; `grep -rnE "update\(tickets\)" src` | `cancelEvent` locks the event row (`for update`) and changes tickets only through `transitionTickets` in the same transaction; ticket updates only in `src/domain/tickets.server.ts`; `cancelEventFn` attaches `organizerMiddleware` and calls `requireEventOwner` first; the tests cover each ticket status, the refused states and purchases racing the cancel in several rounds |
| X10 | `./scripts/gates.sh; echo $?` | Exit `0` |

## Mapping: PRD criteria to items

| PRD criterion | Items |
|---|---|
| AC-F06-1 (owner cancels a published event; irreversible, no edit or republish; R11) | X01, X02, X05, X08 |
| AC-F06-2 (off the storefront, zero seats, refuses purchases; R02, R05, R11) | X04, X09 |
| AC-F06-3 (within 10 s confirmed to refunded, pending to cancelled; R11) | X03 |
| AC-F06-4 (late gateway answer changes nothing; R11) | X06 |
| AC-F06-5 (only the owner cancels; R13) | X07, X08 |
| XC-09 (F02 → F06: action on the management page; edit and publish rejected after cancelling; R04, R11) | X01, X05 |
| XC-10 (F03 → F06: real slow pending and confirmed tickets become cancelled and refunded within 10 s, late answer ignored, event leaves the storefront; R08, R11) | X02, X03, X04, X06 |

Also checked: gates green (X10). Zero available seats of a cancelled event are shown by the F07
dashboard and the F04 listing; F06 guarantees no ticket of the event stays pending or confirmed (X03,
X09).
