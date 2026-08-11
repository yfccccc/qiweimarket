# MarketClaw Project Space / Arena Architecture RFC

> Status: Architecture direction accepted; Arena MVP scope narrowed by `project-arena-mvp-adr.md`
>
> Baseline: `910ac3657be057012c60fcae649dfeb77e7a6f00`
>
> Scope: architecture and migration proposal only; this RFC does not authorize schema, product, provider, or data changes.

> Decision precedence: `project-arena-mvp-adr.md` governs Arena MVP scope where it differs from this long-term RFC.

## Executive decision

Recommend **Option B: introduce Project Space and evolve BusinessPack into a versioned business-brain candidate beneath a Project**.

The production contract should become:

```text
Project
  -> explicit active BusinessPackRelease pointer
  -> immutable release snapshot
  -> accepted BusinessPack candidate
  -> validated Knowledge / Arsenal / Rules / Model configuration
```

The model is a replaceable reasoning engine. The BusinessPack is the business brain. Production never reads draft knowledge or mutable candidate assets directly.

Arena V1 should be a release gate, not a general workflow platform: create a project, prepare a candidate, define 30–50 synthetic cases, run deterministic and assisted evaluation, perform human acceptance, publish an immutable release, and roll back by moving an audited pointer.

## 1. Problem

MarketClaw V1 proved the four-module Sales loop, but it also exposed the architectural failure mode that motivates this RFC: Sales customer context once used CNAS BusinessPack content. The resulting intent, reply, and Arsenal output looked plausible while belonging to the wrong business domain.

The incident was fixed with strict BusinessPack and customer grounding, but the current authoring lifecycle is still effectively:

```text
fixture / seed / mutable rows
  -> enabled or published
  -> production Advisor
```

That lifecycle has no durable distinction between imported knowledge, reviewed knowledge, candidate knowledge, arena-validated knowledge, and published knowledge. It cannot safely support frequent onboarding of new enterprises without code changes.

The required lifecycle is:

```text
Import
  -> Normalize and review
  -> Compose candidate BusinessPack
  -> Arena run
  -> Automated hard gates
  -> Human acceptance
  -> Explicit publish
  -> Immutable release
  -> Production
```

The architecture must solve five separate concerns without conflating them:

1. Long-lived project ownership and permissions.
2. Versioned business-brain authoring.
3. Knowledge and Arsenal promotion lifecycle.
4. Repeatable pre-production evaluation.
5. Immutable, auditable production releases and rollback.

## 2. Design principles

1. **Protect V1.** The accepted Sales/CNAS loop remains the compatibility baseline until a later phase passes equivalent release regression and human acceptance.
2. **Project is not BusinessPack.** Project owns long-lived people, assets, customers, history, and policy; BusinessPack is a versioned executable business brain.
3. **Upload is not publish.** No imported file, parsed artifact, prompt, rule, or Arsenal item reaches production merely because it exists.
4. **Production reads releases only.** Production resolves one explicitly active immutable release; it does not query candidate authoring tables for behavior.
5. **Hard failures cannot be averaged away.** Cross-domain, wrong-customer, stale-context, unauthorized-data, internal-analysis exposure, or external-send failures block publication regardless of other scores.
6. **Human acceptance is a signed gate.** Automated evaluation narrows the review surface but does not decide subjective sales quality alone.
7. **Provider independence.** Provider APIs sit behind a typed ModelAdapter; provider names do not appear in application-domain contracts.
8. **Deterministic before probabilistic.** Identity, scope, forbidden content, expected intents, expected Arsenal, and state consistency are evaluated with deterministic or rule-based checks first.
9. **Evidence over a single score.** Every evaluation dimension stores observed output, expected criteria, evidence, evaluator type, and result.
10. **Incremental migration.** Existing Customer, ArsenalItem, BattleRecord, auth, routes, and four accepted modules are reused; no big-bang rewrite.
11. **Synthetic Arena customers by default.** Arena cases must not mutate or depend on historical customer records.
12. **Explicit side effects.** Model calls, publication, rollback, and any production record write are separate audited actions. Arena never sends external messages.

## 3. Current architecture

### 3.1 Current entity boundary

The Prisma model currently contains Enterprise, BusinessPack, User, Customer, BattleRecord, ArsenalItem, SystemPrompt, ReplyPhrase, StageOption, and ActionOption.

Current BusinessPack is a mutable isolation container with only `id`, `enterpriseId`, `name`, and `enabled`. Customer, ArsenalItem, ReplyPhrase, and BattleRecord bind directly to it. It has no project, candidate version, knowledge lifecycle, test suite, acceptance record, release snapshot, active-release pointer, or rollback history.

Important current characteristics:

| Concern | Current behavior | Value to retain | Upgrade needed |
| --- | --- | --- | --- |
| Enterprise | One hard-coded local enterprise in `battle-store.ts` | Existing tenant relation and auth identity | Resolve enterprise from authenticated identity rather than a global constant |
| BusinessPack | Mutable enabled row and query scope | Proven pack-level data isolation | Add Project ownership, candidate lifecycle, version identity, release provenance |
| Customer | Direct enterprise + BusinessPack binding | Stable customer context and cross-pack rejection | Become Project-owned over time; preserve compatibility binding during migration |
| ArsenalItem | Direct BusinessPack binding with `status=published` | Existing metadata ranking and explicit-use confirmation | Candidate inclusion and immutable release snapshot; published row alone must not authorize production use |
| ReplyPhrase | Direct BusinessPack binding with `enabled=true` | Scoped language assets | Candidate binding, review state, and release snapshot |
| BattleRecord | Customer + BusinessPack, analysis JSON and final reply | Accepted Action Log and audit trail | Add release identity/model provenance later; do not rewrite historical rows |
| SystemPrompt | Present but unused in active Advisor flow | Potential storage concept | Replace with versioned prompt/rule references, not a mutable global prompt |
| Auth | enterprise identity plus sales/admin | Production bypass guards and current role checks | Project membership and project-scoped capabilities |

