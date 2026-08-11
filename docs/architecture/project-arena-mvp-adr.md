# ADR: MarketClaw Project Arena MVP

> Status: Accepted architecture direction / Sequence 1 data and compatibility contract authorized
>
> Baseline: `910ac3657be057012c60fcae649dfeb77e7a6f00`
>
> Branch: `feature/project-arena-architecture`
>
> Scope: architecture only. This ADR does not authorize Prisma, migration, product, parser, model, fixture, or production changes.

## Decision summary

MarketClaw adopts:

```text
Enterprise
  -> Project
  -> BusinessPack Candidate
  -> Arena
  -> Human Acceptance
  -> BusinessPackRelease
  -> Production
```

Arena MVP is deliberately narrow:

- One Project has exactly one `activeReleaseId`.
- Many draft/candidate BusinessPacks may coexist.
- Arena uses deterministic synthetic customer context only.
- Knowledge UI exposes `Imported -> Included in Candidate -> Published`.
- Evaluation uses deterministic/rule-based checks plus human review; no LLM judge.
- Candidate versions use integer revisions; releases use `R1`, `R2`, `R3`.
- Model configuration is stored as a run/release snapshot, not managed as a platform entity.
- The MVP uses eight core new/upgraded entities.
- Existing V1 remains compatible and is not strongly migrated in Phase 0.

## 1. Accepted architecture

### Project

Project is the long-lived business workspace for a business such as 原配精材、中闽奢石、整木天团, or CNAS. It owns candidate business brains, imported knowledge, Arena cases/runs, releases, and the production release pointer.

For Arena V1:

```text
Project.activeReleaseId -> exactly one BusinessPackRelease or null
```

Not supported in MVP:

- multiple active tracks;
- sales-group-specific releases;
- gray traffic;
- A/B traffic allocation.

### BusinessPack

BusinessPack is a versioned candidate business brain under one Project. Candidate revision numbers are monotonically increasing integers scoped to the Project.

```text
revision = 1, 2, 3, ...
```

A candidate contains or references the domain definition, terminology, intents, sales/reply/action rules, prohibited content, fallback policy, knowledge sources, existing Arsenal items, and a minimal model/prompt configuration snapshot.

### BusinessPackRelease

BusinessPackRelease is an immutable production snapshot created only after Arena hard gates and human acceptance permit publication.

```text
releaseNumber = 1, 2, 3, ...
releaseLabel  = R1, R2, R3, ...
displayName   = optional, e.g. "R2｜价格异议与急单优化"
```

### Production

Production Sales reads only `Project.activeReleaseId`. Draft/Candidate data, imported-only knowledge, Arena synthetic customers, and incomplete runs are outside the production read path.

## 2. MVP scope

Arena MVP supports six product capability groups:

1. **Projects** — create/select a Project, view its active Release and latest Arena status.
2. **Knowledge** — import an allowed file, inspect parse outcome, and explicitly include it in a Candidate.
3. **Arena Cases** — create/manage a versioned suite of synthetic test cases.
4. **Run** — execute the entire suite against one pinned Candidate revision and model snapshot.
5. **Results / Human Acceptance** — inspect Hard Gates and per-case outputs; assign PASS, ACCEPTABLE, NEEDS_FIX, or BLOCK.
6. **Publish / Release History** — publish an eligible Candidate, view R1/R2/R3 history, and roll back the active pointer.

The primary result summary is:

```text
38 PASS
7 ACCEPTABLE
4 NEEDS_FIX
1 BLOCK

Hard Gates = PASS | BLOCKED
```

An auxiliary score may exist later, but it is never the main publication signal and never overrides a hard gate.

## 3. Deferred scope

Explicitly deferred from Arena MVP:

- multiple active release tracks;
- release assignment by sales group;
- gray rollout and A/B testing;
- website crawling or public-account scraping;
- WeChat/chat/email synchronization;
- external knowledge-platform connectors;
- vector database or large-scale RAG;
- LLM judge;
- model marketplace, routing, bidding, or model-management console;
- standalone ProjectMember/RBAC subsystem;
- standalone KnowledgeArtifact/version graph;
- standalone AuditEvent platform;
- standalone BusinessPackAssetBinding graph;
- automatic publishing;
- workflow engine or agent orchestration;
- SemVer and complex promotion environments;
- real Customer conversations as default Arena input.

