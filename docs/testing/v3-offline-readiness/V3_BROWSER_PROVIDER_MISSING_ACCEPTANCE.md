# V3 Browser Provider-Missing Acceptance

status=V3_BROWSER_PROVIDER_MISSING_SHADOW_PASS

The local application was started with `MARKETCLAW_REASONING_ARCHITECTURE=v3-shadow` and no Production LLM configuration. A real in-app browser exercised Advisor generation and inspected Advisor, Arsenal, Customer Sandbox, and Action Log for the same explicit customer.

| Check | Result |
|---|---:|
| V2 visible output remains usable | PASS |
| V3 Provider failure exposed to user | false |
| Forbidden Provider error surfaces | 0 |
| Action records before / after | 3 / 3 |
| Wrong-customer writes | 0 |
| Cross-customer leaks | 0 |
| Internal metadata leaks | 0 |
| Page console unhandled errors | 0 |
| External message sent | false |

Forbidden surface scanning covered API-key-missing messages, Dify internal errors, stack traces, workflow identifiers, authorization values, and runtime environment-variable names. Generating Advisor output did not save an Action Log record; the UI continued to require explicit human-send confirmation before persistence.

This is offline fault-isolation evidence only. No real Provider or semantic validation ran.
