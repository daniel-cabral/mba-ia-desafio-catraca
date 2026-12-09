# Evaluation Contract: F07 Dashboard

Agreement between the implementer and the independent evaluator. The evaluator runs with an empty
context, receives only this file and the repository, and writes a new report in
`specs/007-dashboard/evaluations/<YYYY-MM-DD>-<n>.md` with date, evaluated commit, tool, model and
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
- Prices: the space after `R$` may be a non-breaking space; compare with whitespace normalized.
- "Tomorrow" means a date and time at least one day ahead.
- "The dashboard reads `a, b, c, d, e, f`" means the elements `dashboard-confirmed`,
  `dashboard-pending`, `dashboard-checkins`, `dashboard-available`, `dashboard-revenue`,
  `dashboard-refunded` show those values, under the labels `Confirmados`, `Pendentes`, `Check-ins`,
  `Vagas disponíveis`, `Receita`, `Estornados`.
- **Replaying a request**: capture the browser request of the dashboard (URL, method, headers).
  Replays keep the browser's `Origin` and other headers and change only what the item names.

## Items

| Item | Verification | Expected |
|---|---|---|
| D01 | As organizer A, create and publish `Painel Show` (tomorrow, capacity 2, `100`); open its management page | Section `Painel`; the dashboard reads `0, 0, 0, 2, R$ 0,00, 0` |
| D02 | Sign up participant `P1`; on `/` buy `Painel Show` with `4000000000000001` (`K1`) and wait for `confirmado`. As A, on the management page set capacity `3` and price `150`, press `Salvar alterações`, and read the dashboard without reloading | The dashboard reads `1, 0, 0, 2, R$ 100,00, 0` after the save, with no manual reload |
| D03 | As `P1`, buy `Painel Show` with `4000000000000001` (`K2`) and `4000000000000004` (`K3`); wait until `K2` is `confirmado`; reload the management page before 30 s from `K3` | `2, 1, 0, 0, R$ 250,00, 0` |
| D04 | `$PSQL "update tickets set checked_in_at=now() where code='K1'"` (stands in for F05); reload | `2, 1, 1, 0, R$ 250,00, 0` |
| D05 | After `K3` is `recusado` (about 40 s), reload | `2, 0, 1, 1, R$ 250,00, 0` |
| D06 | `$PSQL "update events set status='cancelled' where name='Painel Show'"` and `$PSQL "update tickets set status='refunded' where code in ('K1','K2')"` (stand in for F06); reload | `0, 0, 0, 0, R$ 0,00, 2` |
| D07 | As organizer B, open `Painel Show`'s management URL | No `Painel`, no number of `Painel Show` (F02 guard) |
| D08 | Replay the dashboard request captured in D01 with organizer B's session cookie, with the seed participant's, and with no cookie | Each refused; no dashboard number in any answer |
| D09 | Compare each number of D03 to D06 with `$PSQL "select t.status, t.checked_in_at is not null, t.price_cents from tickets t join events e on e.id=t.event_id where e.name='Painel Show'"` taken at the same moment; read `src/domain/dashboard.server.ts`, `src/domain/dashboard.functions.ts`, `tests/dashboard.test.ts` | Every number matches the R12 definition over those rows; numbers are computed by queries at read time (no stored counter); Vagas disponíveis uses `occupiedSeats` and is `0` for a cancelled event; `getEventDashboardFn` attaches `organizerMiddleware` and calls `requireEventOwner` first; the tests cover every status, a checked-in ticket, two prices and a cancelled event |
| D10 | `./scripts/gates.sh; echo $?` | Exit `0` |

## Mapping: PRD criteria to items

| PRD criterion | Items |
|---|---|
| AC-F07-1 (six numbers matching ticket state at read time, Receita in reais; R05, R12) | D01, D03, D04, D05, D06, D09 |
| AC-F07-2 (Receita sums the stored price of confirmed tickets only; R03, R12) | D03, D06, D09 |
| AC-F07-3 (only the owner sees the dashboard; R13) | D07, D08 |
| XC-11 (F02 → F07: dashboard on the management page; capacity edit reflected in Vagas disponíveis; R04, R12) | D01, D02 |
| XC-12 (F03 → F07: real purchases at two prices sum in Receita; pending counts until the gateway answers; declined counts nowhere; R03, R08, R12) | D03, D05 |

Also checked: gates green (D10).
