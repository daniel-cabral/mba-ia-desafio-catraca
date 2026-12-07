# Quickstart: validate F06

Prerequisites: Docker, bash, curl, a browser. From the repository root. `KEY` and `API` as in the
README (the partner API is F04; if it is not merged yet, buy on the storefront instead).

```bash
./scripts/gates.sh   # exits 0; includes tests/cancellation.test.ts
./scripts/up.sh
```

1. As organizer A, create and publish E (capacity 5). As a participant, buy E with
   `4000000000000003` (T5, slow) and right after with `4000000000000001` (T6); wait until T6 is
   `confirmado`.
2. Before 30 s from T5, press `Cancelar evento` on E's page: state `Cancelado`, no cancel button.
3. Within 10 s: T6 `estornado`, T5 `cancelado` in "Meus ingressos"; E is not on `/`; a new purchase
   of E is refused.
4. Edit E and press `Salvar alterações`: `Evento cancelado não pode ser alterado`.
5. After 45 s from T5: T5 still `cancelado`.
6. As organizer B, replay the cancel request of a published event of A with B's session: refused.

```bash
docker compose exec db psql -U catraca -c "select code, status from tickets order by created_at desc limit 5"
./scripts/down.sh
```

Contract items and evidence rules: [contract.md](contract.md).
