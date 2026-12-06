# Quickstart: validating F01

Prerequisites: Docker (with Compose v2), Git and bash. Nothing else on the host. Port 3000 free.
Details of routes and accounts: [contracts/interfaces.md](contracts/interfaces.md). Schema:
[data-model.md](data-model.md).

## 1. Bring up from a clean clone

```bash
git clone https://github.com/daniel-cabral/mba-ia-desafio-catraca.git && cd mba-ia-desafio-catraca
./scripts/up.sh; echo "exit=$?"
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/
curl -s http://localhost:3000/api/health
```

Expected: `exit=0`, `200`, `{"status":"ok"}`.

## 2. Accounts

In a browser at `http://localhost:3000`:

1. `Criar conta` with a new e-mail: lands logged in as participant.
2. `Sair`, then `Entrar` with the same e-mail and password: logged in again.
3. `Entrar` with a wrong password: `E-mail ou senha inválidos`.
4. `Criar conta` with the same e-mail again: `E-mail já cadastrado`.
5. Log in as organizer A, organizer B and the seeded participant with the seed credentials.

## 3. Organizer area guard

```bash
# visitor: redirected to login, no organizer content
curl -s -L http://localhost:3000/organizador | grep -c 'data-testid="organizer-area"'   # 0
```

In the browser: as participant, opening `/organizador` shows no organizer content; as organizer A it
shows the organizer-area home with the name of organizer A.

## 4. Gates

```bash
./scripts/gates.sh; echo "exit=$?"
```

Expected: lint, typecheck and tests reported, `exit=0`.

## 5. Tear down and bring up again

```bash
./scripts/down.sh; echo "exit=$?"
docker ps --filter "label=com.docker.compose.project=catraca" -q | wc -l          # 0
curl -s -o /dev/null -m 3 -w "%{http_code}\n" http://localhost:3000/ || echo "no answer"
./scripts/up.sh; echo "exit=$?"
```

Expected: both exits 0, zero containers, no answer on port 3000 while down. After the second
bring-up the accounts of step 2 still log in and the seeded accounts exist exactly once.

## 6. Agent entry point

`AGENTS.md` at the root lists the three commands, the project rules and the artifact map;
`CLAUDE.md` points to it; `docs/state.json` lists F01 to F08.