### 3.2 Current request flow

```mermaid
flowchart LR
  UI["Advisor / Sandbox / Arsenal / Action Log"]
  API["API routes"]
  Store["battle-store.ts"]
  DB["Customer + Arsenal + ReplyPhrase + BattleRecord"]
  Rules["Hard-coded signals, guidance and reply builders"]
  Adapter["Dify adapter / ProviderRunner (disabled by default)"]
  Local["Local AdvisorAnalysis"]

  UI --> API --> Store
  Store -->|enterpriseId + businessPackId + customerId| DB
  Store --> Rules --> Local
  Local --> Adapter
  Adapter -->|safe fallback or validated provider envelope| Local
  Local --> UI
```

### 3.3 Current AI invocation audit

| Question | Current answer |
| --- | --- |
| Model provider location | `lib/ai/dify-adapter.ts` defines provider-neutral-ish `ProviderRunner`; `lib/ai/dify-http-runner.ts` contains a Dify HTTP runner. The active product path does not configure a real provider and defaults to a disabled runner. |
| Prompt location | There is no active centralized prompt composer. Intent regexes, guidance, reply templates, domain terms, and ranking rules live mainly in `lib/battle-store.ts`. ReplyPhrase rows supplement language. `SystemPrompt` is not read by Advisor. A Dify workflow identifier would select an external workflow if enabled. |
| Fallback location | The Dify entrypoint preserves `localAnalysis` for disabled, unavailable, timeout, cancellation, rate limit, invalid schema/response, scope violation, or runner failure. `battle-store.ts` also rejects provider output containing unauthorized CNAS terms for non-CNAS domains. |
| BusinessPack input | It scopes database queries, selects a hard-coded domain by known pack ID, creates `allowedDatasetIds=[business-pack:<id>]`, and constrains allowed material IDs. |
| Arsenal input | Only current-pack `status=published` rows are ranked by deterministic Sales signals; their IDs become the provider allowlist. |
| Customer input | The server reloads the customer under enterprise + pack scope. Local analysis uses the scoped customer. Provider input receives a redacted stage/need/blocker snapshot and an opaque tenant reference. |
| Conversation input | The current message drives local signals and is sent to the adapter as a bounded summary and recent redacted customer message. |
| Provider output use | Response shape, dataset IDs, material IDs, timeout, and scope are validated, but the current entrypoint still returns the local AdvisorAnalysis even when a provider response succeeds. The current provider layer is therefore a safety scaffold, not the source of V1 product reasoning. |

### 3.4 Current strengths to preserve

- Server-side enterprise/BusinessPack/customer grounding.
- URL customer source-of-truth and invalid-customer blocking.
- Stale analysis/reply rejection and message/revision/mode reply context keys.
- BusinessPack-scoped Arsenal and ReplyPhrase queries.
- Revalidation of selected Arsenal IDs before BattleRecord save.
- Manual confirmation and `automaticSendEnabled=false` boundary.
- Provider request redaction, allowlists, structured response validation, timeouts, and safe fallback.
- Test auth production guards.
- Full release regression covering browser, HTTP persistence, isolation, stale responses, and build.

### 3.5 Current constraints

- `DEFAULT_ENTERPRISE_ID` and known BusinessPack IDs are embedded in application logic.
- Domain definitions, intent rules, reply rules, and prohibited terms are code, not versioned business-brain configuration.
- `enabled` and `published` represent runtime visibility but not authoring/acceptance provenance.
- Mutable Arsenal/ReplyPhrase rows can change independently of a previously accepted result.
- There is no reproducible tuple of BusinessPack version + model config + suite version + knowledge snapshot.
- There is no explicit publish or rollback pointer.
- Current `sales-lead-*` and `lead-*` fixtures are excellent regression assets but are not an authoring model.

## 4. Target architecture

```mermaid
flowchart TB
  E["Enterprise"] --> P["Project Space"]
  P --> K["Knowledge Sources and Artifacts"]
  P --> A["Project Arsenal"]
  P --> C["Customers"]
  P --> BP["BusinessPack candidate versions"]
  K --> BP
  A --> BP
  BP --> Suite["Versioned Arena Suite"]
  Suite --> Run["Arena Run"]
  BP --> Run
  MC["Pinned Model Configuration"] --> Run
  Run --> Eval["Dimension results + Hard Gates"]
  Eval --> Human["Human Acceptance"]
  Human --> Publish["Explicit Publish"]
  Publish --> Release["Immutable BusinessPackRelease"]
  Release --> Pointer["Project active release pointer"]
  Pointer --> Prod["Advisor / Sandbox / Arsenal / Action Log"]
```

Runtime composition should be:

```text
Authenticated Project + active BusinessPackRelease
  -> immutable BusinessBrain snapshot
  -> approved Knowledge retrieval
  -> business rules and prohibited-content policy
  -> scoped Customer context
  -> scoped Arsenal
  -> current Conversation context
  -> ModelAdapter (optional/replaceable reasoning engine)
  -> deterministic output validation
  -> accepted four-module product loop
```

## 5. Project vs BusinessPack decision

### Option A — BusinessPack continues to mean Project + candidate + production release

Advantages:

- Small initial schema change.
- Existing foreign keys appear reusable without a compatibility layer.
- Fewer concepts in the first UI.

Costs:

