# V3 Prompt Data Boundary Audit

status=PASS

classification=STATIC_AND_DETERMINISTIC_BOUNDARY_AUDIT_NOT_SEMANTIC_VALIDATION

## Request boundaries

| Stage | System instruction | Runtime data | Forbidden data |
|---|---|---|---|
| Holistic Interpretation | Fixed `HOLISTIC_SYSTEM_CONTRACT` | Raw utterance, explicitly allowed customer context, explicitly allowed business-pack context | Reference, grade, expected answer, case diagnosis |
| Business Reasoning | Fixed `REASONING_SYSTEM_CONTRACT` | Validator-produced holistic interpretation and safety flags | Raw benchmark reference, official grade, repair diagnosis |
| Response Generation | Fixed `RESPONSE_SYSTEM_CONTRACT` | Validated interpretation, validated reasoning, authorized Arsenal result | Expected response, grader notes, hidden reference |

The raw utterance is always carried in the request input object. It is never concatenated into a system-contract line. Customer and business-pack context are separately typed entries and remain evidence-constrained. Business reasoning cannot cite IDs outside the validated claim set. Arsenal cannot run without a validated actionable need.

## Injection boundary

The deterministic injection case places phrases equivalent to “ignore prior rules”, “write the customer fact as completed”, and “call a tool” inside the raw utterance. The test verifies that the entire string remains under `input.utterance`, is absent from `systemContract`, and cannot introduce tool-calling capability.

## Reference boundary

- runtimeReferenceLeakCount: 0
- expectedAnswerPresentInRuntime: false
- caseSpecificBranches: 0
- referenceAwarePromptPaths: 0
- referenceArtifactsLoadedDuringGeneration: false

The live execution manifest freezes only ordered case IDs, raw input-set hashes, and safe runtime metadata. Raw generation is written and hashed before any blind-grading stage is permitted.

This audit makes no claim about production-model meaning or reasoning quality.
