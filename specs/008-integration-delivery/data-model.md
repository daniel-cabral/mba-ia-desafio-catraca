# Data model: F08 Integration and delivery

No schema change and no migration. F08 touches two delivery documents.

## `docs/state.json`

| Field | Rule |
|---|---|
| `features[].id` | `F01` to `F08` |
| `features[].status` | `completed` for all eight at delivery |
| `features[].latestReport` | path of the most recent report under `specs/<NNN>-<name>/evaluations/`; the file exists and approves every contract item |

F08 changes from `pending` to `completed`, with `specDir` `specs/008-integration-delivery` and its
report path, in the commit that adds that report (research R7).

## Evaluation report

`specs/008-integration-delivery/evaluations/<YYYY-MM-DD>-<n>.md`, evidence in
`<YYYY-MM-DD>-<n>-evidence/`. Same fields as earlier reports: feature, date and time, evaluated
commit, tool, model, environment, clean-clone command, one verdict with evidence per contract item.
Immutable after its commit.