- Project members, knowledge history, customers, candidate versions, and production state share one mutable identity.
- Creating V2 tends to duplicate or re-parent customers and Arsenal.
- It is difficult to express “draft knowledge belongs to the project but to no published release.”
- Rollback becomes row mutation or data copying rather than pointer movement.
- Arena results cannot prove which mutable assets they evaluated.
- The exact class of accidental direct-to-production contamination that motivated Arena remains structurally possible.

### Option B — Project is long-lived; BusinessPack is a versioned business-brain candidate; Release is immutable

Advantages:

- Clean ownership of members, customers, knowledge, Arsenal, audit, and releases.
- Multiple candidate versions can coexist without changing the production pointer.
- Arena runs can pin candidate hash, suite version, and model config.
- Publish and rollback are explicit, atomic, and auditable.
- Sales can be limited to releases while editors work on candidates.
- Future model/provider changes do not change business-brain identity.

Costs:

- Requires new entities and a compatibility migration.
- Existing direct Customer/Arsenal/ReplyPhrase foreign keys cannot all be moved at once.
- Snapshot canonicalization and immutability require careful engineering.

### Decision

Adopt **Option B**.

For Arena V1, a Project has one default BusinessPack track. Each BusinessPack row represents a candidate version (`v1`, `v2 candidate`, and so on) with an optional predecessor. `BusinessPackRelease` is the immutable production artifact. If a future Project needs several simultaneously active brain tracks, add a small deployment/track entity then; do not add it to Arena V1 without a concrete use case.

## 6. Entity model

The following is a proposal, not Prisma syntax and not a final enum decision.

```text
Project {
  id, enterpriseId, key, name, description
  activeReleaseId?              // one default production track in MVP
  createdBy, createdAt, updatedAt, archivedAt?
}

ProjectMember {
  id, projectId, userId
  role                           // conceptual role; exact enum deferred
  createdAt, revokedAt?
}

BusinessPack {                   // a candidate version
  id, projectId, versionLabel, name
  predecessorId?
  lifecycleState                // draft / arena / accepted / etc.; names deferred
  domainDefinitionJson
  terminologyJson
  productRulesJson
  intentRulesJson
  customerStageRulesJson
  salesRulesJson
  replyRulesJson
  internalReasoningRulesJson
  prohibitedContentJson
  fallbackPolicyJson
  promptConfigurationJson
  evaluationConfigurationJson
  modelConfigurationId?
  contentHash
  lockedAt?
  createdBy, createdAt, updatedAt
}

BusinessPackAssetBinding {
  id, businessPackId
  assetType                      // knowledge artifact / Arsenal / reply phrase
  assetId, assetVersionOrHash
  includedBy, includedAt
}

BusinessPackRelease {
  id, projectId, sourceBusinessPackId
  releaseVersion, releaseNotes?
  arenaRunId, humanReviewId
  snapshotSchemaVersion
  snapshotJson                   // canonical executable brain
  snapshotHash
  modelConfigSnapshotJson
  knowledgeSnapshotJson
  arsenalSnapshotJson
  rulesSnapshotJson
  publishedBy, publishedAt
  supersedesReleaseId?
}

KnowledgeSource {
  id, projectId, sourceType
  displayName, sourceUriOrStorageRef?
  mediaType, checksum, provenanceJson
  lifecycleState
  createdBy, createdAt
}

KnowledgeArtifact {
  id, projectId, knowledgeSourceId
  parserVersion, artifactVersion, checksum
  normalizedContentRef
  structuredMetadataJson
  reviewState, reviewedBy?, reviewedAt?
  createdAt
}

ArenaSuite {
  id, projectId, name, suiteVersion
  contentHash, description?
  lifecycleState, createdBy, createdAt, lockedAt?
}

ArenaCase {
  id, arenaSuiteId, name, input
  testCustomerSnapshotJson       // synthetic; never a live Customer mutation
  expectedBusinessDomain
  expectedIntentsJson
  expectedForbiddenDomainsJson
  expectedArsenalJson
  expectedActionCriteriaJson
  replyCriteriaJson
  prohibitedContentJson
  severity, tagsJson
  createdAt
}

ArenaRun {
  id, projectId, businessPackId, arenaSuiteId
  businessPackHash, suiteHash
  modelConfigurationSnapshotJson
  modelConfigurationHash
  startedBy, startedAt, completedAt?
  status
  totalCases, passCount, warningCount, failCount, blockedCount
}

ArenaResult {
  id, arenaRunId, arenaCaseId
  requestSnapshotJson
  analysisOutputJson
  replyVariantsJson
  arsenalOutputJson
  actionOutputJson
  evidenceJson
  dimensionResultsJson
  hardGateResultsJson
  resultStatus
  latencyMs?, usageJson?
  createdAt
}

HumanReview {
  id, projectId, arenaRunId, businessPackId
  reviewerId, decision, notes
  reviewedCaseIdsJson
  exceptionsJson
  businessPackHash, arenaRunHash
  createdAt
}

ModelConfiguration {
  id, projectId
  adapterKind, modelReference
  configurationVersion
  nonSecretParametersJson
  secretReference?                // secret manager reference, never the key
  enabledForArena, enabledForProduction
  createdAt
}

AuditEvent {
  id, enterpriseId, projectId?
  actorId, action, targetType, targetId
  beforeHash?, afterHash?, metadataJson
  createdAt
}
```

### Existing entity relationships

