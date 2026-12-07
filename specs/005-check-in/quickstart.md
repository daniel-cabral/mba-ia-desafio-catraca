# Quickstart: validate F05

Prerequisites: Docker, bash, a browser. From the repository root.

```bash
./scripts/gates.sh   # exits 0; includes tests/checkin.test.ts
./scripts/up.sh
```

1. As organizer A, create and publish event E (capacity 3). As a participant, buy E with
   `4000000000000001` (code C1, wait until `confirmado`) and with `4000000000000004` (code C2,
   `pendente`).
2. On E's management page, section `Check-in`: C1 gives `Entrada liberada`; C1 again gives
   `Ingresso já utilizado`; C2 gives `Ingresso não confirmado`; `ZZZZZZZZ` gives
   `Ingresso inválido para este evento`; ` c1 ` in lower case with spaces gives
   `Ingresso já utilizado`.
3. As organizer B, create and publish E2 and buy it (code C3). As A, C3 on E's page gives
   `Ingresso inválido para este evento`. As B, E's management URL shows no check-in field.
4. Set E to cancelled (`docker compose exec db psql -U catraca -c "update events set status='cancelled' where name='E'"`,
   standing in for F06): C1 gives `Evento cancelado`; C3 still gives
   `Ingresso inválido para este evento`.

```bash
./scripts/down.sh
```

Contract items and evidence rules: [contract.md](contract.md).