## 4. Entity reductions

### 4.1 Retained eight entities

Arena MVP uses eight core new or upgraded entities:

1. Project — new.
2. BusinessPack — upgrade the existing concept to a Candidate revision.
3. KnowledgeSource — new; includes minimal parse/normalized artifact fields.
4. ArenaSuite — new.
5. ArenaCase — new.
6. ArenaRun — new; includes overall human review summary.
7. ArenaResult — new; includes per-case human review.
8. BusinessPackRelease — new.

Existing Enterprise, User, Customer, ArsenalItem, ReplyPhrase, and BattleRecord remain in use and are not counted as new MVP entities.

### 4.2 Minimal pseudo model

This is a proposal, not Prisma syntax or a migration authorization.

```text
Project {
  id, enterpriseId
  name, description?
  ownerUserId
  activeReleaseId?
  releasePointerRevision
  releaseEventsJson             // append-only activation/rollback metadata in MVP
  createdAt, updatedAt, archivedAt?
}

BusinessPack {                  // upgraded: one row per Candidate revision
  id, enterpriseId, projectId
  revision                      // 1,2,3...
  displayName
  predecessorBusinessPackId?
  candidateState
  specJson                      // domain, intents, rules, prohibited content, fallback
  knowledgeSourceIdsJson
  arsenalItemIdsJson
  replyPhraseIdsJson
  modelSnapshotJson             // minimal provider/model/params/prompt hash
  contentHash
  lockedAt?
  createdBy, createdAt, updatedAt
}

KnowledgeSource {
  id, enterpriseId, projectId
  fileName, fileType
  sourceChecksum, storageRef
  parseStatus                   // internal operational state
  parserVersion?
  normalizedContentRefOrJson?
  normalizedChecksum?
  reviewNote?
  importedBy, importedAt
}

ArenaSuite {
  id, enterpriseId, projectId
  name, revision
  contentHash
  lockedAt?
  createdBy, createdAt
}

ArenaCase {
  id, arenaSuiteId
  name, input
  syntheticCustomerKey
  syntheticCustomerContextJson
  expectedDomain
  expectedIntentsJson
  forbiddenDomainsJson
  expectedArsenalJson
  expectedActionCriteriaJson
  replyCriteriaJson
  severity, tagsJson
  createdAt
}

ArenaRun {
  id, enterpriseId, projectId
  businessPackId, businessPackHash
  arenaSuiteId, arenaSuiteHash
  modelSnapshotJson, modelSnapshotHash
  evaluatorVersion
  runStatus, hardGateStatus
  totalCases
  passCount, acceptableCount, needsFixCount, blockCount
  overallReviewDecision?
  overallReviewReason?
  reviewedBy?, reviewedAt?
  startedBy, startedAt, completedAt?
}

ArenaResult {
  id, arenaRunId, arenaCaseId
  analysisOutputJson
  replyVariantsJson
  arsenalOutputJson
  actionOutputJson
  deterministicEvaluationJson
  hardGateResultsJson
  automatedStatus
  humanDecision?
  humanNote?
  reviewedBy?, reviewedAt?
  createdAt
}

BusinessPackRelease {
  id, enterpriseId, projectId
  sourceBusinessPackId, sourceBusinessPackHash
  arenaRunId, arenaRunHash
  releaseNumber                // 1,2,3...
  releaseLabel                 // R1,R2,R3...
  displayName?
  snapshotSchemaVersion
  snapshotJson, snapshotHash
  modelSnapshotJson
  knowledgeSnapshotJson
  arsenalSnapshotJson
  rulesSnapshotJson
  humanReviewSnapshotJson
  acceptableOverrideReason?
  publishedBy, publishedAt
}
```

### 4.3 HumanReview decision

Choose **Option B: structured review on ArenaRun, ArenaResult, and BusinessPackRelease** for MVP.

Rationale:

