# Evaluation Contract: F05 Check-in

Agreement between the implementer and the independent evaluator. The evaluator runs with an empty
context, receives only this file and the repository, and writes a new report in
`specs/005-check-in/evaluations/<YYYY-MM-DD>-<n>.md` with date, evaluated commit, tool, model and one
verdict with evidence per item below. Reports are never edited after being committed.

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
- "Check `X`" means: on the management page of the named event, type `X` in `Código do ingresso`,
  press `Validar` and read the element `data-testid="checkin-result"`.
- **Replaying a request**: capture the browser request of `Validar` (URL, method, body, headers).
  Replays keep the browser's `Origin` and other headers and change only what the item names.
- Codes and event names noted in one item are reused by later items.

## Items

| Item | Verification | Expected |
|---|---|---|
| K01 | As organizer A, create and publish `Porta` (tomorrow, capacity 5, `50`). Sign up participant `P1`; on `/` buy `Porta` with `4000000000000001` (code `C1`) and wait until `/meus-ingressos` shows `confirmado`; buy with `4000000000000004` (code `C2`) and with `4000000000000002` (code `C3`). Open `Porta`'s management page | A `Check-in` section with field `Código do ingresso` and button `Validar` |
| K02 | Check `C1` | `Entrada liberada`; `$PSQL "select status, checked_in_at is not null from tickets where code='C1'"` gives `confirmed\|t` |
| K03 | Check `C1` again; then check ` c1 ` (lower case, spaces around) | `Ingresso já utilizado` both times; `$PSQL "select checked_in_at from tickets where code='C1'"` unchanged from K02 |
| K04 | Check `C2` while it is pending (before 30 s); after `C3` is `recusado`, check `C3` | `Ingresso não confirmado` both times |
| K05 | Check `ZZZZZZZZ`. As organizer B, create and publish `Outra Porta` (tomorrow, capacity 1, `20`); as `P1` buy it with `4000000000000001` (code `C4`), wait for `confirmado`. As A, check `C4` on `Porta` | `Ingresso inválido para este evento` both times; `C4` not checked in |
| K06 | `$PSQL "update events set status='cancelled' where name='Porta'"`; `$PSQL "update tickets set status='refunded' where code='C1'"` (both stand in for F06). Reload `Porta`'s page; check `C1`, then `C4` | Field still available; `C1` gives `Evento cancelado`; `C4` gives `Ingresso inválido para este evento` |
| K07 | As organizer B, open `Porta`'s management URL | No `Check-in` section, no data of `Porta` (F02 guard) |
| K08 | As A, create and publish `Porta 2` (tomorrow, capacity 1, `50`); as `P1` buy it with `4000000000000001` (`C5`), wait for `confirmado`. Capture the `Validar` request for some code on `Porta 2`. Replay it with body code `C5`: with organizer B's session cookie, with the seed participant's, and with no cookie | Each replay is refused (no message from the R10 list in the answer); `$PSQL "select checked_in_at is null from tickets where code='C5'"` gives `t` |
| K09 | Read `src/domain/checkin.server.ts`, `src/domain/checkin.functions.ts`, `tests/checkin.test.ts`; `grep -rnE "checkedInAt\|checked_in_at" src` | The order of the five checks follows R10; the ticket row is locked (`for update`) before deciding; `checkInFn` attaches `organizerMiddleware` and calls `requireEventOwner` before `checkIn`; only `checkin.server.ts` writes `checked_in_at`; the tests cover every result and simultaneous check-ins of one code (exactly 1 `admitted`) |
| K10 | `./scripts/gates.sh; echo $?` | Exit `0` |

## Mapping: PRD criteria to items

| PRD criterion | Items |
|---|---|
| AC-F05-1 (first true situation in order gives the exact message; R10) | K02, K03, K04, K05, K06, K09 |
| AC-F05-2 (`Entrada liberada` marks the check-in once, status stays confirmed; R10) | K02, K03, K09 |
| AC-F05-3 (only the owner checks in; R13) | K07, K08 |
| XC-07 (F02 → F05: field on the management page, non-owner cannot reach it or check in; R04, R13) | K01, K07, K08 |
| XC-08 (F03 → F05: codes from real purchases give the right message; R09, R10) | K02, K04, K05 |

Also checked: gates green (K10).