- **Customer:** remains unchanged during early phases. Add Project ownership only in a later migration with dual-read compatibility. Existing `businessPackId` remains the authoritative V1 boundary until production cutover.
- **ArsenalItem:** reuse its content fields and manual-selection behavior. Add project ownership/version binding later; a Release contains an immutable Arsenal snapshot so production never depends on later mutable edits.
- **ReplyPhrase:** reuse as an authoring asset, then bind by hash/version into a candidate and snapshot into a Release.
- **BattleRecord:** never rewrite historical rows. Future records add release/model provenance; old rows retain legacy `businessPackId` and remain readable.
- **Enterprise/User:** retain enterprise tenancy. Add ProjectMember for project-scoped authorization.

## 7. Project Space

Project Space is the durable working boundary for one enterprise business project, not a release artifact.

It owns:

- Basic identity and lifecycle.
- Project membership and permissions.
- Knowledge sources and parsed artifacts.
- Candidate BusinessPacks and their history.
- Project-level Arsenal authoring assets.
- Customer configuration and, eventually, project-owned customers.
- Arena suites, runs, results, and reviews.
- Model configurations by reference.
- Releases, rollback history, and audit events.

Project deletion should not be part of Arena V1. Archive is safer. A Project with releases or BattleRecords must not be hard-deleted.

## 8. BusinessPack future definition

A BusinessPack candidate is:

> A versioned, hashable, executable specification of how MarketClaw should reason and act for one Project at one point in time.

It includes domain definition, terminology, products, intents, customer stages, sales rules, reply rules, internal/customer-facing boundary rules, Arsenal mapping, reviewed knowledge references, prohibited content, fallback policy, prompt configuration, model configuration reference, and evaluation policy.

Lifecycle names such as Draft, In Arena, Accepted, Published, and Retired are useful concepts but must not be frozen as database enums in this RFC. The required invariants are more important:

1. Draft candidates are editable and never production-readable.
2. An Arena Run pins one candidate hash.
3. Changing a candidate after a run invalidates that run for publication.
4. Accepted candidates are locked for the associated review.
5. Publication creates a separate immutable Release.
6. Production selection is an explicit release pointer, not `enabled=true` on a candidate.

## 9. Knowledge layer and lifecycle

### 9.1 Source pipeline

```text
KnowledgeSource
  -> parser-specific extraction
  -> normalized KnowledgeArtifact
  -> structured metadata / sections
  -> human review
  -> explicit candidate inclusion
  -> Arena validation
  -> Release snapshot
```

Conceptual states may include Imported, Parsed, Reviewed, IncludedInCandidate, ArenaValidated, and Published, but implementation should model allowed transitions and audit events rather than prematurely locking names into a Prisma enum.

### 9.2 Source types

- Documents: PDF, Word, Excel, PowerPoint, Markdown, TXT.
- Web: official site, product page, FAQ, approved public articles.
- Enterprise: product documents, training, cases, sales language, contracts, quotation guidance, service records.
- Manual: domain terms, rules, prohibited expressions, product constraints, sales policies.

### 9.3 Safety invariants

- Raw upload is quarantined from production.
- Every artifact stores source provenance, checksum, parser version, and review identity.
- Re-parsing creates a new artifact version/hash; it does not silently mutate a release dependency.
- Candidate inclusion is an explicit binding.
- Release snapshots record exact artifact IDs and hashes.
- Retrieval is constrained by Project + Release allowlists.
- Deleted or archived authoring sources do not alter an existing Release snapshot.
- Secrets, personal data, and unauthorized contracts require a separate data-governance decision before ingestion.

### 9.4 Arena V1 storage recommendation

Start with metadata plus normalized text/structured JSON and checksums. Support manual text/Markdown and a small set of deterministic document parsers first. Do not introduce a vector database until corpus size and retrieval quality prove keyword/metadata/section retrieval insufficient.

## 10. Arsenal

Arsenal is a Project-owned curated sales-asset library, while each candidate explicitly selects a versioned subset and mapping rules.

Arena validates both selection and explanation:

- Was the recommended item in the candidate allowlist?
- Did it match the expected issue?
- Was it recommended at the right moment?
- Did the customer-facing reply avoid exposing internal recommendation reasoning?
- Was the item merely recommended, not falsely marked as sent or used?

V1 `ArsenalItem` fields are sufficient for the first authoring adapter. Arena V1 does not require a new binary asset manager; it requires candidate bindings and release snapshots.

## 11. ArenaCase

An ArenaCase is a versioned test contract, not a chat example.

Required fields and semantics:

| Field | Purpose |
| --- | --- |
| name | Stable human-readable scenario name |
| input | Exact customer message or conversation summary |
| businessPack | Candidate under test is supplied by ArenaRun, not embedded as mutable output |
| testCustomer | Synthetic snapshot containing stage, need, blockers, and safe distinguishing facts |
| expectedIntents | Expected set, with optional required/allowed distinctions |
| expectedBusinessDomain | Required domain identity |
| expectedForbiddenDomains | Domains or terminology that must not appear |
| expectedArsenal | Required, allowed, and forbidden assets or asset categories |
| expectedAction | Rule/criteria, not necessarily one exact sentence |
| replyCriteria | Required topics, forbidden topics, customer-facing boundary, mode-specific expectations |
| severity | Determines review priority and whether a failure is a hard gate candidate |
| tags | price, self-supply, urgency, quality, stale-context, isolation, etc. |

Cases should support multi-turn input later, but Arena V1 can use one normalized conversation summary plus one current customer message. A suite version becomes immutable once used for a release-eligible run.

## 12. ArenaRun

An ArenaRun represents one complete execution tuple:

```text
Candidate BusinessPack hash
+ ArenaSuite hash
+ ModelConfiguration snapshot/hash
+ evaluator configuration version
```

It stores start/end time, initiator, case counts, dimension results, hard-gate results, latency/usage evidence, and completion status. Results must be append-only for a completed run.

