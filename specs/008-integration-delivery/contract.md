# Evaluation Contract: F08 Integration and delivery

Agreement between the implementer and the independent evaluator. The evaluator runs with an empty
context, receives only this file and the repository, and writes a new report in
`specs/008-integration-delivery/evaluations/<YYYY-MM-DD>-<n>.md` (evidence in
`<YYYY-MM-DD>-<n>-evidence/`) with date, evaluated commit, tool, model and one verdict with evidence
per item below. Reports are never edited after being committed.

## Environment prerequisites

- Linux, macOS or WSL with Docker (Compose v2), Git, bash, curl and `gh` (read access to the public
  repository). Port 3000 free.
- No project container and no leftover volume before the clone (`docker ps -a` and
  `docker volume ls` filtered by `label=com.docker.compose.project=catraca` are empty; remove if
  present).
- A clean clone from GitHub into an empty folder, checked out at the commit under evaluation, made
  inside Linux/WSL (not on a Windows checkout).
- A browser automation tool (evidence: screenshot or page text) that keeps separate sessions per
  account.
- From `README.md`: `$WEB`, `$API`, `$KEY` and the seed accounts.
  `PSQL="docker compose -p catraca exec -T db psql -U catraca -d catraca -At -c"`.
- Default gateway mode: no environment variable that shortens gateway delays.
- Prices: the space after `R$` may be a non-breaking space; compare with whitespace normalized.
- "Step N" means step N of "Fluxo do avaliador" in `ENUNCIADO.md`, run as written there, with its
  own commands, names and deadlines. Record a timestamp for every timed action of steps 6 to 8 and
  12 to 14.

## Items

| Item | Verification | Expected |
|---|---|---|
| I01 | Step 1 | `./scripts/up.sh` exits 0; `$WEB` answers with the seed loaded; no other step |
| I02 | Step 2 | E1 absent from the storefront (logged out) and from the API listing |
| I03 | Step 3 | Creation with yesterday's date rejected; no event created |
| I04 | Step 4 | E1 in the storefront and the listing with `availableSeats` 2 and `priceCents` 10000 |
| I05 | Step 5 | New participant buys E1; "Meus ingressos" shows it pending, then confirmed within 5 s; code C1 shown |
| I06 | Step 6 | `202` with `pending`; listing shows E1 with `availableSeats` 0 |
| I07 | Step 7 (before 30 s from I06) | API purchase `409` `{"error":"sold_out"}`; the storefront shows `Ingressos esgotados` to the step 5 participant |
| I08 | Step 8 | After 45 s, `$T2` is `declined` and E1 has `availableSeats` 1; T3 `confirmed` within 5 s |
| I09 | Step 9; then `$PSQL "select t.status, t.checked_in_at is not null, t.price_cents from tickets t join events e on e.id=t.event_id where e.name='<E1 name>'"` | Capacity 1 rejected; R$ 150,00 and 3 accepted; T4 confirmed; dashboard Confirmados 3, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 350,00, Estornados 0, each matching the rows |
| I10 | Step 10; then the ticket route for C1's ticket (id from `$PSQL "select id from tickets where code='<C1>'"`) | `Entrada liberada`, `Ingresso já utilizado`, `Ingresso não confirmado`, `Ingresso inválido para este evento` in that order; dashboard Check-ins 1 with Confirmados 3; ticket route shows `checkedIn: true` |
| I11 | Step 11 | B's list has no E1; E1's URL shows no E1 data to B, to the seed participant and to a visitor; E2 bought by API (C3); C3 at E1's check-in gives `Ingresso inválido para este evento` |
| I12 | Step 12 | E3 created and published; T5 (`...0003`) and T6 (`...0001`) accepted; T6 `confirmed`; E3 cancelled before 30 s from T5 |
| I13 | Step 13 | E3 absent from storefront and listing; API purchase `404` `{"error":"event_not_available"}`; within 10 s T6 `refunded`, T5 `cancelled`; E3 management page offers no edit |
| I14 | Step 14; then the I09 query for E3 | After 45 s from T5, T5 still `cancelled`; C6 at E3's check-in gives `Evento cancelado`; dashboard 0, 0, 0, 0, R$ 0,00, 1, matching the rows |
| I15 | Step 15, for E4 and E5 | Each: exactly `5 202` and `25 409`; within 10 s dashboard Confirmados 5 and Vagas disponíveis 0 |
| I16 | Step 16 | Three routes: `401` `{"error":"unauthorized"}` with no header and with a wrong key; card `123` gives `422` `{"error":"invalid_request"}`; unknown `ticketId` gives `404` `{"error":"ticket_not_found"}` |
| I17 | Step 17 | Gates exit 0; after `./scripts/down.sh` port 3000 refuses and no `catraca` container runs; second `./scripts/up.sh` exits 0 and a seed account logs in |
| L01 | With the stack up: `./scripts/load.sh; echo $?` three times in a row | Exit `0` in each run; record each run's `slowest` values |
| A01 | Read `README.md` | Sections Como rodar, Endereços, Credenciais, Mapa dos artefatos, Decisões; Mapa links PRs #4, #5, #6, #7, the PRD, each feature folder, the state file and `AGENTS.md`; Decisões covers the stack and why, R07 under concurrency, the asynchronous gateway answer, and how evaluation was isolated from implementation |
| A02 | Read `docs/state.json`; open each `latestReport` of F01 to F07 | F01 to F07 `completed`; every path exists; each report's verdicts approve every item of its contract |
| A03 | `gh pr view <n> --json state,mergedAt,commits` for 4, 5, 6, 7 | All `MERGED`; the first commit date of each PR is earlier than the last commit date of each other PR |
| A04 | `git log --format="%h %ad" --date=iso -- <report>` for every file `specs/*/evaluations/*.md`; read each header | Exactly one commit per report; each records date, evaluated commit, tool, model and a verdict with evidence per item |
| A05 | Read `specs/004-partner-api/contract.md` P11 and `specs/007-dashboard/contract.md` D09; run D09's query against any event name | Joined columns are table-qualified; the query runs without an ambiguity error |

## Mapping: PRD criteria to items

| PRD criterion | Items |
|---|---|
| AC-F08-1 (flow steps 1 to 17 pass on `main` from a clean clone, evidence per step) | I01 to I17 |
| AC-F08-2 (README sections, PR links, Decisões) | A01 |
| AC-F08-3 (state file F01 to F07 completed, paths exist, reports approve all; F08 in the report commit) | A02 (F08 entry: checked after merge, research R7) |
| AC-F08-4 (wave 4 PRs merged, listed in README, commits overlap) | A01, A03 |
| AC-F08-5 (every report in exactly one commit, with required fields) | A04 |
| AC-F08-6 (load check passes three runs in a row; R07, R08) | L01 |
| XC-13 (F04 → F08: API purchases count in capacity, dashboard, check-in and cancellation; R06, R12) | I06, I07, I08, I09, I12, I13, I14 |
| XC-14 (F05 → F08: Check-ins 1 with Confirmados unchanged, `checkedIn: true`, `Evento cancelado`; R10, R12) | I10, I14 |
| XC-15 (F06 → F08: cancellation effects on listing, API purchase, tickets and dashboard; R11, R12) | I13, I14 |
| XC-16 (F07 → F08: dashboard numbers of steps 9, 10, 14, 15 match ticket state; R12) | I09, I10, I14, I15 |

Also checked: the defective contract commands are fixed (A05).
