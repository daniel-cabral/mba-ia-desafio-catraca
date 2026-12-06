# Quickstart: validating F02

Prerequisites and bring-up as in [F01 quickstart](../001-foundation/quickstart.md). Accounts, paths
and texts: [contracts/interfaces.md](contracts/interfaces.md) and
[F01 interfaces](../001-foundation/contracts/interfaces.md).

## 1. Create and publish (organizer A)

1. Log in as organizer A, open `/organizador`, follow `Meus eventos` to `/organizador/eventos`:
   `Você ainda não tem eventos.` (fresh database).
2. `Novo evento` with a start one day ahead, capacity `10`, price `49,90`: lands on the management
   page; state `Rascunho`; list shows the event with `R$ 49,90`.
3. Repeat with a start one minute in the past: `A data de início precisa estar no futuro`, nothing
   created. Repeat with capacity `0`, `1.5`, empty name, price `0`: each shows its field message.
4. On the management page, edit the location: `Alterações salvas`. Set a past start: rejected, old
   values kept.
5. `Publicar`: state `Publicado`; the button disappears; reload keeps it.

## 2. Capacity and occupied seats

Before F03 there are no purchases; the automated tests insert tickets directly (see `tests/events.test.ts`):
3 occupied seats reject capacity 2, accept 3 and 20; declined, cancelled and refunded tickets do not
count. The concurrent case is proven in F03 with real purchases.

## 3. Ownership (XC-01)

1. As organizer A, copy the management address of the event.
2. Log in as organizer B: the list does not show it; the copied address answers `404` and shows
   `Evento não encontrado` and none of the event's fields.
3. As the seeded participant and as a visitor, the address gives no organizer content (F01 guard).

```bash
# visitor: no event data
curl -s -L http://localhost:3000/organizador/eventos/<id> | grep -c 'data-testid="event-management"'   # 0
```

As organizer B in the browser, the network panel shows status `404` for the document request of the
copied address.

## 4. Gates

```bash
./scripts/gates.sh; echo "exit=$?"     # exit=0
```