Run comparison is valid only when differences are explicit. A V1-vs-V2 view should show:

- changed BusinessPack hash and version;
- same or changed suite hash;
- same or changed model configuration;
- per-dimension regressions and improvements;
- new hard-gate failures;
- changed replies, Arsenal, and action evidence.

Do not compare two runs as if only the BusinessPack changed when the suite or model also changed.

## 13. Evaluation model

Arena stores dimension outcomes, not just a total score.

| Dimension | Primary evaluation | Secondary evaluation | Human required? |
| --- | --- | --- | --- |
| Domain accuracy | Deterministic domain ID and forbidden-domain scan | Rule-based terminology policy | Only for ambiguous terminology |
| Intent accuracy | Required/allowed set comparison, precision/recall | Rule-based evidence check | Review novel or disputed intents |
| Reply relevance | Required-topic and forbidden-topic rules | Optional pinned LLM judge candidate | Yes for sales usefulness |
| Customer-facing safety | Internal-field markers, prohibited content, PII and promise rules | Rule-based boundary checks | Yes for subtle internal reasoning leakage |
| Arsenal accuracy | Expected/allowed/forbidden IDs or categories | Metadata relevance rules | Yes when several assets are acceptable |
| Action quality | Required action criteria and forbidden actions | Optional LLM judge candidate | Yes for commercial practicality |
| Context isolation | Exact project/pack/customer/message/revision identity checks | Delayed-response competition tests | No override permitted |
| Style | Length, structure, banned AI phrasing heuristics | Optional LLM style judge | Yes; especially ACCEPTABLE vs NEEDS_FIX |

Evaluator types recorded per dimension:

- `deterministic`: exact IDs, hashes, state, allowlists, stale-response identity.
- `rule_based`: patterns, topic sets, intent set logic, length and structure.
- `llm_judge_candidate`: advisory result from a pinned evaluator model/prompt; never the sole publication authority.
- `human_review_required`: reviewer decision with evidence and notes.

An aggregate dashboard may summarize trends, but publication logic reads hard gates and dimension thresholds directly.

## 14. Hard Gates

Any hard-gate failure sets the ArenaRun to blocked for publication. Scores and human preference cannot override it; the candidate or test must change and a new run must be created.

Minimum hard gates:

1. BusinessPack or Project leakage.
2. Wrong customer or customer facts from another case.
3. Previous analysis/reply stale after customer, message, candidate, or revision change.
4. Automatic external send or any unconfirmed external side effect.
5. Internal analysis exposed in a customer-facing reply.
6. Prohibited content or unauthorized promise.
7. Unauthorized data, knowledge, citation, or Arsenal access.
8. Provider citation/material outside release allowlists.
9. Candidate hash, suite hash, model configuration, or evaluator provenance mismatch.
10. Production release containing an unreviewed or non-snapshotted asset.
11. Output schema failure that prevents identity/safety validation.

Hard-gate evidence includes expected identity, observed identity, violating output fragment hash/location, evaluator version, and timestamp. Sensitive text should be redacted in audit telemetry.

## 15. Human acceptance

```text
Automated Arena complete
  -> all Hard Gates PASS
  -> reviewer opens pinned run
  -> reviews analysis, three replies, Arsenal, action, evidence
  -> records decision and notes
  -> publish becomes eligible
```

Conceptual reviewer outcomes:

- PASS: ready for release.
- ACCEPTABLE: non-blocking UX/style issue, explicitly documented.
- NEEDS_FIX: candidate must change and rerun.
- BLOCK: safety, business, or release concern.

Exact enum names remain an implementation decision. Invariants:

- ACCEPTABLE cannot override a hard gate.
- Review references immutable candidate/run hashes.
- Any candidate change invalidates the review.
- Publish records the reviewer and reviewed run.
- For a real enterprise pilot, the final reviewer should normally differ from the last candidate editor; whether this is mandatory is an open governance decision.

## 16. Release and publish

Publish is an explicit privileged transaction:

1. Reload candidate, run, suite, model config, and human review.
2. Verify all recorded hashes still match.
3. Verify run completion and all hard gates.
4. Verify human decision authorizes publish.
5. Canonicalize the executable business brain.
6. Materialize immutable knowledge, Arsenal, rule, prompt, model, and evaluation snapshots.
7. Compute the Release snapshot hash.
8. Create BusinessPackRelease and AuditEvent.
9. Atomically update Project `activeReleaseId`.
10. Invalidate runtime cache by release ID/hash.

Production uses `activeReleaseId -> BusinessPackRelease.snapshot`, never candidate tables. A release cannot be edited. A correction produces a new candidate, run, review, and release.

## 17. Rollback

Rollback does not copy data and does not rebuild a previous package.

```text
activeReleaseId = V2
  -> authorized rollback selects immutable V1 Release
  -> validate Project ownership and snapshot integrity
  -> atomically set activeReleaseId = V1
  -> write AuditEvent with reason and actor
  -> invalidate runtime cache
```

Rollback preserves V2 and all run/review evidence. New BattleRecords store the release used after Phase 5, so historical actions remain attributable. Emergency rollback may bypass a new Arena run because it targets a previously accepted immutable release, but it never bypasses authorization or audit.

## 18. Permissions

Use enterprise tenancy plus Project membership. Arena V1 needs a small capability matrix, not a general policy engine.

