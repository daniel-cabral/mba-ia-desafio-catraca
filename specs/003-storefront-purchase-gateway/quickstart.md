# Quickstart: validate F03

Prerequisites: Docker, bash. From the repository root.

## Gates

```bash
./scripts/gates.sh   # exits 0; includes tests/purchases.test.ts (30 concurrent purchases x 5 rounds)
```

## Running stack

```bash
./scripts/up.sh      # app on http://localhost:3000, plus the worker service
docker compose ps    # db, app and worker running; setup exited 0
```

1. As organizer A (seed, see README), create event E (capacity 2, R$ 100,00) and publish it.
   Logged out, `/` lists E with `Vagas disponíveis: 2`. A draft event is not listed.
2. Sign up a new participant, buy E with `4000000000000001`. The page goes to "Meus ingressos" with
   the ticket `pendente`; reloading within 5 s shows `confirmado` and an 8-character code.
3. Buy E with `4000000000000004`: `pendente`; `/` shows `Ingressos esgotados` for E. After 40 s the
   ticket is `recusado` and E shows `Vagas disponíveis: 1`.
4. Buy with `123`: `Informe os 16 dígitos do cartão`, no new ticket.
5. As organizer A, change the price of E to R$ 150,00; buy again: the new ticket stores 15000, the
   first keeps 10000 (check in the database):

   ```bash
   docker compose exec db psql -U catraca -c "select code, status, price_cents from tickets order by created_at"
   ```

6. Restart check: buy with `4000000000000003`, run `docker compose restart worker` within 10 s; the
   ticket is still `confirmado` by 40 s.
7. A second participant's "Meus ingressos" shows none of the first participant's tickets.

```bash
./scripts/down.sh
```

Contract items and evidence rules: [contract.md](contract.md).
