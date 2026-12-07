# Interfaces provided by F07

Everything from [F03 interfaces](../../003-storefront-purchase-gateway/contracts/interfaces.md)
still holds.

## Page section

On `GET /organizador/eventos/$eventId` (owner only, F02 guard), `DashboardSection` shows a heading
`Painel` and `<dl data-testid="dashboard">`:

| Label (`<dt>`) | Value `data-testid` (`<dd>`) | Format |
|---|---|---|
| `Confirmados` | `dashboard-confirmed` | integer |
| `Pendentes` | `dashboard-pending` | integer |
| `Check-ins` | `dashboard-checkins` | integer |
| `Vagas disponíveis` | `dashboard-available` | integer |
| `Receita` | `dashboard-revenue` | `formatPrice`, e.g. `R$ 350,00` |
| `Estornados` | `dashboard-refunded` | integer |

The section refetches on load and whenever the management route's loader runs again
(`router.invalidate()` from any section or the edit form).

## Signatures (fixed; tests assert these shapes)

```ts
// src/domain/dashboard.server.ts
type EventDashboard = {
  confirmed: number; pending: number; checkIns: number
  availableSeats: number; revenueCents: number; refunded: number
}
getEventDashboard(event: { id: string; capacity: number; status: EventStatus }): Promise<EventDashboard>

// src/domain/dashboard.functions.ts
getEventDashboardFn({ eventId }): Promise<EventDashboard>
//   GET, organizerMiddleware, requireEventOwner first (non-owner or missing: notFound)
```

`EventStatus` is the F02 type.