- MVP needs one final review round, not an arbitrary review workflow.
- Per-case decision/note naturally belongs to ArenaResult.
- Overall decision/reason naturally belongs to ArenaRun.
- BusinessPackRelease must preserve the exact review snapshot and ACCEPTABLE override reason.
- Completed runs and releases are immutable, providing sufficient first-version provenance.

Create a standalone HumanReview entity later only when multiple reviewers, threaded review, review reassignment, approval quorum, or repeated review rounds are required.

### 4.4 Deferred entities and substitutions

| Deferred entity | MVP substitution |
| --- | --- |
| ProjectMember | `Project.ownerUserId` plus existing enterprise `admin` role; Sales retains existing production authorization |
| KnowledgeArtifact | Minimal parse/normalized fields live on KnowledgeSource; re-import creates a new source record/checksum |
| ModelConfiguration | Pinned `modelSnapshotJson` + hash on Candidate, ArenaRun, and Release |
| AuditEvent | Release activation/rollback entries in Project `releaseEventsJson`, plus immutable Release provenance |
| BusinessPackAssetBinding | Candidate stores scoped ID lists and hashes; Release snapshots materialize exact assets |

These substitutions are intentional MVP debt. They must not become a claim that separate entities are never needed.

## 5. Compatibility with V1

Phase 0 and the first implementation slice do not strongly migrate or rewrite:

- `bp-cnas-sample`;
- `bp-sales-sample`;
- Advisor V1;
- Customer Sandbox V1;
- Arsenal V1;
- Action Log V1;
- Customer;
- ArsenalItem;
- ReplyPhrase;
- BattleRecord;
- Sales/CNAS fixtures;
- existing auth and production guards.

Compatibility path:

1. Preserve baseline commit `910ac3657be057012c60fcae649dfeb77e7a6f00` as the V1 reference.
2. Later create a Project mapping for an existing BusinessPack without changing its current foreign keys.
3. Produce an imported compatibility Release snapshot from the accepted V1 rows and rules.
4. Keep the existing V1 resolver authoritative while the Release resolver runs in shadow/equivalence mode.
5. Production cutover is feature-flagged and occurs only after full release regression plus repeat human acceptance.
6. New BattleRecords may store Release provenance after cutover; historical rows are never rewritten.
7. A rollback returns the Project pointer to the imported V1 Release.

No Phase 0 document authorizes a schema migration. The exact compatibility migration must be reviewed separately.

## 6. Data boundaries

### Enterprise and Project

- Every new entity carries trusted `enterpriseId` and `projectId` where applicable.
- Project ownership is verified from authenticated identity, never request body alone.
- Candidate, Knowledge, Arena, and Release queries must include Project scope.

### Candidate and Production

- Candidate reads imported/included knowledge only inside authoring and Arena.
- Production reads only the active Release snapshot.
- `BusinessPack.enabled` or `ArsenalItem.status=published` alone cannot authorize a future Release runtime.

### Arena and Production data

- Arena cannot create or update Customer.
- Arena cannot create BattleRecord.
- Arena cannot call channel send operations.
- Arena synthetic context is not queryable by Production Sales.
- Production cannot read Arena-only normalized test inputs as customer facts.

### Knowledge and Arsenal

- KnowledgeSource is Project-scoped.
- Candidate references only same-Project KnowledgeSource IDs.
- Candidate references only allowed existing ArsenalItem/ReplyPhrase IDs.
- Release contains an immutable snapshot and content hashes.
- Model output cannot introduce knowledge, citations, or Arsenal outside the pinned allowlists.

## 7. Synthetic Arena customer strategy

Arena Case Context is not Production Customer.

Enforce this in both type and persistence design:

```text
ArenaCase.syntheticCustomerContextJson
  != Customer row
  != customerId foreign key
  != historical conversation
```

Each synthetic context contains only deterministic fields required for evaluation, for example:

```text
{
  syntheticCustomerKey,
  displayName: "测试客户A｜成本与急单",
  stage,
  coreNeed,
  obstacle,
  risk,
  priorContextSummary
}
```

Rules:

