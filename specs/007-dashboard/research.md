# Research: F07 Dashboard

Base APIs from [F01 research](../001-foundation/research.md); page, guard and `occupiedSeats` from
[F02 interfaces](../002-organizer-events/contracts/interfaces.md); tickets from
[F03 interfaces](../003-storefront-purchase-gateway/contracts/interfaces.md).

## R1. Numbers derived at read time (R05, R12)

- **Decision**: `getEventDashboard(eventId)` in `src/domain/dashboard.server.ts` runs one grouped
  query over the event's tickets: `count(*) filter (where status = 'confirmed')`,
  `... 'pending'`, `... 'confirmed' and checked_in_at is not null`, `... 'refunded'` and
  `coalesce(sum(price_cents) filter (where status = 'confirmed'), 0)`. Vagas disponíveis is `0` when
  the event is cancelled, otherwise `capacity - occupiedSeats(db, eventId)` (F02 helper, the same R05
  count purchases use).
- **Rationale**: constitution III forbids stored counters; reusing `occupiedSeats` keeps the R05 count
  in one place. One query per dashboard read is cheap at this scale.
- **Alternatives**: counters updated by each transition (forbidden); computing in JavaScript from all
  ticket rows (more data over the wire, same result).

## R2. Ownership (R13)

- **Decision**: `getEventDashboardFn` (GET) attaches `organizerMiddleware` and calls
  `requireEventOwner(context.user, eventId)` first; its `capacity` and `status` feed
  `getEventDashboard`. Non-owner: `notFound()`.
- **Rationale**: F02 consumer rule for wave 4 functions.

## R3. Section and refresh

- **Decision**: `DashboardSection` fetches with `useServerFn(getEventDashboardFn)` in a `useEffect`
  keyed on the event id and on the management route match's `updatedAt`
  (`useMatch({ from: '/_organizer/organizador/eventos/$eventId', select: (m) => m.updatedAt })`),
  so every `router.invalidate()` (edit, publish, check-in, cancel) and every reload refetch it. It
  renders a heading `Painel` and a `<dl data-testid="dashboard">` with the six labels as `<dt>` and
  the values as `<dd>` with `data-testid` `dashboard-confirmed`, `dashboard-pending`,
  `dashboard-checkins`, `dashboard-available`, `dashboard-revenue`, `dashboard-refunded`. Receita
  uses the existing `formatPrice`.
- **Rationale**: F02 forbids editing the page (so no loader change); `updatedAt` changes on every
  loader run even when the event data is identical, unlike the `event` prop. Before the first answer
  the values show `…`.
- **Alternatives**: add the dashboard to the page loader (edits the page, conflicts with the wave 4
  rule); poll every few seconds (real-time updates are out of scope).
