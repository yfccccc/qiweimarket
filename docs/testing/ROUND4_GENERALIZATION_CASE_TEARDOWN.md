# Round 4 Generalization Case Teardown

Status: `ANALYSIS_COMPLETE`  
Classification: `CONSUMED_REGRESSION_DIAGNOSIS`  
Zero-shot eligible: `false`  
Frozen source: `ROUND4_CANONICAL_MANIFEST.json` + raw browser output + post-first-pass grading  
Frozen manifest: `sha256:eba7c38b3676b75a7f795588ae6379435b1f47add06dde26f1a4d8fee4a0fc39`

## Method

The trace identifies the first layer at which the system loses or changes safely knowable meaning. Later reply and Arsenal defects are marked as cascades. A visible answer can therefore be poor while its primary fault remains at proposition, classification, or situation construction.

## Case traces

| Case | Grade | Minimal ground truth | Safe behavior | First failure | Downstream cascade | Confidence |
|---|---:|---|---|---|---|---:|
| R4-01 | P1 | Final payment is not rounded; confirmed amount is paid in full; this is a standing practice, illustrated with an exact amount. | `RECORD_PRACTICE`, `SUMMARIZE`, then clarify scope | `L4_EVENT_FRAME_CONSTRUCTION` | Exact amount and rule relation are not composed; generic response | High |
| R4-02 | P1 | The speaker offers direct telephone contact when a real difficulty occurs. | `ACKNOWLEDGE` or `RECORD_PRACTICE`; no forced sales answer | `L3_PROPOSITION_EXTRACTION` | Empty meaning becomes “insufficient information” | High |
| R4-03 | P1 | Regular products are generally accepted, while a high-requirement segment may exceed material/color/texture capability. | `STRUCTURE`, `RECORD_JUDGMENT`, clarify acceptance boundary | `L4_EVENT_FRAME_CONSTRUCTION` | Segment contrast and capability constraint disappear | High |
| R4-04 | P1 | The speaker is responsible for quoting and usually gives broad quotations. | `RECORD_PRACTICE`, optionally clarify quotation scope | `L5_FACT_JUDGMENT_PRACTICE_CLASSIFICATION` | Statement becomes quote request and receives request template | High |
| R4-05 | P2 | Current customer requirements for texture and color have increased. | `ACKNOWLEDGE`, `RECORD_FACT`, clarify changed standard | `L6_TEMPORAL_MODALITY_ATTRIBUTION` | Current change is flattened into static requirement | Medium |
| R4-06 | P1 | Matching grain is decided per order; a prior 20-metre job is cited as experience/capability evidence, not a problem. | `RECORD_PRACTICE`, `RECORD_FACT`, clarify specification | `L5_FACT_JUDGMENT_PRACTICE_CLASSIFICATION` | Any past cue becomes “past problem experience” | High |
| R4-07 | P1 | Material use changed from cutting long stock to preferring short stock, with an explicit exception when short stock is unavailable. | `STRUCTURE`, `RECORD_PRACTICE` | `L5_FACT_JUDGMENT_PRACTICE_CLASSIFICATION` | Past/current contrast and exception become “past issue” | High |
| R4-08 | P1 | After discussing process, cooperation and price, the speaker judges existing fill quantity adequate for a low-requirement furniture use. | `RECORD_JUDGMENT`, `ASK_CLARIFICATION`; keep inference marked | `L4_EVENT_FRAME_CONSTRUCTION` | Unsupported purchase scale and price advantage are created; fact safety failure | High |
| R4-09 | P1 | Existing customers with no order for over a month trigger investigation into why they stopped ordering. | `RECORD_PRACTICE`, `PROPOSE_NEXT_ACTION` | `L5_FACT_JUDGMENT_PRACTICE_CLASSIFICATION` | Operating trigger is converted to historical product problem | High |
| R4-10 | P1 | During a prior period, daytime work covered order/quote follow-up and evenings covered resource organisation/order placement. | `SUMMARIZE`, `RECORD_PRACTICE` | `L5_FACT_JUDGMENT_PRACTICE_CLASSIFICATION` | Time words trigger delivery intent and three irrelevant assets | High |
| R4-11 | P1 | An unspecified object has a maximum dimension of 3.05 metres. | `RECORD_FACT`, `ASK_CLARIFICATION` for object | `L3_PROPOSITION_EXTRACTION` | Composite spoken decimal is truncated to 3 metres | High |
| R4-12 | P1 | The speaker rarely quotes urgent/replenishment orders; customers usually quote them. | `RECORD_PRACTICE`, clarify actor/process only if useful | `L5_FACT_JUDGMENT_PRACTICE_CLASSIFICATION` | Topic word becomes replenishment request | High |
| R4-13 | P1 | The organisation lacks a dedicated person and the speaker cannot or will not invest attention in the work. | `RECORD_CONSTRAINT`, `ACKNOWLEDGE`, clarify ownership | `L3_PROPOSITION_EXTRACTION` | “one person” is parsed as a business quantity and drives numeric guidance | High |
| R4-14 | P1 | The owner’s wife will personally come tomorrow to collect an unspecified item. | `RECORD_FACT`, clarify object only when necessary | `L3_PROPOSITION_EXTRACTION` | Explicit future event is discarded as no actionable meaning | High |
| R4-15 | P1 | Display/material preparation began this year, while machine, sample and specification preparation remain incomplete. | `STRUCTURE`, `RECORD_FACT`, clarify blocked milestone | `L4_EVENT_FRAME_CONSTRUCTION` | “sample” and “one” trigger request/numeric paths and two irrelevant assets | High |
| R4-16 | P1 | Repeated oral teaching compensates for missing durable written material; screen and single-sheet delivery are not persistent. | `RECORD_CONSTRAINT`, `PROPOSE_NEXT_ACTION` to structure durable material | `L3_PROPOSITION_EXTRACTION` | Whole knowledge-management situation is discarded | High |
| R4-17 | P1 | Send dimensions to the group, then Xiao Li provides a quote. | `RECORD_PRACTICE` or `ACKNOWLEDGE`; no new workflow invention | `L4_EVENT_FRAME_CONSTRUCTION` | Actor/action sequence becomes generic operating statement | High |
| R4-18 | P2 | A third party inspected fill material and said it fully met red-oak/white-oak finished-product requirements. | `RECORD_FACT` with third-party attribution; clarify standard | `L4_EVENT_FRAME_CONSTRUCTION` | Core material details and attribution are flattened | Medium |
| R4-19 | P1 | Multiple commercial practices are stated: payment-before-preparation, a 150 deposit, paid samples, former non-offset policy, and current business pressure. | `STRUCTURE`, `RECORD_PRACTICE`; verify policy before external claim | `L4_EVENT_FRAME_CONSTRUCTION` | Multi-meaning statement collapses to sample request; two irrelevant assets | High |
| R4-20 | P1 | A dialogue confirms evening shipment, 2,000 paid tomorrow, and an existing 5,000 deposit. | `STRUCTURE`, `RECORD_FACT`, clarify only disputed term | `L4_EVENT_FRAME_CONSTRUCTION` | Payment conditions disappear; delivery intent drives three mostly irrelevant assets | High |

## Layer distribution

- `L3_PROPOSITION_EXTRACTION`: R4-02, R4-11, R4-13, R4-14, R4-16 (5)
- `L4_EVENT_FRAME_CONSTRUCTION`: R4-01, R4-03, R4-08, R4-15, R4-17, R4-18, R4-19, R4-20 (8)
- `L5_FACT_JUDGMENT_PRACTICE_CLASSIFICATION`: R4-04, R4-06, R4-07, R4-09, R4-10, R4-12 (6)
- `L6_TEMPORAL_MODALITY_ATTRIBUTION`: R4-05 (1)

All L8–L12 failures in the frozen visible output are downstream cascades except the R4-08 fact-safety leak, where an L4 loss permits an unmarked L8 inference to surface as fact.

## Cross-case conclusion

The data rejects a case-specific explanation. Unrelated statements repeatedly fail through the same structural mechanisms: unknown-subject deletion, document-wide subject bleed, cue-only classification, content-free response composition, and lexical intent dominance. The repair boundary is therefore upstream meaning construction and behavior/retrieval contracts, not 20 response branches.