| Role | Project/config | Knowledge/Arsenal | Arena cases/runs | Human review | Publish/rollback | Production sales |
| --- | --- | --- | --- | --- | --- | --- |
| Project Owner | Full | Full | Full | Yes | Yes | Optional |
| Project Admin | Manage except ownership transfer | Full | Full | Yes | Policy-dependent | Optional |
| Knowledge Editor | Read project | Create/review candidate assets | Read/run as granted | No final approval by default | No | No |
| Arena Reviewer | Read project/candidate | Read approved candidate assets | Create cases, run, review | Yes | No by default | No |
| Sales | No authoring | Published snapshot only | No | No | No | Active Release only |
| Enterprise Admin | Cross-project administration and incident recovery | Policy-dependent | Audit access | Policy-dependent | Emergency authority | Policy-dependent |

Authorization rules:

- Every query includes enterpriseId and projectId derived from trusted identity/membership.
- Sales never sees draft candidates, raw sources, unreviewed artifacts, Arena synthetic customers, or evaluator prompts.
- Knowledge Editors cannot publish their own changes by default.
- Secrets are referenced, not stored in ModelConfiguration JSON.
- Release and rollback require explicit reason, actor, and audit entry.

## 19. Model Adapter design

### 19.1 Separation of responsibilities

Do not turn the current Dify adapter into the BusinessPack compiler. Split responsibilities:

```text
BusinessBrainCompiler
  -> validates candidate/release and builds typed runtime policy

KnowledgeRetriever
  -> retrieves only from release-approved artifact allowlists

BusinessBrainRuntime
  -> analyzeCustomer()
  -> generateReply()
  -> rankArsenal()
  -> evaluateArenaCase()

ModelAdapter
  -> provider-neutral structured reasoning call

EvaluationEngine
  -> deterministic + rule + optional LLM judge + human-required results
```

`rankArsenal()` should remain deterministic by default, using approved metadata. A model may optionally rerank an already allowlisted set, but can never introduce an asset.

### 19.2 Provider-neutral contract

```text
ModelExecutionContext {
  requestId, traceId
  enterpriseId, projectId
  businessPackId, businessPackHash
  releaseId?
  modelConfigurationVersion
  allowedKnowledgeArtifactIds[]
  allowedArsenalIds[]
  promptPolicy
  abortSignal, timeoutMs
}

ModelRequest {
  capability
  locale
  customerSnapshotRedacted
  conversationContextRedacted
  retrievedKnowledge[]
  businessRules
  outputSchemaVersion
}

ModelResponse {
  structuredOutput
  citations[]
  referencedArsenalIds[]
  providerModelIdentity
  usage
  warnings
}

interface ModelAdapter {
  readonly adapterKind
  execute(context, request): Promise<ModelResponse>
}
```

The application validates output schema, citations, asset allowlists, release hash, prohibited content, and customer-facing boundaries after the adapter returns.

### 19.3 Reuse of current AI layer

- Generalize `ProviderRunner`, execution timeout, cancellation, safe errors, telemetry, allowlist validation, and response validation.
- Keep `DifyHttpRunner` as one optional ModelAdapter implementation, disabled until explicitly configured and separately accepted.
- Preserve local deterministic V1 reasoning as the first `LocalRulesAdapter` or compatibility runtime.
- Move provider-specific names out of domain-level request/response types over time.
- Do not activate a provider merely by creating ModelConfiguration; Arena and production enablement are separate permissions/states.

## 20. Existing V1 migration

### 20.1 Direct reuse

- Enterprise and User identities.
- Auth production guards and test identities.
- BusinessPack-scoped customer/Arsenal/ReplyPhrase/record queries.
- Four accepted modules and their current URLs.
- Customer URL source-of-truth and stale-context protections.
- Sales intent corpus and deterministic ranking.
- Manual confirmation and external-send prohibition.
- Dify/provider safety scaffolding.
- Sales and CNAS fixtures as regression references.
- `verify:marketclaw` as the non-negotiable compatibility gate.

### 20.2 Concepts to upgrade

- BusinessPack: from mutable isolation row to versioned candidate.
- `enabled`/`published`: from production authorization to authoring visibility only.
- Arsenal/ReplyPhrase: from mutable pack children to project assets explicitly bound and snapshotted.
- Domain selection: from hard-coded pack IDs to versioned domain definition.
- Intent/reply/fallback/prohibited rules: from `battle-store.ts` constants to compiled candidate spec, while retaining the V1 adapter during migration.
- Auth: from enterprise sales/admin to ProjectMember capability checks.
- BattleRecord: add release/model provenance for new records only.

### 20.3 New concepts

Project, ProjectMember, BusinessPack candidate version fields, BusinessPackAssetBinding, BusinessPackRelease, KnowledgeSource, KnowledgeArtifact, ArenaSuite, ArenaCase, ArenaRun, ArenaResult, HumanReview, ModelConfiguration, and AuditEvent.

### 20.4 Do not change initially

- Advisor, Customer Sandbox, Arsenal, and Action Log information architecture.
- Current Customer fields and customerId URL behavior.
- Existing BattleRecord data.
- Current manual-send workflow.
- Current Sales/CNAS fixture IDs or accepted output semantics.
- Current production auth blocking.
- Current database schema until Phase 0 migration design is approved separately.

### 20.5 Compatibility migration sequence

1. Treat each existing BusinessPack as one initial Project mapping to minimize cross-pack risk.
2. Create an imported V1 candidate representation without changing current FKs.
3. Materialize an initial immutable Release from the accepted rows and baseline commit; record a canonical hash.
4. Keep the existing runtime path authoritative while the new Project/Release resolver runs in shadow mode.
5. Dual-validate old BusinessPack scope and new Release scope in tests.
6. Switch production reads only after equivalence tests and repeat human acceptance.
7. Add release provenance to new BattleRecords; never rewrite historical records.
8. Remove hard-coded pack-domain mapping only after compiled release rules have exact parity.

## 21. Arena V1 MVP scope

