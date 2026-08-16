# V3 Production Provider Audit

Audit baseline: `5e43425d3aa318d741fe57240a36d3ccbb8c8332`.

## Current-state findings

| Field | Finding |
|---|---|
| `existingProviderAdapterExists` | `true` — Dify safety adapter and HTTP runner |
| `existingLLMClientExists` | `false` before this sequence; no configured V3 production client |
| `existingProviderSDKExists` | `false`; no OpenAI, Anthropic, Gemini, Dify, or other LLM SDK dependency |
| `existingEnvContractExists` | `false` before this sequence |
| `providerConfigurationCurrentState` | Dify adapter disabled; no model, endpoint, workflow, or credential configured |
| `selectedProvider` | `dify` |
| `selectedModel` | `not_configured` |
| `whySelected` | Dify is the repository's only established provider boundary and is already designed for server-side redaction, allowlists, HTTP isolation, and safe V2 fallback. Introducing another commercial provider would change the product decision without evidence. |

The host exposes `OLLAMA_HOST` and `OLLAMA_MODELS`, but MarketClaw has no Ollama adapter, selected model, credential contract, structured-output health evidence, or production decision selecting it. Those host hints were therefore not treated as a MarketClaw provider.

## Credential audit

Only environment-variable names and non-empty presence were inspected. No value was printed, persisted, committed, or added to an artifact.

| Field | Finding |
|---|---|
| `credentialPresent` | `false` |
| `credentialSource` | `NONE` |
| `missingCredentialName` | `MARKETCLAW_LLM_API_KEY` |
| Project `.env` LLM variables | none |
| Relevant OS variables | only unselected Ollama host/model hints |

Non-secret configuration is also absent: `MARKETCLAW_LLM_PROVIDER=dify`, `MARKETCLAW_LLM_MODEL`, `MARKETCLAW_LLM_BASE_URL`, and `MARKETCLAW_LLM_WORKFLOW_ID`.

## Integration added

The runtime now has a provider-neutral `ProductionLLMProvider` contract with:

- `invokeStructured`
- `invokeText`
- `healthCheck`
- `capabilities`
- safe error classification
- timeout and caller-owned retry boundary
- token, cost, and latency capture

`DifyProductionLLMProvider` implements the contract through the existing server-side HTTP direction. It accepts HTTPS endpoints (or loopback HTTP for isolated testing), never logs the key, bounds request/response size, classifies credential/rate-limit/not-found/timeout/invalid-output failures, and requires structured JSON to pass the existing V3 runtime schema guards.

The V3 bridge sends the complete raw utterance and explicitly allowed raw contexts directly to the holistic stage. V2 extraction/Situation/Need output is not included. The reasoning stage receives only the validated holistic structure. Response generation receives only validated interpretation, validated reasoning, and validated Arsenal output.

## Configuration contract

| Variable | Purpose | Secret |
|---|---|---|
| `MARKETCLAW_LLM_PROVIDER` | Must be `dify` for the selected adapter | no |
| `MARKETCLAW_LLM_MODEL` | Exact model identifier pinned for validation provenance | no |
| `MARKETCLAW_LLM_BASE_URL` | Approved Dify HTTPS origin | no |
| `MARKETCLAW_LLM_WORKFLOW_ID` | Published V3 workflow identity | no |
| `MARKETCLAW_LLM_API_KEY` | Server-side workflow credential | yes |
| `MARKETCLAW_LLM_TIMEOUT_MS` | Optional per-call timeout, default `20000` | no |

All required fields must be present before a provider object is constructed. Default product behavior remains V2.

## Health result

`V3_PROVIDER_INTEGRATION_READY_CREDENTIAL_BLOCKED`.

The real health check did not make a network call because configuration/credential prerequisites were absent. Once configured, it sends a synthetic, non-business structured probe and requires the workflow to return the exact health schema and configured model ID. A successful HTTP response without that exact structure is not healthy.
