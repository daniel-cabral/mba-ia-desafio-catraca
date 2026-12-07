# Quickstart: validate F04

Prerequisites: Docker, bash, curl. From the repository root. `KEY=pk_test_catraca_parceiro`,
`API=http://localhost:3000`.

## Gates

```bash
./scripts/gates.sh   # exits 0; includes tests/partner.test.ts (30 concurrent purchases x 3 rounds)
```

## Running stack

```bash
./scripts/up.sh
```

1. Key: each route without the header and with `-H "X-Api-Key: wrong"` answers `401`
   `{"error":"unauthorized"}`:

   ```bash
   curl -s -w " %{http_code}\n" "$API/api/partner/events"
   curl -s -w " %{http_code}\n" -X POST "$API/api/partner/events/x/purchases" -d '{}'
   curl -s -w " %{http_code}\n" -H "X-Api-Key: wrong" "$API/api/partner/tickets/x"
   ```

2. As organizer A, create event E (capacity 2, R$ 100,00) as draft: the listing does not show it.
   Publish it: the listing shows it with `priceCents` 10000, `availableSeats` 2 and `startsAt`
   ending in `-03:00`.
3. Buy through the API with `4000000000000001`: `202` with `pending`. Read the ticket: `confirmed`
   within 5 s, `checkedIn` false.
4. Buy E on the storefront as a participant: listing shows `availableSeats` 0; the next API purchase
   answers `409 sold_out`; the storefront shows `Ingressos esgotados`. Read the storefront ticket by
   id through the API: `200`.
5. Errors: card `123` answers `422 invalid_request` (also on event id `nope`); valid body on event id
   `nope` answers `404 event_not_available`; ticket id `nope` answers `404 ticket_not_found`.
6. Burst (flow step 15) on a new event of capacity 5:

   ```bash
   seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" \
     -X POST "$API/api/partner/events/$E4/purchases" \
     -H "X-Api-Key: $KEY" -H "Content-Type: application/json" \
     -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c
   ```

   Exactly `5 202` and `25 409`.
7. Load test:

   ```bash
   ./scripts/load.sh; echo "exit $?"   # exit 0, one line per round and per event
   ```

```bash
./scripts/down.sh
```

Contract items and evidence rules: [contract.md](contract.md).