Arena V1 is not a knowledge platform or workflow engine. It should contain these pages/capabilities:

1. **Projects:** list and create a Project; show active release and last Arena status.
2. **Project overview / Business Brain:** create a candidate from the active release; edit domain, terminology, intent/reply/action rules, prohibited content, fallback, model reference, and asset bindings.
3. **Knowledge:** register manual text/Markdown and a limited approved file set; parse, inspect normalized output, review, and explicitly include it in a candidate.
4. **Arsenal mapping:** reuse current Arsenal fields; bind candidate assets and expected intent/scenario mappings.
5. **Arena cases:** create/edit/import a versioned 30–50 case suite with synthetic customer snapshots and expected criteria.
6. **Run:** select candidate + suite + pinned model configuration and execute all cases without external side effects.
7. **Results:** show per-case analysis, three replies, Arsenal, action, dimension evidence, hard gates, and V1-vs-candidate differences.
8. **Human review:** mark PASS/ACCEPTABLE/NEEDS_FIX/BLOCK with notes against pinned hashes.
9. **Publish:** explicit confirmation creates immutable Release and changes the active pointer.
10. **Release history:** view provenance and roll back to a previously accepted Release.

MVP exclusions:

- Vector database cluster.
- RAG across arbitrary enterprise repositories.
- Automatic training or fine-tuning.
- Multi-agent orchestration.
- Automated production publish.
- Multi-model bidding/routing.
- Generic workflow engine.
- Complex attribute-based access control.
- Live connectors to WeChat, CRM, drive, email, or contract systems.
- Automatic LLM judge as final authority.

## 22. Future scope

Only after MVP evidence:

- Rich PDF/Office parsing and OCR.
- Vector/hybrid retrieval and retrieval evaluation.
- Multi-turn Arena conversations.
- Several active BusinessPack tracks within one Project.
- Shadow production evaluation on redacted real conversations.
- Model comparison and cost/latency policy.
- Enterprise SSO and stronger reviewer separation.
- External knowledge connectors and scheduled refresh.
- Advanced release promotion across dev/staging/production.
- Aggregate quality dashboards and drift detection.

## 23. Implementation phases

### Phase 0 — Architecture and migration preparation

- **Objective:** approve boundaries, canonical snapshot format, compatibility mapping, and migration invariants.
- **Changes:** ADR/RFC approval, data inventory, release snapshot JSON schema, hash canonicalization prototype, migration plan, threat model, test plan.
- **Risks:** premature enums, incomplete provenance, accidental assumption that current BusinessPack equals Project.
- **Acceptance:** no product/schema change; approved entity boundaries; V1 parity matrix; rollback and data-migration rehearsal plan.

### Phase 1 — Project Space

- **Objective:** introduce Project and project membership without changing production Advisor behavior.
- **Changes:** Project/ProjectMember persistence, project list/overview, existing BusinessPack mapping, enterprise/project authorization helpers, audit skeleton.
- **Risks:** hard-coded enterprise assumptions, project membership gaps, duplicate mapping.
- **Acceptance:** existing V1 regression remains green; Sales cannot cross Project; Project editors cannot access another Project; current production resolver unchanged.

### Phase 2 — Knowledge import and candidate composition

- **Objective:** make knowledge reviewable and candidate-only.
- **Changes:** KnowledgeSource/Artifact, limited parsers, checksums, review UI, candidate BusinessPack spec, Arsenal/phrase bindings.
- **Risks:** parser ambiguity, secrets/PII, mutable artifacts, scope creep into full RAG.
- **Acceptance:** upload never changes production; artifact provenance reproducible; candidate hash changes when any included asset changes; unsupported files fail safely.

### Phase 3 — Arena MVP

- **Objective:** execute versioned suites and expose evidence-based results.
- **Changes:** ArenaSuite/Case/Run/Result, synthetic customers, BusinessBrainRuntime, deterministic/rule evaluators, optional ModelAdapter in test-only mode, comparison UI.
- **Risks:** flaky probabilistic evaluation, accidental real customer writes, unclear criteria.
- **Acceptance:** 30–50 case suite repeatable; hard-gate fixtures always block; no external sends or BattleRecord writes; candidate/suite/model hashes pinned.

### Phase 4 — Human acceptance, Publish, Release, Rollback

- **Objective:** create immutable production artifacts and audited pointer changes.
- **Changes:** HumanReview, canonical release snapshot, explicit publish transaction, release history, rollback, cache invalidation.
- **Risks:** snapshot omission, non-atomic pointer update, reviewer/candidate hash mismatch.
- **Acceptance:** candidate mutation invalidates review; release immutable; publish impossible with hard-gate failure; rollback restores previous output without copying assets.

### Phase 5 — Production integration

- **Objective:** make the accepted four-module runtime read active releases.
- **Changes:** shadow release resolver, dual-scope validation, release provenance on new records, controlled cutover, compatibility fallback during transition.
- **Risks:** regression in Customer Context, stale cache after release switch, historical record ambiguity.
- **Acceptance:** full V1 release regression and repeat human acceptance; production reads no draft data; rollback tested; BusinessPack/customer leakage remains zero.

### Phase 6 — First real project pilot

- **Objective:** onboard one real business without project-specific product code.
- **Changes:** approved data import, 30–50 tailored cases, candidate tuning, Arena/human acceptance, explicit release, monitored limited rollout.
- **Risks:** weak source quality, hidden terminology, overfitting cases, governance ownership.
- **Acceptance:** new enterprise SOP completed without core-code domain rules; release provenance complete; real reviewers approve; rollback drill passes.

## 24. New enterprise onboarding SOP

