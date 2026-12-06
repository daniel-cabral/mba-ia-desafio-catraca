# Interfaces provided by F01

What later features and the evaluator can rely on. Product address: `http://localhost:3000`.

## Harness commands (repository root)

| Command | Effect | Exit code |
|---|---|---|
| `./scripts/up.sh` | Builds and starts Postgres, migrate and seed, app; returns when the app answers | 0 only when the product answers |
| `./scripts/down.sh` | Stops and removes every container and network the bring-up created; keeps data | 0, also when nothing is running |
| `./scripts/gates.sh` | Lint, typecheck and automated tests in containers with a throwaway database | 0 only when all pass |

## HTTP surface

| Path | Who | Behavior |
|---|---|---|
| `GET /api/health` | anyone | `200 {"status":"ok"}` when the app and the database answer |
| `GET /` | anyone | Home inside the common frame (F03 turns it into the storefront) |
| `GET /cadastro` | visitor | Sign-up form: name, e-mail, password |
| `GET /entrar` | visitor | Login form, optional `?redirect=/path` |
| `GET /organizador` | organizer | Organizer-area home, shows the organizer's name. Visitor: redirected to `/entrar?redirect=/organizador`. Participant: redirected to `/` |

Every page under the organizer area is a child of the `_organizer` layout route and inherits its
guard. The organizer-area root element carries `data-testid="organizer-area"`, so "no organizer
content" is checkable in the returned HTML.

## Interface texts fixed by F01 (PT-BR)

| Situation | Text |
|---|---|
| Failed login (wrong password or unknown e-mail) | `E-mail ou senha inválidos` |
| Sign-up with an e-mail already in use | `E-mail já cadastrado` |
| Navigation | `Entrar`, `Criar conta`, `Sair`, `Meus ingressos` (participant, link target built in F03), `Área do organizador` (organizer) |

## Server-side building blocks for later features

| Symbol | File | Contract |
|---|---|---|
| `db` | `src/db/client.server.ts` | Drizzle client on a shared `pg` pool |
| tables and enums | `src/db/schema.ts` | As in [data-model.md](../data-model.md) |
| `getSessionUser()` | `src/domain/auth.server.ts` | `{ id, name, email, role }` or `null`, from the session cookie |
| `requireOrganizer()`, `requireParticipant()` | `src/domain/auth.server.ts` | Return the user or throw (redirect for pages, error for functions) |
| `organizerMiddleware`, `participantMiddleware` | `src/domain/auth.functions.ts` | Function middleware that put `user` in the server function context |
| `newId(prefix)` | `src/domain/ids.ts` | Opaque prefixed string ID |
| router context `user` | `src/routes/__root.tsx` | Current user or `null`, available in every `beforeLoad` and component |

Rule for consumers: every server function and server route that returns or changes organizer or
participant data attaches the matching middleware. The route guard protects only the page.

## Seed accounts

| Account | E-mail | Password |
|---|---|---|
| Organizer A | `organizador.a@catraca.test` | `organizador-a` |
| Organizer B | `organizador.b@catraca.test` | `organizador-b` |
| Participant | `participante@catraca.test` | `participante-1` |

Partner key (header `X-Api-Key`, used from F04 on): `pk_test_catraca_parceiro`.

These are test values for the local environment only.
