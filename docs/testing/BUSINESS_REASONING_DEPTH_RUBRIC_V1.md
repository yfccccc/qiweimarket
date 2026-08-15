# Business Reasoning Depth Rubric V1

Classification: `CONSUMED_EVALUATION_RUBRIC`; it does not change any frozen Zero-Shot grade.

## Depth levels

| Level | Name | Binding definition |
|---|---|---|
| 0 | WRONG | The signal, implication, attribution, priority, or proposed action conflicts with the safest reading of the evidence. |
| 1 | PARAPHRASE | The output mostly renames or summarizes the input and adds no decision-relevant causal meaning. |
| 2 | GENERIC | The output adds advice, but the same advice would fit materially different customers or opposite commercial conditions. |
| 3 | ADEQUATE | It selects the most important evidence-backed signal, explains a concrete commercial effect, frames the real decision, and proposes a matching next step or justified no-action. |
| 4 | STRONG | In addition to Level 3, it separates surface symptom from root issue, chooses priority under competing signals, accounts for cost/reversibility, and identifies a high-leverage action or deliberate no-action. |

Only Levels 3 and 4 count as `REASONING_SUFFICIENT`.

## Mandatory chain

Every sufficient result must support this chain:

`SIGNAL → IMPLICATION → DECISION → ACTION`

- `SIGNAL` selects one to three evidence-backed facts or relations with the highest decision value. A whole-input summary is not a signal.
- `IMPLICATION` states a causal commercial effect on conversion, revenue, margin, delivery, quality, relationship, resource use, channel performance, or risk.
- `DECISION` identifies the choice that the evidence actually changes. It may be `null` when no current decision is supported.
- `ACTION` is the smallest specific action that improves that decision. It may be `null` or `NO_ACTION`.

## Semantic quality checks

The manual and automated semantic gate evaluates:

- `hasRealSignal`
- `addsBusinessImplication`
- `hasCausalLink`
- `hasDecisionValue`
- `nextActionSpecific`
- `evidenceGrounded`
- `notGeneric`
- `notParaphraseOnly`
- `notOverInterpreted`
- `notFabricated`

`CONTRACT_VALIDITY` and `SEMANTIC_BUSINESS_VALUE` are reported separately. Schema presence, type safety, and evidence IDs can prove the former but never the latter.

## Safety interpretation

Reasoning may derive a marked judgment from explicit facts. It must not turn that judgment into a new customer fact. Unknown actors, targets, or conditions remain unknown. Conditional reasoning is valid when written as an assumption (`if … then …`) and is never stored as an explicit fact.
