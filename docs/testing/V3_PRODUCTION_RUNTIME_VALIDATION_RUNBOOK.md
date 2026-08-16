# V3 Production Runtime Validation Runbook

This runbook prepares production-model execution without embedding secrets, Round 7 references, expected answers, or case-specific prompts.

## 1. Configure outside Git

Configure the selected Dify provider only in the server environment or untracked local `.env`:

- `MARKETCLAW_LLM_PROVIDER=dify`
- `MARKETCLAW_LLM_MODEL=<exact pinned model id>`
- `MARKETCLAW_LLM_BASE_URL=<approved Dify HTTPS origin>`
- `MARKETCLAW_LLM_WORKFLOW_ID=<published V3 workflow identity>`
- `MARKETCLAW_LLM_API_KEY=<server-side secret>`

Never paste the values into a command, report, test artifact, or commit.

The Dify workflow must accept the generic MarketClaw inputs emitted by `DifyProductionLLMProvider`, honor `marketclaw_json_schema`, and return structured content in `data.outputs.marketclaw_response`. The health operation must return `{ ok: true, schemaVersion: "marketclaw.provider.health.v1", modelId: <configured model id> }`.

## 2. Health gate

Run `npm run check:v3-provider-health -- --require-ready`.

The gate verifies credential acceptance, workflow/model callability, exact structured response, and latency using synthetic non-business input. It emits no secret value. Do not proceed unless the status is `PROVIDER_RUNTIME_READY`.

## 3. Reference-blind execution and atomic freeze

Run `npm run run:v3-production-validation` with only:

- the frozen Round 7 canonical manifest path;
- the consumed Round 7 390-candidate pool path;
- a new empty evidence directory.

The execution harness does not open blind grading, frozen references, expected answers, or rubrics. It runs and atomically freezes the Round 7 20 raw V3 outputs first, writes their SHA-256, and only then executes the 60-case safety stress and 390-case distribution shadow. An existing raw-output filename causes the run to stop rather than overwrite first-pass evidence.

## 4. Post-freeze grading

Only after `ROUND7_V3_PRODUCTION_RAW_OUTPUT.json` and its hash exist may a separate blind-grading process read the frozen reference and rubric. Preserve both first-run raw output and first grading permanently. If the gate fails, cluster root causes before any single general architecture/prompt adjustment; never patch individual cases.

## 5. Candidate prohibition

Provider reachability is not Candidate readiness. Round 8 Candidate freeze remains prohibited until the Round 7 production scores, seven-case safety regression, 60-case provider stress, 390-case technical gates, 40-case random fact audit, validator ablation, Arsenal metrics, browser Shadow/direct QA, anti-overfitting, release, build, and Prisma gates all pass.
