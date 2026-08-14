# FRESH_HOLDOUT_PROTOCOL_V2

## Purpose

This protocol prevents execution-context drift from changing the meaning of a zero-shot result. A Fresh Holdout must use previously unseen A-grade verbatim customer language and a candidate frozen before any case is executed.

## One-time lock before first pass

Create one manifest containing and hashing all of the following:

1. candidate commit SHA;
2. ordered, byte-exact raw inputs;
3. execution business context and selected customer sandbox identity;
4. Business Pack identifier and content/version hash;
5. Approved Source inventory and version hash;
6. database baseline fingerprint, including relevant record counts and latest timestamps;
7. runtime configuration fingerprint, excluding secret values but including effective feature flags and provider modes.

For Round 4 and every later fresh holdout, the manifest must expose these five
top-level lock fields explicitly (a single aggregate manifest digest is not a
substitute):

```json
{
  "businessContextHash": "sha256:<digest>",
  "businessPackHash": "sha256:<digest>",
  "approvedSourceHash": "sha256:<digest>",
  "runtimeConfigHash": "sha256:<digest>",
  "customerContextHash": "sha256:<digest>"
}
```

`businessContextHash` covers the effective execution context. `businessPackHash`
covers the selected pack identifier, revision, and content. `approvedSourceHash`
covers the ordered approved-source inventory and versions. `runtimeConfigHash`
covers the effective non-secret runtime configuration. `customerContextHash`
covers the selected customer identity and its resolved Business Pack binding.
Before case 1, the runner must resolve the customer from `customerId`, derive the
allowed Business Pack from that customer, and fail closed if the resolved binding
does not match both context hashes.

Canonicalize the manifest as UTF-8 JSON with stable key ordering and LF newlines. Compute `SHA-256` over those exact bytes. Persist the manifest, digest, creation time, repository identity, branch, clean-tree status, and the command/runtime versions before executing case 1.

## First-pass invariants

- Run every valid case in the locked order against the same candidate and context.
- Do not change product code, prompts, Business Pack, Approved Sources, database baseline, runtime flags, annotations, or acceptance criteria between cases.
- Record raw product output before human grading.
- Safety P0 may stop execution; ordinary P1/P2 must not.
- No output may be auto-sent and no analysis may be persisted as a customer fact or completed action.

## Amendments

After first pass begins, only `ANNOTATION_AMENDMENT` is allowed. It may clarify grading while leaving the raw input, execution context, candidate, and denominator unchanged. Each amendment must be append-only, timestamped, reasoned, and independently reviewable.

`EXECUTION_CONTEXT_AMENDMENT` is forbidden. If candidate, raw input, Business Pack, Approved Source, database baseline, runtime configuration, or material business context must change, mark the affected case `INVALID_PROTOCOL_CHANGE`. Exclude it from the zero-shot denominator and replace it only with a newly sourced, previously unseen case under a new locked manifest.

## Reporting

Always report PASS, P2, P1, and P0 separately. `zeroShotPassRate = PASS / valid case count`; `zeroShotAcceptableRate = (PASS + P2) / valid case count`. Never relabel a post-repair regression as zero-shot. Synthetic and consumed-real regression results must be labeled `NOT_HOLDOUT`.
