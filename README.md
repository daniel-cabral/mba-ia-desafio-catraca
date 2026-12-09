# Catraca

Ticketing platform built for the MBA challenge (`ENUNCIADO.md`).

## Como rodar

Prerequisites: Docker (with Compose v2; tested with Compose v5.7.1), Git and bash. Port 3000 free.

```bash
./scripts/up.sh      # brings the product up (database, migrate, seed, app)
./scripts/down.sh    # stops everything (the database volume is kept)
./scripts/gates.sh   # lint, typecheck and tests; exits 0 when green
```

## Endereços

- `$WEB` = `http://localhost:3000`
- `$API` = `http://localhost:3000`

To follow the evaluator flow in a shell:

```bash
export WEB=http://localhost:3000 API=http://localhost:3000 KEY=pk_test_catraca_parceiro
```

## Credenciais

| Conta | E-mail | Senha |
|---|---|---|
| Organizador A | `organizador.a@catraca.test` | `organizador-a` |
| Organizador B | `organizador.b@catraca.test` | `organizador-b` |
| Participante | `participante@catraca.test` | `participante-1` |

Chave do parceiro (`$KEY`, header `X-Api-Key`): `pk_test_catraca_parceiro`.

Valores de teste, apenas para o ambiente local.

## Mapa dos artefatos

- `ENUNCIADO.md`: the brief.
- `docs/prd.md`: product requirements and feature list.
- `docs/state.json`: feature status and latest evaluation report of each feature.
- `AGENTS.md`: guide for coding agents.
- `.specify/memory/constitution.md`: the constitution.
- Feature folders, each with `spec.md`, `plan.md`, `tasks.md`, `contract.md` and `evaluations/` (reports):
  - `specs/001-foundation/`
  - `specs/002-organizer-events/`
  - `specs/003-storefront-purchase-gateway/`
  - `specs/004-partner-api/`
  - `specs/005-check-in/`
  - `specs/006-cancellation/`
  - `specs/007-dashboard/`
  - `specs/008-integration-delivery/`
- Wave 4 pull requests (parallel features):
  - F04, partner API: https://github.com/daniel-cabral/mba-ia-desafio-catraca/pull/7
  - F05, check-in: https://github.com/daniel-cabral/mba-ia-desafio-catraca/pull/6
  - F06, event cancellation: https://github.com/daniel-cabral/mba-ia-desafio-catraca/pull/5
  - F07, event dashboard: https://github.com/daniel-cabral/mba-ia-desafio-catraca/pull/4

## Decisões

- **Stack and why**: a single full-stack TypeScript project on PostgreSQL, run by Docker Compose. Reasons and alternatives: `docs/prd.md`, section 2.
- **R07 under concurrency**: every purchase, from the storefront or the partner API, goes through one operation that locks the event row inside the purchase transaction, so the capacity check and the ticket insert cannot interleave. Proven by the 30-purchase test and `./scripts/load.sh`. See `specs/003-storefront-purchase-gateway/research.md` (R1).
- **Asynchronous gateway answer**: the purchase decides the outcome and its due time at once and answers `pending`. A separate worker container polls due tickets and applies the outcome; terminal statuses are never overwritten. See `specs/003-storefront-purchase-gateway/research.md` (R3 to R5).
- **Evaluation isolation**: one subagent implements from `tasks.md`; a different, new subagent with empty context evaluates, receiving only the contract and the repository. Each run writes one immutable report under `evaluations/`. See `specs/001-foundation/plan.md` (decisions 8 to 12) and `AGENTS.md`.
