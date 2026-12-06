<!-- intent-skills:start -->
## Skill Loading

Use the repository’s installed Intent. If it is unavailable, report the missing dependency instead of downloading a replacement.
Before editing files for a substantial task:
- Run `npm exec --no -- intent list` from the workspace root to see available local skills.
- If a listed skill matches the task, run `npm exec --no -- intent load <package>#<skill>` before changing files.
- Use the loaded `SKILL.md` guidance while making the change.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.
<!-- intent-skills:end -->

# Catraca: agent guide

## Commands

- `./scripts/up.sh`: brings up the product (Postgres, migrate and seed, app) on `http://localhost:3000`.
- `./scripts/down.sh`: stops everything the bring-up started (the database volume is kept).
- `./scripts/gates.sh`: lint, typecheck and automated tests against a throwaway Postgres; exits 0 when green.

## Project rules

Summary of `.specify/memory/constitution.md`:

- The brief (`ENUNCIADO.md`) is the source of truth.
- Integration over isolation: features are judged by the whole product working.
- Invariants live in one place (the domain layer), never duplicated in routes or UI.
- Independent evaluation is non-negotiable: the evaluator is a different agent, with empty context.
- Reproducible harness: everything runs from a clean clone through the three commands.
- Simplicity and scope discipline: minimum code, nothing beyond the tasks.

Process decisions (plan.md, decisions 8 to 12):

- Each feature is implemented on its own branch and merged by PR only after its latest evaluation report approves every contract item.
- Implementation by a subagent following `tasks.md`; evaluation by a new subagent that receives only the contract and the repository. The coordinating session neither writes product code nor evaluates.
- The evaluator uses Playwright in WSL and saves screenshots as evidence. Playwright is not a dependency nor part of the gates.
- PRs are merged with a merge commit, no squash.
- Spec, plan, tasks and contract are committed to `main` before the feature branch is created.

Consumer rule (`specs/001-foundation/contracts/interfaces.md`): every server function and server route that returns or changes organizer or participant data attaches the matching role middleware. The route guard protects only the page.

Use current TanStack Start APIs (see `specs/001-foundation/research.md`). TanStack skills live in `node_modules/@tanstack/*/skills/`; read them when unsure instead of relying on memory.

Language: code, comments and identifiers in English; UI copy in PT-BR; commits in PT-BR.

## Artifact map

- `ENUNCIADO.md`: the brief.
- `docs/prd.md`: product requirements and feature list.
- `docs/state.json`: feature status.
- `specs/<NNN>-<name>/`: `spec.md`, `plan.md`, `tasks.md`, `contract.md` and `evaluations/`.
- `.specify/memory/constitution.md`: the constitution.
