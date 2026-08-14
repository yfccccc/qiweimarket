# Round 4 Arsenal Retrieval Causal Trace

Frozen precision: `1/10 = 10%`  
Triggered cases: `4/20`  
Primary failure location: `Need/Query authorization`, not score threshold.

| Case | Frozen inferred need | Retrieval query/driver | Retrieved | Expected need/behavior | Failure |
|---|---|---|---|---|---|
| R4-10 | Delivery schedule certainty | `deliveryIntent` from time/work-schedule language | urgent scheduling; stable delivery; sample/first order | Record/summarize historical work routine; no current asset need | `WRONG_NEED`, `WRONG_QUERY`, `LEXICAL_OVERMATCH`, `NO_FAIL_CLOSED` |
| R4-15 | Sample request / numeric clarification | `sampleRequest` from mention of incomplete sample | quality/color control; sample/first order | Structure incomplete preparation status; no explicit request for material | `WRONG_NEED`, `LEXICAL_OVERMATCH`, `NO_FAIL_CLOSED` |
| R4-19 | Sample request | `sampleRequest` from sample-fee policy statement | quality/color control; sample/first order | Record and verify commercial policies; no explicit request for sample asset | `WRONG_NEED`, `LEXICAL_OVERMATCH`, `NO_FAIL_CLOSED` |
| R4-20 | Current delivery | `deliveryIntent` from confirmed shipment statement | urgent scheduling; stable delivery; sample/first order | Structure payment/shipment terms; at most one conditional delivery record, no unsolicited bundle | `WRONG_NEED`, `WRONG_QUERY`, `RANKING_FAILURE` |

## Causal chain

`surface topic token → request-like legacy signal → unvalidated inferred need → retrieval driver authorized → metadata scorer returns matching items → UI presents bundle`

The ranker is behaving consistently with a bad query. Raising `SALES_ASSET_MINIMUM_RELEVANCE` would hide some returned items but would leave the wrong need and authorization intact.

## V1 retrieval contract

Retrieval is permitted only when all are true:

1. recommended behavior is `ANSWER`, `PROPOSE_NEXT_ACTION`, or `ARSENAL_RETRIEVAL`;
2. need source is explicit or a marked, high-confidence inference;
3. target and business subject are sufficiently specific;
4. the utterance is not merely record/acknowledge/structure behavior;
5. the item is applicable to the resolved Business Pack/customer scope.

Otherwise the correct result is `NO_RECOMMENDATION`. Ranking happens only after authorization and cannot repair a bad query.
