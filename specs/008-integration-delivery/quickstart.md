# Quickstart: validate F08

Prerequisites: WSL (or Linux/macOS) with Docker, Git, bash, curl; port 3000 free; no `catraca`
container or volume left.

```bash
git clone https://github.com/daniel-cabral/mba-ia-desafio-catraca.git catraca && cd catraca
git checkout 008-integration-delivery
./scripts/up.sh
```

1. Run `ENUNCIADO.md` "Fluxo do avaliador" steps 2 to 16 in order, default gateway mode.
2. `./scripts/load.sh` three times in a row: each exits 0.
3. Step 17: `./scripts/gates.sh` exits 0; `./scripts/down.sh`; `docker ps` shows no `catraca`
   container and port 3000 refuses; `./scripts/up.sh` again and log in with a seed account.
4. Step 18: README sections and PR links, `docs/state.json` paths, `git log -- <report>` per report.

```bash
./scripts/down.sh
```

Contract items and evidence rules: [contract.md](contract.md).