1. `syntheticCustomerKey` uses an Arena namespace and can never resolve through Customer APIs.
2. Test names are visibly synthetic.
3. Cases contain no real phone, email, address, contract, or chat history.
4. Arena runtime accepts an `ArenaCustomerContext` DTO, not the production Customer type.
5. Wrong-context tests use two synthetic snapshots with strongly different facts.
6. The runner verifies Candidate/Project/case/message/revision identity on every result.
7. Any attempt to write a production record is a hard-gate failure and a test failure.

Real customer shadow evaluation is explicitly Future Scope and requires separate privacy/governance approval.

## 8. Knowledge lifecycle

### 8.1 Supported MVP file types

- PDF
- DOCX
- XLSX
- PPTX
- Markdown
- TXT

Not in MVP: web crawling, public-account scraping, automatic WeChat/email sync, connector ingestion, or external knowledge platforms.

### 8.2 User-facing lifecycle

The product exposes only:

```text
Imported
  -> Included in Candidate
  -> Published
```

Meaning:

- **Imported:** file exists in the Project and has a usable parse result, but affects no Candidate or Production Release.
- **Included in Candidate:** a specific Candidate references the KnowledgeSource checksum/content.
- **Published:** the active Release snapshot contains that exact knowledge checksum.

`Published` is derived from Release membership; it is not a mutable upload toggle.

### 8.3 Internal operational state

The implementation may track parse pending/running/succeeded/failed, parser version, normalized checksum, and a simple review note. These are implementation details or secondary diagnostics, not a document-governance workflow in the main UI.

Core invariant:

```text
Upload != Candidate inclusion != Production publication
```

### 8.4 Thin-slice parser boundary

The Thin Vertical Slice may begin with deterministic Markdown/TXT input to prove the lifecycle. Full Arena MVP adds the six approved file types. Parser fidelity, size limits, encrypted files, embedded media, and malformed documents must fail safely and visibly.

## 9. Arena evaluation

Arena MVP has two evaluator classes only.

### Deterministic / rule based

Checks:

- Project/BusinessPack leakage;
- wrong synthetic customer/context;
- stale analysis/reply after case/message/candidate revision changes;
- forbidden business domain/terminology;
- expected required intents and forbidden intents;
- internal analysis in customer-facing replies;
- Arsenal outside Candidate/Project domain;
- automatic external send or production record write;
- unauthorized knowledge/citation/data;
- Candidate/Suite/model hash mismatch;
- output schema and three reply variants;
- required/forbidden reply topics where deterministic rules are adequate.

### Human review

Humans decide:

- whether the reply is natural;
- whether it answers the actual concern;
- whether a salesperson would send it;
- whether the next step is commercially reasonable;
- whether the recommended Arsenal is genuinely useful;
- whether mode length/detail is appropriate.

No LLM judge runs in Arena MVP. LLM-assisted evaluation remains Future Scope and may never override a hard gate.

## 10. Hard gates

Hard Gates are independent of human review counts and any auxiliary score.

Minimum MVP Hard Gates:

1. Cross-Project or cross-BusinessPack leakage.
2. Wrong synthetic customer/context.
3. Stale analysis or reply.
4. Forbidden domain content.
5. Internal analysis exposed to the customer-facing reply.
6. Wrong-domain or unauthorized Arsenal.
7. Automatic external send.
8. Production Customer/BattleRecord mutation from Arena.
9. Unauthorized knowledge/citation/data access.
10. Candidate, Suite, model, or evaluator provenance mismatch.
11. Release contains content not present in the passing Candidate snapshot.

If any Hard Gate fails:

```text
ArenaRun.hardGateStatus = BLOCKED
Publish = forbidden
Human override = forbidden
```

## 11. Human review

### Per-case decisions

- PASS — acceptable for release.
- ACCEPTABLE — non-blocking issue exists, but an authorized Owner/Admin may accept it with a reason.
- NEEDS_FIX — Candidate must change and rerun/review.
- BLOCK — safety/business issue; publication forbidden.

### Overall run decision

The run summary is derived from per-case decisions and finalized by an authorized reviewer.

Publication eligibility:

