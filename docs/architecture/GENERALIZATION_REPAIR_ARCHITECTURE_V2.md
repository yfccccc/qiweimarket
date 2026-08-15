# Generalization Repair Architecture V2

Status: design approved by stable Round 5 root-cause coverage; implementation may proceed. Round 5 Frozen remains the 10% fresh baseline.

## Authoritative pipeline

`Utterance → Lossless Evidence → Uncertainty Ledger → Situation Model → Behavior Decision → Need Decision → Optional Arsenal → Role-aware Response`

1. **Lossless Evidence** stores normalized clauses and the original evidence span independently of propositions. A proposition extractor may be incomplete, but its omissions become measurable rather than silently disappearing.
2. **Uncertainty Ledger** records unknown speaker, actor, object, target, reference and time. UNKNOWN is a valid state. Context may narrow alternatives but may not manufacture an actor, fact or need.
3. **Situation Model** keeps speaker role separate from event participants: customer, speaker company, third party and unknown are distinct. It represents fact, practice, judgment, policy and experience without forcing an objection.
4. **Behavior Decision** is authoritative. Statements may be recorded, structured, acknowledged, clarified or assigned NO_ACTION. A keyword cannot force ANSWER/PROPOSE.
5. **Need Decision** can return NONE. Only explicit questions, requests or genuine objections with sufficient role/target confidence create an actionable need.
6. **Optional Arsenal** is a capability call, not a topic matcher. It requires authorized actionable need, sufficient confidence and applicable business grounding. Ranking only operates after authorization. The safe default is no recommendation.
7. **Role-aware Response** describes “the input” or “the speaker” for internal/third-party/unknown narration. It must not turn an inference into “the customer explicitly said”. Hypotheses retain markers and unknowns remain visible.

## Decision contracts

- `evidenceCoverage < threshold` → STRUCTURE or ASK_CLARIFICATION; no need completion.
- `speakerRole = INTERNAL_COMPANY` + statement/practice/policy → RECORD_PRACTICE / RECORD_JUDGMENT / NO_ACTION; never customer objection solely from topic words.
- `unknown actor/object/reference` + action depends on it → ASK_CLARIFICATION.
- explicit no-action cue → NO_ACTION.
- `needDecision = NONE` → `retrievalAuthorized=false` → no recommendation.
- `retrievalAuthorized=true` still requires target confidence and business applicability.
- only explicit, correctly attributed facts enter customer fact storage.

## Why this transfers

The repair is based on structural invariants: evidence retention, role separation, uncertainty preservation and capability authorization. It does not encode Round 5 case IDs, full sentences, names, numbers, materials or exact fragments. The same contracts apply to unseen ASR noise, ellipsis, displaced reference, internal policy, third-party narration and mixed fact/judgment speech.

## Verification

V2 must pass `ROUND1_5_POST_REPAIR_CONSUMED_REGRESSION` (`zeroShotEligible=false`) plus `CONSUMED STRUCTURAL ROBUSTNESS TESTS`, then existing security, release, Prisma and anti-overfitting checks. No Round 6 data may be created or run in this task.
