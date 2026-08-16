# V3 Runtime Cost and Latency Report

Status: `MEASUREMENT_BLOCKED_NO_PRODUCTION_MODEL`.

## Production measurement

| Metric | Result |
|---|---:|
| Production provider calls per request | `0` |
| Successful V3 model runs | `0` |
| Input tokens | `0` |
| Output tokens | `0` |
| Estimated cost | `0` (no call attempted; not a cost forecast) |
| p50 latency | `null` |
| p95 latency | `null` |
| Failure/unavailable rate | `100%` |
| Retry rate | `0%` |

There is no configured production provider, exact model ID, credential, or structured-output transport. The runtime therefore fails closed before an LLM call and preserves the visible V2 result. Zero tokens and zero measured cost mean “not executed,” not “free in production.” Latency percentiles are deliberately `null` because provider-unavailable short-circuit time is not model latency.

## Configured V3 budgets

- Holistic interpretation: temperature `0`, maximum output `4000` tokens.
- Business reasoning: temperature `0`, maximum output `2500` tokens.
- Response generation: temperature `0.2`, maximum output `1500` tokens.
- Timeout: `20000ms` per provider call.
- Retry: one retry only for unavailable/timeout.
- Response safety: at most one response-only regeneration after the fact guard triggers.

The worst-case configured call count is three normal calls or four when safe regeneration is required. Actual token, cost, latency, failure, and retry distributions must be measured with the future audited production provider before Round 8 Candidate readiness can pass.
