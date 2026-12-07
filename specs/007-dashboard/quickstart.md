# Quickstart: validate F07

Prerequisites: Docker, bash, a browser. From the repository root.

```bash
./scripts/gates.sh   # exits 0; includes tests/dashboard.test.ts
./scripts/up.sh
```

1. As organizer A, create and publish E (capacity 2, R$ 100,00): `Painel` shows 0, 0, 0, 2,
   `R$ 0,00`, 0.
2. As a participant buy E with `4000000000000001` (K1); after 5 s change E to capacity 3 and
   R$ 150,00 and save: Vagas disponíveis updates to 2 without reload. Buy with `4000000000000001`
   (K2) and `4000000000000004` (K3). After 5 s reload: Confirmados 2, Pendentes 1, Check-ins 0,
   Vagas disponíveis 0, Receita `R$ 250,00`, Estornados 0.
3. `docker compose exec db psql -U catraca -c "update tickets set checked_in_at=now() where code='K1'"`
   (stands in for F05), reload: Check-ins 1, Confirmados 2.
4. After 40 s from K3, reload: Pendentes 0, Vagas disponíveis 1.
5. Cancel by SQL (stands in for F06): `update events set status='cancelled' where name='E'` and
   `update tickets set status='refunded' where code in ('K1','K2')`; reload: 0, 0, 0, 0, `R$ 0,00`, 2.
6. As organizer B, E's management URL shows no `Painel`.

```bash
./scripts/down.sh
```

Contract items and evidence rules: [contract.md](contract.md).