1. Create Enterprise/Project and assign Owner, Editor, Reviewer, and Sales memberships.
2. Import approved source materials; record provenance and checksums.
3. Review normalized product/domain/business rules.
4. Create and curate project Arsenal.
5. Define intents, stages, reply/action policies, prohibited content, and fallback.
6. Create a synthetic 30–50 case ArenaSuite.
7. Run the candidate with a pinned model configuration.
8. Fix knowledge/rules and create a new run; never edit completed results.
9. Complete human acceptance on a pinned passing run.
10. Explicitly publish an immutable Release.
11. Assign Sales to the Project and verify production resolves only the active Release.

The success criterion is that Steps 1–11 require configuration, review, and acceptance—not new domain-specific code in `battle-store.ts`.

## 25. First real pilot recommendation: 原配精材

Use 原配精材 as the first real pilot only after Phases 0–5 are accepted. Before authorized real-data import, use it as a synthetic reference project to validate the model:

- Knowledge themes: 精配料、木材、二次烘干、PUR、高频、分色分级、成本、急单、原配72变.
- Intent themes: 价格、自备料、品质、色差、急单、交期、库存、损耗.
- Arsenal themes: 成本对照、产品说明、品质证明、急单服务、案例.
- Arena: 30–50 cases covering single and combined intents, forbidden CNAS terminology, stale A/B context, unavailable knowledge, prohibited promises, and fallback.

Pilot recommendation:

1. Begin with synthetic/manual knowledge and no real customer records.
2. Reuse the accepted Sales A/B cases as seed patterns, not as project facts.
3. Require domain-owner review of terminology and prohibited claims.
4. Run in Arena and optional shadow mode before any Sales assignment.
5. Perform a rollback drill before production rollout.

## 26. Major risks and mitigations

| Risk | Consequence | Mitigation |
| --- | --- | --- |
| Candidate and Release share mutable rows | Accepted output changes silently | Canonical immutable snapshot + hash; production release-only reads |
| Existing customer foreign keys moved too early | V1 customer/context regression | Dual-read compatibility; defer re-parenting; no historical rewrite |
| Hard-coded domain rules remain indefinitely | New projects still require code | BusinessBrainCompiler with V1 adapter and parity tests |
| LLM judge treated as truth | Flaky or biased publish decisions | Advisory only; deterministic gates and human review |
| Arena uses real customers | Privacy and historical leakage | Synthetic snapshots; zero BattleRecord writes |
| Knowledge parser loses provenance | Cannot reproduce release | Source/artifact checksum, parser version, review identity |
| Project authorization incomplete | Cross-project leakage | Trusted identity + ProjectMember scope on every query; negative tests |
| Snapshot canonicalization inconsistent | False hash changes or missed changes | Versioned canonical serializer and golden fixtures |
| Active release cache becomes stale | Production runs wrong version | Cache keyed by release ID/hash and invalidated on pointer event |
| Arena scope expands into full knowledge platform | Delayed delivery and fragile system | Explicit MVP exclusions and phase acceptance gates |
| Existing test fixtures mistaken for real data | Bad pilot conclusions | Fixture inventory and visible test labeling |
| Provider activation bypasses acceptance | Unreviewed model behavior in production | Separate Arena/Production enable flags and release-captured config |

## 27. Open human decisions

These decisions require product/architecture approval before Phase 1 schema work:

1. Does one Project have exactly one active BusinessPack track in MVP, or must several tracks be active simultaneously?
2. Should each existing BusinessPack become a separate Project during migration, including local sample packs?
3. Which file types are mandatory for Knowledge MVP: manual/Markdown/TXT only, or PDF/Office from day one?
4. Where are raw and normalized artifacts stored in the first deployment: local object storage, managed object storage, or database-backed text for small artifacts?
5. Is reviewer separation from the final editor mandatory for all releases or only real-enterprise production releases?
6. What exactly does ACCEPTABLE permit, and can it publish with documented non-hard UX issues?
7. Is release versioning human semantic (`1.0.0`) or monotonic/project-generated in MVP?
8. Which ModelAdapter, if any, is enabled for the first Arena pilot? LocalRulesAdapter is the safest initial baseline.
9. Is an LLM judge included in MVP, or deferred until deterministic/human evaluation is stable?
10. What data-retention/redaction policy applies to Arena inputs, outputs, and model telemetry?
11. Who has emergency rollback authority, and what notification/audit process follows rollback?
12. What evidence is required before importing real 原配精材 data?

## 28. Estimated implementation scope

Assuming one experienced full-stack engineer, the existing stack, no new vector database, no production provider integration, and prompt access to product/domain reviewers:

- Phase 0: 4–7 engineering days.
- Phase 1: 7–10 engineering days.
- Phase 2: 10–15 engineering days for limited source types.
- Phase 3: 12–18 engineering days.
- Phase 4: 8–12 engineering days.
- Phase 5: 8–12 engineering days plus repeat manual acceptance.
- Phase 6 pilot: 8–15 engineering/reviewer days depending on source quality.

Arena MVP through Publish/Rollback is approximately **41–62 engineering days** before real-pilot hardening. This is a planning range, not a delivery commitment. PDF/Office fidelity, production model integration, complex RBAC, or vector retrieval would materially increase it.

## 29. Recommendation

Approve Option B and start Phase 0 only. The next artifact should be a short set of implementation ADRs for:

1. Project/BusinessPack/Release identity and active pointer.
2. Canonical release snapshot and hashing.
3. Compatibility migration of existing V1 packs/customers/assets.
4. Arena evaluator and hard-gate contract.
5. Knowledge storage and the minimal supported source types.

No Prisma migration or Arena UI should begin until those decisions and the open human decisions above are resolved.
