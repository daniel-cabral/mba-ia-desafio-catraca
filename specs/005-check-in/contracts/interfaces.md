# Interfaces provided by F05

Everything from [F03 interfaces](../../003-storefront-purchase-gateway/contracts/interfaces.md)
still holds.

## Page section

On `GET /organizador/eventos/$eventId` (owner only, F02 guard), `CheckInSection` shows:

| Element | Content |
|---|---|
| Heading | `Check-in` |
| Field | label `Código do ingresso` |
| Button | `Validar` |
| Result | `role="status"`, `data-testid="checkin-result"`, one message below |

## Interface texts fixed by F05 (PT-BR, from R10)

| Result | Message |
|---|---|
| `invalid_ticket` | `Ingresso inválido para este evento` |
| `event_cancelled` | `Evento cancelado` |
| `not_confirmed` | `Ingresso não confirmado` |
| `already_used` | `Ingresso já utilizado` |
| `admitted` | `Entrada liberada` |

## Signatures (fixed; tests assert these shapes)

```ts
// src/domain/checkin.server.ts
type CheckInResult = 'invalid_ticket' | 'event_cancelled' | 'not_confirmed' | 'already_used' | 'admitted'
checkIn(eventId: string, code: string, now?: Date): Promise<CheckInResult>
//   code is matched exactly (normalization is the server function's job)

// src/domain/checkin.functions.ts
checkInFn({ eventId, code }): Promise<{ result: CheckInResult }>
//   POST, organizerMiddleware, requireEventOwner first (non-owner: notFound), code trimmed and upper-cased
```

## Rules for consumers

- F07 counts Check-ins as confirmed tickets with `checked_in_at` not null; F04 reports `checkedIn`
  from the same column.
- `CheckInSection` calls `router.invalidate()` after each answer, so sections that refetch when the
  route loader runs again (F07) refresh.
