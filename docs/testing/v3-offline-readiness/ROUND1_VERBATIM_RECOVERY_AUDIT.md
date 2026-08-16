# Round 1 Verbatim Recovery Audit

status=ROUND1_VERBATIM_RECOVERY_COMPLETE

- recoveredCaseCount: 20
- evidenceConfidence: HIGH
- sourceArtifact: `evidence://2026/08/12/019ff66f-8fd1-72f0-b08e-3fb8391705b8/HOLDOUT_PILOT_SEQUENCE_02_MANIFEST.json`
- sourceHash: `69211647a5fb584f0f63bf6d33b2066be40105076829b78dd20fd6d3e62e9966`
- recoveredIdentity: `HOLDOUT_PILOT_SEQUENCE_02 / H01-H20`
- frozenFirstPass: `2/20 = 10%`
- availableConsumedCases: `140/140`

## Identity chain

The source is not a reconstruction. It is the original pre-execution manifest containing all 20 approved, real, unseen verbatim inputs. Its frozen Zero-Shot report records 2 PASS, 4 P2, 14 P1, 0 P0, exactly 10%. The immediately following generalization sequence identifies that holdout as the preceding 10% result and prohibits changing H01-H20. Later formal history records Round 1 as 10%. This establishes the source-event and result lineage at high confidence.

No grader description, output, summary, paraphrase, or inferred input was used.
