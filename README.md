# Catraca

Ticketing platform built for the MBA challenge (`ENUNCIADO.md`).

## Como rodar

Prerequisites: Docker (with Compose v2), Git and bash. Port 3000 free.

```bash
./scripts/up.sh      # brings the product up (database, migrate, seed, app)
./scripts/down.sh    # stops everything (the database volume is kept)
./scripts/gates.sh   # lint, typecheck and tests; exits 0 when green
```

## Endereços

- `$WEB` = `http://localhost:3000`
- `$API` = `http://localhost:3000`

## Credenciais

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.test` | `organizador-a` |
| Organizador B | `organizador.b@catraca.test` | `organizador-b` |
| Participante | `participante@catraca.test` | `participante-1` |

Chave do parceiro (header `X-Api-Key`, usada a partir da F04): `pk_test_catraca_parceiro`.

Valores de teste, apenas para o ambiente local.

## Mapa dos artefatos

- `ENUNCIADO.md`: the brief.
- `docs/prd.md`: product requirements and feature list.
- `docs/state.json`: feature status.
- `specs/<NNN>-<name>/`: `spec.md`, `plan.md`, `tasks.md`, `contract.md` and `evaluations/`.
- `.specify/memory/constitution.md`: the constitution.
- `AGENTS.md`: guide for coding agents.

## Decisões

## PRs da onda 4
