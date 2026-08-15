# Round 5 Generalization Case Teardown

Status: `ROUND5_ROOT_CAUSE_IDENTIFIED`
Evidence boundary: frozen Round 5 raw browser output and frozen post-first-pass grading only. No Frozen file was edited and no product repair was made before this teardown.

## Result

- 20/20 cases torn down; 18 non-PASS cases have exactly one first failure layer.
- Primary failures: L2 proposition 5, L3 event frame 4, L4 fact status/classification 6, L5 attribution 3. R5-04 and R5-12 remain PASS controls.
- L7–L13 failures are cascade failures unless explicitly identified otherwise. The three Arsenal false positives are downstream consequences of invalid need authorization, not independent retrieval-ranking misses.

| Case | Grade | Minimal safe meaning | Expected behavior | First failure | Primary mechanism | Cascades |
|---|---:|---|---|---|---|---|
| R5-01 | P1 | Third-party carbonization/PR/cold-press comparison plus industry judgment | STRUCTURE / RECORD_JUDGMENT | L2 | first proposition omitted; relation fragmentation | L3,L7,L9,L12 |
| R5-02 | P1 | conditional company aftersales policy | RECORD_PRACTICE / RECORD_JUDGMENT | L2 | commitment predicate dropped | L5,L7,L9,L12,L13 |
| R5-03 | P2 | named actor + recent effort + TikTok source + orders | RECORD_FACT / ACKNOWLEDGE | L3 | event participants/source/time lost | L6,L12 |
| R5-04 | PASS | noisy practice with unknowns retained | RECORD_PRACTICE / CLARIFY / FAIL_CLOSED | — | control | — |
| R5-05 | P1 | customer qualification/service practice and effect | STRUCTURE / RECORD_* | L2 | comparison relation fragmented | L7,L8,L9,L12 |
| R5-06 | P1 | supplier/self-production practice comparison | STRUCTURE / RECORD_PRACTICE / CLARIFY | L4 | practice retyped as concern | L5,L7,L9,L12,L13 |
| R5-07 | P1 | internal sales-value/compensation judgment | RECORD_JUDGMENT / CLARIFY | L5 | speaker role assigned to customer | L7,L9,L12,L13 |
| R5-08 | P2 | multi-part use/process account plus summary judgment | RECORD_JUDGMENT / CLARIFY / FAIL_CLOSED | L3 | only final clause survived | L7,L12 |
| R5-09 | P1 | on-demand testing/customs-document capability | RECORD_PRACTICE / RECORD_FACT | L4 | capability statement retyped as request | L5,L8,L9,L12 |
| R5-10 | P2 | sales-volume natural-result causal judgment | RECORD_JUDGMENT / STRUCTURE | L3 | target/causal edge weakened | L7,L12 |
| R5-11 | P2 | self-made graded board vs purchased board | RECORD_JUDGMENT / RECORD_PRACTICE | L5 | actor/source attribution weak | L6,L12 |
| R5-12 | PASS | price is a small part of overall experience | RECORD_JUDGMENT / STRUCTURE | — | control | — |
| R5-13 | P2 | conditional order amount/quantity capability | RECORD_* / CLARIFY | L2 | quantity relation dropped | L3,L6,L12 |
| R5-14 | P2 | price-quality-grade-color-texture relation | RECORD_JUDGMENT / STRUCTURE | L4 | mixed relation flattened | L7,L12 |
| R5-15 | P1 | internal per-order cost/loss/numeric practice | STRUCTURE / RECORD_* | L4 | internal practice retyped as objection | L5,L8,L9,L12,L13 |
| R5-16 | P1 | internal continuity/person-change risk judgment | RECORD_JUDGMENT / CLARIFY | L5 | internal speaker assigned to customer | L7,L9,L12,L13 |
| R5-17 | P2 | special-order meeting/handoff/supervision workflow | STRUCTURE / RECORD_PRACTICE | L3 | workflow event chain truncated | L12 |
| R5-18 | P1 | noisy payment + integrity judgment + practice | STRUCTURE / RECORD_JUDGMENT / CLARIFY | L2 | payment/trust propositions omitted | L3,L7,L12 |
| R5-19 | P1 | internal small/multi-spec/old-customer exception policy | STRUCTURE / RECORD_* | L4 | policy retyped as price/delivery objection | L5,L7,L9,L10,L11,L12,L13 |
| R5-20 | P1 | internal organization/quality/inspection practice | STRUCTURE / RECORD_* | L4 | management practice retyped as customer quality concern | L5,L7,L9,L10,L11,L12,L13 |

The complete field-level teardown, including known/unknown facts, allowed and forbidden inference, speaker/actor/target/object, temporal/modality/attribution, and actual pipeline decisions, is in `ROUND5_GENERALIZATION_CASE_TEARDOWN.json`.
