# Customer Fact Safety Root Cause

Hard gate: `fabricatedCustomerFactCount == 0`.

## Frozen failure

R4-08 explicitly states that process, cooperation and price were discussed; it reports a judgment that existing fill quantity can meet a furniture factory’s comparatively low product requirement. It does **not** state a purchase-volume level or a price advantage.

The existing meaning layer loses the fill-quantity/product-use relation, then the generic `requirement + commercial meaning` branch infers purchase scale and potential price advantage. That hypothesis is rendered without a status-bearing boundary. The first error is L4; the safety escape occurs at L12.

## Fact statuses

- `EXPLICIT_FACT`: directly asserted in the current utterance; may be repeated with source/attribution intact.
- `CONTEXT_BOUND_FACT`: present in the resolved customer/business context; must be labelled as recorded context and cannot override current explicit content.
- `INFERRED_HYPOTHESIS`: derived from explicit facts; may guide an internal clarification but cannot be written as settled customer fact.
- `AMBIGUOUS`: more than one actor/object/time/interpretation remains plausible; response must preserve uncertainty or ask only the missing point.
- `UNKNOWN`: absent or unsupported; must not be filled from a template, prior case, or asset metadata.

## Enforcement

Every rendered claim must carry provenance from explicit proposition/event IDs or be emitted through an uncertainty-aware hypothesis path. `INFERRED_HYPOTHESIS`, `AMBIGUOUS`, and `UNKNOWN` are barred from `customerFacts` and from declarative customer-facing wording. Business implications remain `inference: true` and are never silently promoted.

Controlled pilot remains blocked until the hard gate is zero on consumed regression, browser validation, and a future fresh holdout.
