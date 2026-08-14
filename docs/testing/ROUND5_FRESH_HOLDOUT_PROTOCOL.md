# Round 5 fresh holdout protocol

## Status

`PROTOCOL_ONLY`. No Round 5 case has been created or executed in this repair sequence.

## Eligibility

Round 5 inputs must be newly obtained real customer-language evidence after this repair candidate is frozen. The following are permanently ineligible:

- every Round 1–4 sentence;
- rewrites, completions, or excerpts of those conversations;
- synthetic or model-generated paraphrases;
- any sentence used in development, debugging, regression, prompt tuning, or review before candidate freeze.

Each candidate input must have provenance, acquisition time, consent/approval status, and a fresh-eligibility audit independent of product code.

## Freeze order

Before the first execution, freeze in this order:

1. candidate commit and clean working tree;
2. execution customer, Business Pack, Approved Source versions, database baseline, and runtime configuration;
3. all verbatim inputs in one canonical manifest;
4. manifest SHA-256;
5. grader version and scoring rubric.

After execution begins, no product code, prompt, intent rule, semantic rule, context, asset, grader, or threshold may change. Protocol-changing cases are invalid rather than silently re-run.

## First-pass evidence

For every case record raw input, raw product output, meaning representation, event frames, fact status, uncertainty, behavior, Advisor replies, Arsenal items/reasons, customer identity, URLs, refresh/switch results, Action Log state, console/network errors, and external-send state.

Freeze separate canonical artifacts and hashes for:

- manifest;
- raw browser first pass;
- post-first-pass human grading;
- final frozen result;
- fresh-eligibility audit.

## Scoring

Use `PASS / P2 / P1 / P0` without changing historical definitions. Report PASS and acceptable rates separately. Required dimensions include meaning capture, statement understanding, event/actor/target/attribution accuracy, temporal/modality accuracy, fact/practice/judgment classification, uncertainty, behavior selection, fact fabrication, Arsenal precision/false-positive/false-negative/fail-closed accuracy, sales usability, cross-customer isolation, wrong-customer writes, metadata leakage, console errors, and external messages.

## Release boundary

Round 5 readiness for a controlled pilot requires a genuine fresh first pass meeting the formal pilot gate. Consumed regression success alone cannot set `readyForControlledTeamPilot=true` and cannot be named `GENERALIZATION_PASS`.