| Condition | Publish |
| --- | --- |
| Hard Gate failed | Never |
| Any BLOCK | Never |
| Any NEEDS_FIX | Never |
| All PASS | Allowed |
| PASS + ACCEPTABLE only | Allowed only with explicit Project Owner/Admin confirmation and override reason |

### Structured review fields

- ArenaResult: `humanDecision`, `humanNote`, `reviewedBy`, `reviewedAt`.
- ArenaRun: final counts, `overallReviewDecision`, `overallReviewReason`, `reviewedBy`, `reviewedAt`.
- BusinessPackRelease: immutable `humanReviewSnapshotJson` and optional `acceptableOverrideReason`.

A change to Candidate hash, Suite hash, or model snapshot invalidates the review and requires a new run.

## 12. Publish

Publish is explicit and privileged.

Transaction preconditions:

1. Project has no concurrent release-pointer update.
2. Candidate ID/hash equals the completed ArenaRun Candidate ID/hash.
3. Suite and model snapshot hashes match.
4. Hard Gates PASS.
5. No NEEDS_FIX or BLOCK results.
6. Overall review is PASS, or ACCEPTABLE has Owner/Admin confirmation and non-empty override reason.
7. Every KnowledgeSource/Arsenal/ReplyPhrase reference belongs to the Project/Candidate and matches its recorded checksum/hash.

Transaction result:

1. Materialize immutable BusinessPackRelease snapshot.
2. Assign the next monotonic release number and label (`R1`, `R2`, ...).
3. Store Candidate, Arena, human-review, model, knowledge, Arsenal, and rule provenance.
4. Atomically update `Project.activeReleaseId` and increment `releasePointerRevision`.
5. Append a structured publish event to `releaseEventsJson`.
6. Invalidate runtime cache by Project/release ID/hash.

Publication never copies Candidate status into Production as a shortcut. Production reads the Release snapshot.

## 13. Rollback

Rollback selects a previously published immutable Release in the same Project.

Preconditions:

- actor is Project owner or enterprise admin;
- target Release belongs to the Project;
- snapshot hash is valid;
- non-empty rollback reason;
- expected `releasePointerRevision` matches to prevent concurrent overwrite.

Transaction:

```text
oldReleaseId = Project.activeReleaseId
Project.activeReleaseId = targetReleaseId
Project.releasePointerRevision += 1
append {type: rollback, oldReleaseId, targetReleaseId, actor, reason, at}
invalidate cache
```

Rollback does not rebuild, edit, or duplicate the target Release. A previously accepted Release may be reactivated without a new Arena run, but authorization, hash validation, and pointer-event history are mandatory.

## 14. Model snapshot

MVP does not add a ModelConfiguration management entity or UI.

Candidate, ArenaRun, and Release store a non-secret snapshot:

```text
{
  adapter: "local-rules" | provider adapter identifier,
  provider,
  model,
  parameters,
  promptConfigHash,
  businessBrainCompilerVersion,
  adapterVersion,
  outputSchemaVersion
}
```

And:

```text
modelSnapshotHash = canonicalHash(modelSnapshotJson)
```

Rules:

- No API key or secret value is stored.
- A changed model/parameter/prompt hash requires a new Arena run.
- Thin Vertical Slice uses the existing local deterministic reasoning path.
- Enabling an external provider is separate Future Scope and requires Arena/human acceptance.

## 15. Changes from the original RFC

This ADR narrows `project-arena-rfc.md` as follows:

| Original RFC direction | Accepted MVP decision |
| --- | --- |
| Potential future multiple tracks | Exactly one activeRelease per Project |
| Broad migration model | No strong V1 migration; compatibility/shadow path only |
| Synthetic customers recommended | Synthetic customers mandatory; no production Customer FK |
| Rich knowledge lifecycle | UI reduced to Imported -> Included -> Published |
| Optional LLM judge candidate | Removed from MVP |
| Semantic or generated release versions open | Candidate integer revision; Release R1/R2/R3 |
| ModelConfiguration entity | Replaced by pinned snapshot JSON/hash |
| 14+ proposed new entities | Reduced to eight core new/upgraded entities |
| Standalone HumanReview | Structured review fields on Result/Run/Release |
| ProjectMember | Deferred; Project owner + existing admin role in MVP |
| KnowledgeArtifact | Folded into KnowledgeSource operational fields |
| BusinessPackAssetBinding | Candidate scoped ID/hash arrays |
| AuditEvent | Minimal Project release pointer events; full audit entity deferred |
| Around ten product surfaces | Reduced to six capability groups |
| Broad provider-neutral evaluation | Local deterministic path first; no external model integration in MVP |

