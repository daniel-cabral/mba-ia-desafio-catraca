# Evaluation Contract: F01 Foundation

Agreement between the implementer and the independent evaluator. The evaluator runs with an empty
context, receives only this file and the repository, and writes a new report in
`specs/001-foundation/evaluations/<YYYY-MM-DD>-<n>.md` with date, evaluated commit, tool, model and
one verdict with evidence per item below. Reports are never edited after being committed.

## Environment prerequisites

- Linux, macOS or WSL with Docker (Compose v2), Git, bash and curl. Port 3000 free.
- A clean clone of the repository at the commit under evaluation, with no project container running
  (`docker ps --filter label=com.docker.compose.project=catraca` is empty) and no leftover volume
  (`docker volume ls --filter label=com.docker.compose.project=catraca` is empty; remove if present).
- A browser automation tool for the interface items (evidence: screenshot or page text).
- `WEB=http://localhost:3000`. Seed accounts: see `README.md`.

## Items

| Item | Verification | Expected |
|---|---|---|
| C01 | In the clean clone run `./scripts/up.sh; echo $?` and nothing else | Exit 0 |
| C02 | Right after C01: `curl -s -o /dev/null -w "%{http_code}" $WEB/` and `curl -s $WEB/api/health` | `200` and `{"status":"ok"}` |
| C03 | `grep -rn -i -E "stripe|api[_-]?key|secret" compose.yaml .env* 2>/dev/null`; inspect `compose.yaml` environment | No payment key or external service is required for C01 and C02 to pass |
| C04 | In the browser log in as organizer A, organizer B and the seeded participant with the README credentials | Three successful logins; organizers reach `Área do organizador`, the participant does not see that link |
| C05 | In the browser: `Criar conta` with a new name, e-mail and password | Lands logged in as participant |
| C06 | `Sair`, then `Entrar` with the account of C05 | Logged out, then logged in again |
| C07 | `Entrar` with the e-mail of C05 and a wrong password; then with an unknown e-mail | Same message `E-mail ou senha inválidos` in both cases |
| C08 | `Criar conta` again with the e-mail of C05; with a malformed e-mail; with a 7-character password; with an empty name | All rejected; the first shows `E-mail já cadastrado`; no new account can log in |
| C09 | Search the product for any way to create an organizer account (sign-up form fields, links) | None exists |
| C10 | As visitor: `curl -s -L $WEB/organizador \| grep -c 'data-testid="organizer-area"'` and the final URL of `curl -s -L -o /dev/null -w "%{url_effective}" $WEB/organizador` | `0`; final URL is the login page |
| C11 | Logged in as the participant of C05, open `$WEB/organizador` in the browser and inspect the page HTML | No element `data-testid="organizer-area"`, no organizer content |
| C12 | Logged in as organizer A, open `$WEB/organizador` | Organizer-area home showing the name of organizer A |
| C13 | `./scripts/gates.sh; echo $?` with the product up | Output shows lint, typecheck and automated tests running; exit 0 |
| C14 | Break one test assertion locally, run `./scripts/gates.sh; echo $?`, then `git checkout` the file | Exit non-zero |
| C15 | `./scripts/down.sh; echo $?`; then `docker ps --filter label=com.docker.compose.project=catraca -q \| wc -l`; then `curl -s -m 3 -o /dev/null -w "%{http_code}" $WEB/` | Exit 0; `0` containers; curl fails to connect (`000`) |
| C16 | `./scripts/up.sh; echo $?` again, then repeat C02 | Exit 0; `200` and `{"status":"ok"}` |
| C17 | After C16, log in as organizer A and as the account of C05 | Both logins succeed (seed re-ran without breaking existing data) |
| C18 | `docker compose -p catraca exec -T db psql -U catraca -d catraca -c "select role, count(*) from users where email like '%@catraca.test' group by role"` | `organizer 2`, `participant 1` |
| C19 | Run `./scripts/down.sh` twice in a row; run `./scripts/up.sh` twice in a row | Every run exits 0; product answers at the end |
| C20 | Read `AGENTS.md` | Contains the three commands (`./scripts/up.sh`, `./scripts/down.sh`, `./scripts/gates.sh`), project rules and an artifact map whose paths exist |
| C21 | Read `CLAUDE.md` | Points to `AGENTS.md` |
| C22 | Read `docs/state.json` | Valid JSON listing F01 to F08 with status and report path fields |
| C23 | `docker compose -p catraca exec -T db psql -U catraca -d catraca -c "select password_hash from users limit 3"` | No readable password; values are salted hashes |

## Mapping: PRD criteria to items

| PRD criterion | Items |
|---|---|
| AC-F01-1 (clean clone, one command, seed loaded, no payment key) | C01, C02, C03, C04 |
| AC-F01-2 (tear down ends everything; bring up again works, seed included) | C15, C16, C17, C18, C19 |
| AC-F01-3 (gates run lint, typecheck and tests and pass) | C13, C14 |
| AC-F01-4 (sign-up, logout, login; seeded accounts log in) | C04, C05, C06, C07, C08, C09, C23 |
| AC-F01-5 (participant and visitor get no organizer content, R13) | C10, C11, C12 |
| AC-F01-6 (`AGENTS.md` and `CLAUDE.md`) | C20, C21, C22 |

F01 owns no cross-feature criterion: it consumes no other feature.
