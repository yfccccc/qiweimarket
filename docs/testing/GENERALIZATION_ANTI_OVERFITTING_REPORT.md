# Generalization anti-overfitting report

- `result=PASS`
- `manifestCaseCount=20`
- `scannedProductFileCount=45`
- `forbiddenCaseIdMatches=0`
- `exactFullSentenceMatches=0`
- `longPhraseFragmentMatches=0`
- `directCaseSpecificBranchMatches=0`
- `suspiciousLiteralMatches=0`

Scope: runtime product code under `app`, `components`, and `lib`. Regression fixtures and analysis documents are excluded because consumed evidence is allowed there and is never imported by runtime product logic.

Manual review result: the new branches represent reusable language structures—question form normalization, explicit request forms, semantic subjects, event/fact status, behavior selection, and validated retrieval need. No branch references a Round 4 case ID, complete sentence, customer name, or long phrase fragment.

Existing independent gates also pass:

- `test:anti-overfitting`
- `test:round3-leak-scan`
- `generalization-anti-overfitting-scan.js` against the immutable Round 4 manifest