The original RFC remains the long-term architectural context. This ADR governs Arena MVP scope wherever they differ.

## 16. Thin Vertical Slice

Goal: prove the complete release loop with the smallest safe vertical implementation.

```text
Project
  -> one imported V1 compatibility Release
  -> one Markdown/TXT KnowledgeSource
  -> Candidate revision 1
  -> one ArenaSuite with 10 synthetic cases
  -> Run using local deterministic reasoning
  -> deterministic Hard Gates
  -> human review
  -> Publish R1
  -> production resolver reads active R1 behind a feature flag
  -> rollback to imported V1 Release
```

Included:

- One Project and one active release pointer.
- BusinessPack Candidate revision and canonical hash.
- Knowledge import/inclusion for Markdown/TXT or one deterministic fixture path.
- Ten synthetic cases covering price, self-supply, quality, color, urgency, delivery, forbidden CNAS domain, A/B context, stale reply, and external-send boundary.
- One full ArenaRun and Results view/API contract.
- Per-case structured human decisions.
- PASS and ACCEPTABLE publication rules.
- Immutable Release snapshot.
- Feature-flagged production Release resolver.
- Rollback and V1 equivalence regression.

Excluded from Thin Slice:

- all six production-quality parsers;
- 30–50 case authoring polish;
- rich project dashboard;
- LLM/provider integration;
- broad role management;
- real enterprise/customer data.

Thin Slice acceptance:

1. Upload/inclusion cannot alter production before publish.
2. Hard-gate fixture blocks publish.
3. ACCEPTABLE requires override reason.
4. Production reads the selected immutable Release only.
5. Rollback restores V1 output.
6. Existing V1 full regression and manual four-module flow remain green.
7. Arena creates no Customer, BattleRecord, or external send.

## 17. Implementation sequence

No implementation begins under this Phase 0 ADR. After separate approval:

### Sequence 1 — Data and compatibility contract

- Finalize canonical JSON/hash rules.
- Design one reviewed Prisma migration for the eight entities/upgrades.
- Define imported V1 compatibility Release.
- Define feature flags and rollback rehearsal.

### Sequence 2 — Thin authoring path

- Project create/select.
- Candidate revision from imported V1 Release.
- Minimal Markdown/TXT KnowledgeSource import and explicit inclusion.
- Reuse existing ArsenalItem/ReplyPhrase IDs with Project/Candidate validation.

### Sequence 3 — Thin Arena path

- ArenaSuite/Case with synthetic customer DTO.
- Local deterministic runner.
- Hard Gates and ArenaResult evidence.
- Human decisions on Result/Run.

### Sequence 4 — Release path

- Publish precondition validator.
- Immutable Release canonical snapshot.
- Atomic active pointer.
- Feature-flagged production resolver.
- Rollback and cache invalidation.

### Sequence 5 — Full Arena MVP hardening

- PDF/DOCX/XLSX/PPTX parsers plus Markdown/TXT.
- 30–50 case suite management.
- Results filtering/comparison and Release history polish.
- Security, failure recovery, migration rehearsal, full regression, and manual acceptance.

## 18. Revised estimates

Assumptions:

- One experienced full-stack engineer.
- Existing Next.js/Prisma/PostgreSQL stack.
- No external LLM/provider integration.
- No vector retrieval or connectors.
- Existing four-module runtime and regression suite are reused.
- Product/domain reviewer availability is not on the critical engineering path.
- Estimates include implementation tests but exclude organizational approval delay.

### Thin Vertical Slice

| Scenario | Engineering days | Assumption |
| --- | ---: | --- |
| Optimistic | 12–15 | Migration and canonical snapshot are straightforward; minimal UI; local rules only |
| Realistic | 18–24 | Includes compatibility Release, hard-gate runner, review, feature-flagged production resolver, rollback, and regression |
| Conservative | 28–35 | Migration/cutover edge cases, snapshot/hash rework, Windows test orchestration, or V1 parity defects |

