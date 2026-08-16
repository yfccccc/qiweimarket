# Production LLM Capability Audit

Audit baseline: `117c226237d4359ba194e684f0a957c3ee7b2021`.

## Result

| Field | Finding |
|---|---|
| `productionLLMAvailable` | `false` |
| `productionProvider` | `none` (`dify` exists only as a disabled/future adapter) |
| `productionModelId` | `not_configured` |
| `existingCredentialAvailable` | `false` for Dify/OpenAI/Anthropic or another audited production provider |
| `structuredOutputSupported` | `false` in the currently configured production runtime |
| `toolCallingSupported` | `false` in the currently configured production runtime |
| `sameModelABPossible` | `false` |

## Evidence

- The production Advisor calls `runDifyAdvisorEntrypoint`, but `DIFY_ADAPTER_ENABLED=false`.
- The entrypoint defaults to `DisabledProviderRunner` and preserves the local deterministic analysis.
- Explicitly enabling the adapter without a supplied provider returns `provider_unavailable` and preserves local analysis.
- `DifyHttpRunner` is a future HTTP transport. It requires an explicitly supplied base URL, API key, workflow identifier, configuration version, and transport; the product does not construct or inject such a configured runner.
- A successful Dify provider response is currently validated for scope, but the entrypoint still returns `input.localAnalysis`; it is not a production holistic reasoning path.
- No audited provider model ID, temperature, maximum output token setting, system-prompt mechanism, or production credential is configured.
- Environment-name inspection found no Dify/OpenAI/Anthropic credential or model configuration. `OLLAMA_MODELS` is a host capability hint, not a MarketClaw provider configuration, credential, selected model, or production contract.

## Current runtime settings

### V2 / Dify compatibility adapter

- provider name: disabled by default; future runner name `dify`
- model ID: none
- timeout: `6000ms`
- retry: none in the Advisor entrypoint
- fallback: preserve local deterministic analysis
- structured output: adapter response schema validation exists, but no configured production model generates it
- tool calling: none

### V3 Shadow adapter

- provider: injection-only until a production provider is audited
- holistic temperature: `0`
- business-reasoning temperature: `0`
- response temperature: `0.2`
- maximum output tokens: `4000 / 2500 / 1500`
- per-call timeout: `20000ms`
- retry: one retry for timeout/unavailable
- response safety regeneration: at most one additional response-only call
- fallback: preserve visible V2 output; no customer write or external message

## Gate consequence

`sameModelABPossible=false`.

The repository may implement V3 contracts, validators, feature-flag integration, and provider-independent tests. Codex and fake providers must not substitute for the missing production model. Round 8 Candidate freeze is blocked until a real provider, exact model ID, credential, structured-output capability, generation settings, and callable MarketClaw runtime path are configured and the required A/B validation is rerun.