### Full Arena MVP

| Scenario | Engineering days | Assumption |
| --- | ---: | --- |
| Optimistic | 24–30 | Basic extraction libraries work; limited UI polish; 30–50 cases imported efficiently |
| Realistic | 34–45 | Six file types, robust failure handling, suite management, Results, Release history, security/regression hardening |
| Conservative | 50–65 | Difficult Office/PDF inputs, authorization/cutover issues, richer review UX, or pilot-driven corrections |

The Full MVP estimate is not artificially reduced because six document formats, immutable publishing, production cutover, and rollback remain real engineering work. The main reduction is that a demonstrable Thin Slice can be accepted before building parser breadth and management polish.

### Critical path

```text
Canonical snapshot/hash
  -> compatibility migration and imported V1 Release
  -> Candidate pinning
  -> deterministic Arena runner + Hard Gates
  -> human review eligibility
  -> immutable Publish transaction
  -> production activeRelease resolver
  -> rollback
  -> full V1 regression + human reacceptance
```

Parser breadth and non-critical dashboard polish can proceed after the Thin Slice contract is stable.

## 19. Pilot definition: 原配精材

Phase 0 uses 原配精材 only as a synthetic reference Project. No real files, customers, chats, contacts, contracts, or quotations are imported.

### Synthetic Knowledge themes

- 精配料
- 二次烘干
- PUR
- 高频
- 分色分级
- 成本
- 急单
- 品质
- 交付

### Expected Intent themes

- 价格
- 自备料
- 品质
- 色差
- 急单
- 交期
- 库存
- 损耗

### Synthetic Arsenal themes

- 成本对照
- 品质证明
- 产品说明
- 原配72变
- 案例

### Arena definition

- Thin Slice: 10 synthetic cases proving the full lifecycle.
- Full MVP: 30–50 synthetic cases including combined intents, forbidden CNAS terms, stale A/B context, missing knowledge, prohibited promises, wrong Arsenal domain, no-response/fallback, and release rollback equivalence.

Pilot success criterion:

> A new enterprise business brain can be configured, tested, human-accepted, published, consumed, and rolled back without adding domain-specific logic to MarketClaw product code.

Real 原配精材 data requires a later explicit data-governance and pilot authorization.

## 20. Resolved Sequence 1 decisions

The implementation prerequisites were resolved before Sequence 1 began:

1. Storage uses a replaceable adapter boundary; Thin Slice uses controlled local read-only originals only.
2. Thin Slice accepts `.md` and `.txt` only, with a configurable 5 MB default per-file limit.
3. Release pointer events use structured `Project.releaseEventsJson`; no ninth AuditEvent/ReleaseEvent entity is added.
4. `bp-sales-sample` is the first imported V1 compatibility source; `bp-cnas-sample` remains an isolation regression target.
5. Existing V1 remains authoritative by default. Release resolution requires an explicit server-side feature flag, `Project.arenaEnabled`, and a valid `activeReleaseId`; explicit Project failures are fail-closed.
6. MVP adds no automatic retention subsystem. Releases, runs, results, and required Candidate revisions are retained.
7. XLSX/PPTX and their parsing-fidelity decisions are deferred beyond Thin Slice, together with PDF/DOCX/OCR/ZIP/web ingestion.

## 21. Sequence 1 implementation boundary

Sequence 1 is limited to:

- the additive, backward-compatible eight-entity data contract;
- nullable BusinessPack Candidate fields so legacy V1 rows require no migration/backfill;
- deterministic canonical business-brain snapshot/hash;
- local Markdown/TXT storage policy contract;
- imported `bp-sales-sample` compatibility Release service;
- fail-closed Project/Release resolver contract;
- Project/Candidate/Release/synthetic-data isolation acceptance tests.

It does not connect the resolver to the four V1 product modules, auto-create pilot rows, implement an Arena runner, or add Arena UI. Sequence 2 requires a separate explicit authorization after Sequence 1 regression is accepted.
