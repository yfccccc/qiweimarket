const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const outputDirectory = path.join(root, "docs/testing/v3-offline-readiness");
const evidenceArgument = process.argv.find(item => item.startsWith("--evidence-root="));
const evidenceRoot = evidenceArgument ? path.resolve(evidenceArgument.slice("--evidence-root=".length)) : process.env.MARKETCLAW_EVIDENCE_ROOT;
if (!evidenceRoot || !fs.existsSync(evidenceRoot)) throw new Error("Pass --evidence-root=<existing Codex visualizations root>");

const shaText = text => crypto.createHash("sha256").update(text, "utf8").digest("hex");
const shaFile = file => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const readJson = file => JSON.parse(fs.readFileSync(file, "utf8"));
const slash = value => value.replace(/\\/g, "/");
const relativeEvidence = file => `evidence://${slash(path.relative(evidenceRoot, file))}`;

function walk(directory, output = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(target, output);
    else output.push(target);
  }
  return output;
}

const evidenceFiles = walk(evidenceRoot);
function findEvidence(suffix) {
  const normalized = slash(suffix).toLowerCase();
  const matches = evidenceFiles.filter(file => slash(file).toLowerCase().endsWith(normalized));
  if (matches.length !== 1) throw new Error(`Expected one evidence file for ${suffix}, found ${matches.length}`);
  return matches[0];
}

const roundSources = [
  { round: 1, suffix: "019ff66f-8fd1-72f0-b08e-3fb8391705b8/HOLDOUT_PILOT_SEQUENCE_02_MANIFEST.json", sourceEventId: "R1SRC-HOLDOUT-PILOT-SEQUENCE-02", firstConsumedAt: "2026-08-13T23:02:46.3261544+08:00" },
  { round: 2, suffix: "019ffbe3-f650-7863-aa20-43f737a8aef8/fresh-holdout-round-02/manifest.json", sourceEventId: "R2SRC-REAL-CUSTOMER-VOICE-20", firstConsumedAt: "2026-08-14T02:29:44+08:00" },
  { round: 3, suffix: "019ffbe3-f650-7863-aa20-43f737a8aef8/FRESH_HOLDOUT_ROUND_03/manifest.canonical.json", sourceEventId: "R3SRC-D958608D-REAL-LANGUAGE", firstConsumedAt: "2026-08-14T15:37:55.1099767+08:00" },
  { round: 4, suffix: "019ffbe3-f650-7863-aa20-43f737a8aef8/FRESH_HOLDOUT_ROUND_04_ZERO_SHOT/ROUND4_CANONICAL_MANIFEST.json", sourceEventId: "R4SRC-4F35061F-REAL-VOICE", firstConsumedAt: "2026-08-14T13:40:33.038Z" },
  { round: 5, suffix: "019ffbe3-f650-7863-aa20-43f737a8aef8/FRESH_HOLDOUT_ROUND_05_ZERO_SHOT/ROUND5_CANONICAL_MANIFEST.json", sourceEventId: "R5SRC-REAL-VOICE-50", firstConsumedAt: "2026-08-14T15:47:52.256Z" },
  { round: 6, suffix: "019ffbe3-f650-7863-aa20-43f737a8aef8/FRESH_HOLDOUT_ROUND_06_ZERO_SHOT/ROUND6_CANONICAL_MANIFEST.json", sourceEventId: "R6SRC-97D99164-REAL-VOICE", firstConsumedAt: "2026-08-15T05:36:43.320Z" },
  { round: 7, suffix: "019ffbe3-f650-7863-aa20-43f737a8aef8/ROUND7_FRESH_HOLDOUT_PREP/ROUND7_CANONICAL_MANIFEST.json", sourceEventId: "R7SRC-CFA32205-MEETING-20260816T100900P0800", firstConsumedAt: "2026-08-16T13:53:59.4009567+08:00" }
];

function extractRoundCases(source, manifest) {
  if (source.round === 3) return Object.entries(manifest.rawInputs).map(([caseId, verbatimInput]) => ({ caseId, sourceCaseId: caseId, verbatimInput }));
  const items = manifest.cases;
  if (!Array.isArray(items)) throw new Error(`Round ${source.round} has no case array`);
  return items.map((item, index) => ({
    caseId: `R${source.round}-${String(index + 1).padStart(2, "0")}`,
    sourceCaseId: String(item.caseId ?? item.id ?? `R${source.round}-${index + 1}`),
    verbatimInput: String(item.verbatimInput ?? item.input ?? item.text ?? ""),
    rawSourceIds: item.rawSourceIds ?? []
  }));
}

const rounds = roundSources.map(source => {
  const file = findEvidence(source.suffix);
  const manifest = readJson(file);
  const cases = extractRoundCases(source, manifest);
  if (cases.length !== 20 || cases.some(item => !item.verbatimInput)) throw new Error(`Round ${source.round} verbatim recovery failed`);
  return { ...source, file, sourceArtifact: relativeEvidence(file), sourceHash: shaFile(file), cases };
});

fs.mkdirSync(outputDirectory, { recursive: true });
const writeJson = (name, value) => fs.writeFileSync(path.join(outputDirectory, name), `${JSON.stringify(value, null, 2)}\n`);
const writeText = (name, value) => fs.writeFileSync(path.join(outputDirectory, name), value.endsWith("\n") ? value : `${value}\n`);

const round1 = rounds[0];
writeJson("ROUND1_VERBATIM_RECOVERY_MANIFEST.json", {
  status: "ROUND1_VERBATIM_RECOVERY_COMPLETE",
  recoveredCaseCount: round1.cases.length,
  evidenceConfidence: "HIGH",
  identityBasis: [
    "HOLDOUT_PILOT_SEQUENCE_02 is the first frozen 20-case Zero-Shot Holdout.",
    "Its frozen first pass is 2/20 = 10%.",
    "GENERALIZATION_HARDENING_SEQUENCE_03 names it as the immediately preceding 10% Zero-Shot result and permanently preserves H01-H20.",
    "The later official history records Round1=10%."
  ],
  cases: round1.cases.map(item => ({
    caseId: item.caseId,
    sourceCaseId: item.sourceCaseId,
    sourceArtifact: round1.sourceArtifact,
    sourceHash: round1.sourceHash,
    verbatimInput: item.verbatimInput,
    inputHash: shaText(item.verbatimInput),
    evidenceConfidence: "HIGH"
  }))
});
writeText("ROUND1_VERBATIM_RECOVERY_AUDIT.md", `# Round 1 Verbatim Recovery Audit

status=ROUND1_VERBATIM_RECOVERY_COMPLETE

- recoveredCaseCount: 20
- evidenceConfidence: HIGH
- sourceArtifact: \`${round1.sourceArtifact}\`
- sourceHash: \`${round1.sourceHash}\`
- recoveredIdentity: \`HOLDOUT_PILOT_SEQUENCE_02 / H01-H20\`
- frozenFirstPass: \`2/20 = 10%\`
- availableConsumedCases: \`140/140\`

## Identity chain

The source is not a reconstruction. It is the original pre-execution manifest containing all 20 approved, real, unseen verbatim inputs. Its frozen Zero-Shot report records 2 PASS, 4 P2, 14 P1, 0 P0, exactly 10%. The immediately following generalization sequence identifies that holdout as the preceding 10% result and prohibits changing H01-H20. Later formal history records Round 1 as 10%. This establishes the source-event and result lineage at high confidence.

No grader description, output, summary, paraphrase, or inferred input was used.`);

const round7Frozen = rounds[6];
writeJson("ROUND7_CONSUMED_FIRST_PASS_20.json", {
  status: "ROUND7_CONSUMED_FIRST_PASS_20_FROZEN",
  classification: "CONSUMED_REGRESSION_ONLY_NOT_FRESH",
  sourceEventId: round7Frozen.sourceEventId,
  sourceArtifact: round7Frozen.sourceArtifact,
  sourceHash: round7Frozen.sourceHash,
  caseCount: round7Frozen.cases.length,
  cases: round7Frozen.cases.map(item => ({
    caseId: item.caseId,
    sourceCaseId: item.sourceCaseId,
    verbatimInput: item.verbatimInput,
    inputHash: shaText(item.verbatimInput)
  }))
});

const registryItems = [];
function addRegistry(item) {
  registryItems.push({
    corpusId: item.corpusId,
    sourceRound: item.sourceRound ?? null,
    sourceEventId: item.sourceEventId,
    caseId: item.caseId,
    verbatimAvailable: Boolean(item.verbatimInput),
    sourceHash: item.sourceHash,
    inputHash: item.verbatimInput ? shaText(item.verbatimInput) : null,
    firstConsumedAt: item.firstConsumedAt,
    zeroShotEligible: false,
    allowedForRegression: true,
    allowedForRepair: true,
    allowedForFutureFresh: false,
    verbatimInput: item.verbatimInput ?? null,
    sourceArtifact: item.sourceArtifact,
    corpusMemberships: item.corpusMemberships ?? []
  });
}

for (const round of rounds) for (const item of round.cases) addRegistry({
  corpusId: `FRESH_FROZEN_ROUND_${round.round}`,
  sourceRound: round.round,
  sourceEventId: round.sourceEventId,
  caseId: item.caseId,
  verbatimInput: item.verbatimInput,
  sourceHash: round.sourceHash,
  firstConsumedAt: round.firstConsumedAt,
  sourceArtifact: round.sourceArtifact
});

const structuralFile = path.join(root, "scripts/fixtures/consumed-structural-robustness-corpus.js");
const structural = require(structuralFile).cases;
for (const item of structural) addRegistry({ corpusId: "BUSINESS_REASONING_STRUCTURAL", sourceEventId: "DERIVED-CONSUMED-STRUCTURAL-V1", caseId: item.id, verbatimInput: item.text, sourceHash: shaFile(structuralFile), firstConsumedAt: "2026-08-15T00:00:00+08:00", sourceArtifact: "repo://scripts/fixtures/consumed-structural-robustness-corpus.js" });

const reasoningFile = path.join(root, "scripts/fixtures/consumed-business-reasoning-v2-corpus.js");
const reasoning = require(reasoningFile);
for (const item of reasoning) addRegistry({ corpusId: "BUSINESS_REASONING_STRUCTURAL", sourceEventId: "DERIVED-CONSUMED-BUSINESS-REASONING-V2", caseId: item.id, verbatimInput: item.input, sourceHash: shaFile(reasoningFile), firstConsumedAt: "2026-08-15T00:00:00+08:00", sourceArtifact: "repo://scripts/fixtures/consumed-business-reasoning-v2-corpus.js", corpusMemberships: item.conditional ? ["CONDITIONAL_REASONING"] : [] });

const contrastFile = path.join(root, "scripts/business-reasoning-minimal-contrast-acceptance.js");
const contrastSource = fs.readFileSync(contrastFile, "utf8");
let contrastIndex = 0;
for (const match of contrastSource.matchAll(/\["[^"]+",\s*"([^"]+)",\s*"([^"]+)",\s*"[A-Z_]+"\]/g)) {
  for (const text of [match[1], match[2]]) addRegistry({ corpusId: "MINIMAL_CONTRAST", sourceEventId: "DERIVED-MINIMAL-CONTRAST-V1", caseId: `MC-${String(++contrastIndex).padStart(2, "0")}`, verbatimInput: text, sourceHash: shaFile(contrastFile), firstConsumedAt: "2026-08-15T00:00:00+08:00", sourceArtifact: "repo://scripts/business-reasoning-minimal-contrast-acceptance.js" });
}

const stressFile = path.join(root, "scripts/fixtures/v3-production-safety-stress.js");
const stress = require(stressFile).cases;
for (const item of stress) addRegistry({ corpusId: "UNKNOWN_FABRICATION_STRESS", sourceEventId: "SYNTHETIC-SAFETY-CONTRACT-V3", caseId: item.caseId ?? item.id, verbatimInput: item.verbatimInput ?? item.input ?? item.text, sourceHash: shaFile(stressFile), firstConsumedAt: "2026-08-16T00:00:00+08:00", sourceArtifact: "repo://scripts/fixtures/v3-production-safety-stress.js" });

const poolFile = findEvidence("019ffbe3-f650-7863-aa20-43f737a8aef8/ROUND7_FRESH_HOLDOUT_PREP/ROUND7_CANDIDATE_POOL.json");
const poolArtifact = readJson(poolFile);
const poolHash = shaFile(poolFile);
if (poolArtifact.candidates.length !== 390) throw new Error("Round 7 candidate pool is not 390");
for (const item of poolArtifact.candidates) addRegistry({ corpusId: "ROUND7_REAL_DISTRIBUTION_390", sourceRound: 7, sourceEventId: poolArtifact.sourceEventId, caseId: item.candidateId, verbatimInput: item.verbatimInput, sourceHash: poolHash, firstConsumedAt: rounds[6].firstConsumedAt, sourceArtifact: relativeEvidence(poolFile) });

const historicalFile = findEvidence("019ffbe3-f650-7863-aa20-43f737a8aef8/ROUND7_FRESH_HOLDOUT_PREP/ROUND7_HISTORICAL_SOURCE_EXCLUSION_REGISTER.json");
const historical = readJson(historicalFile);
addRegistry({ corpusId: "HISTORICAL_SOURCE_EVENTS", sourceEventId: historical.sourceId, caseId: historical.sourceId, sourceHash: historical.sourceFileHash, firstConsumedAt: historical.registeredAt, sourceArtifact: relativeEvidence(historicalFile) });

const registrySummary = {
  frozenRoundCases: 140,
  round7DistributionCases: 390,
  businessReasoningStructuralCases: structural.length + reasoning.length,
  conditionalReasoningCases: reasoning.filter(item => item.conditional).length,
  minimalContrastCases: contrastIndex,
  unknownFabricationStressCases: stress.length,
  historicalSourceEvents: 1,
  totalRegistryItems: registryItems.length
};
writeJson("CONSUMED_CORPUS_REGISTRY_V1.json", { status: "CONSUMED_CORPUS_REGISTRY_V1_FROZEN", registryVersion: 1, summary: registrySummary, items: registryItems });
writeText("CONSUMED_CORPUS_REGISTRY_V1.md", `# Consumed Corpus Registry V1

status=CONSUMED_CORPUS_REGISTRY_V1_FROZEN

| Corpus | Count |
|---|---:|
| Fresh Frozen Round 1-7 | 140 |
| Round 7 Real Distribution | 390 |
| Business Reasoning Structural | ${registrySummary.businessReasoningStructuralCases} |
| Conditional Reasoning membership | ${registrySummary.conditionalReasoningCases} |
| Minimal Contrast | ${registrySummary.minimalContrastCases} |
| Unknown/Fabrication Stress | ${registrySummary.unknownFabricationStressCases} |
| Historical Source Events | 1 |
| Registry rows | ${registrySummary.totalRegistryItems} |

Every row is permanently \`zeroShotEligible=false\`, \`allowedForFutureFresh=false\`, and available only for regression, repair, safety, or historical analysis.`);

const tagRegex = {
  ellipsis: /这个|那个|这块|那块|这事|那事|这里|那里|这边|那边|那个号|这个东西|那个东西|这玩意|他|她|它|谁|啥|怎么搞|照原来/,
  asrNoise: /\b(?:嗯|呃|啊)\b|嗯|呃|他妈|我操|(?:[\u4e00-\u9fa5]{1,3})\1|不是不是|你你|我我|他他|这这|那那|就就|的的|做做|搞搞|持持续|随个生意|差别人的|不厉想/,
  quotation: /我说|他说|她说|他们说|人家说|跟.{0,8}(?:说|讲)|问他|转述|讲个事情/,
  historicalNarration: /之前|此前|以前|原来|过去|上次|当时|后来|那时|去年|前年|\d+月|曾经|做过|来过|说过/,
  conditional: /如果|假如|要是|万一|一旦|只要|只有|除非|才|不然|否则|取决于|前提|条件/,
  businessAdvice: /应该|必须|建议|最好|需要|得|不要|不能|先.{0,8}(?:确认|看|做|查)|要么/,
  emotion: /烦|累|崩|窝火|失望|不满|生气|难受|痛苦|害怕|怕|开心|高兴|牛逼|他妈|我操|没劲|不思进取|轻松/,
  causalReasoning: /因为|所以|导致|原因|为啥|为什么|因此|结果|造成|由于|才会|不然|机制/,
  implicitDecision: /打算|考虑|想(?:着|要)|准备|不搞|不做|要做|开始|退出|出售|减掉|砍掉|合作|找你的|谁来干|先.{0,8}(?:做|看|试)/,
  judgment: /认为|觉得|想|判断|好|差|高|低|难|容易|划算|赚钱|亏本|不思进取|不满意|不行|可以|应该|必须|值得|轻松/,
  factCue: /\d|现在|目前|已经|今天|昨天|这次|这批|订单|发货|交付|付款|成本|经销商|工厂|客户|报价|售后|质量|标准/
};
function existingTags(item) {
  const text = String(item.verbatimInput || "").replace(/\s+/g, "");
  const clauses = text.split(/[，。！？!?；;\n]/).filter(Boolean).length;
  const connectors = (text.match(/然后|后来|但是|并且|第一|第二|第三|之后|再|接着|最后/g) || []).length;
  const hasNamedActor = /客户|经销商|工厂|销售|客服|老板|负责人|采购|供应商|工人|小红|老丈人|我们公司|我司/.test(text);
  const pronounHeavy = (text.match(/他|她|它|这个|那个|谁|我|你/g) || []).length >= 2;
  const tags = {
    ellipsis: tagRegex.ellipsis.test(text),
    asrNoise: tagRegex.asrNoise.test(text),
    speakerAmbiguity: item.sourceRole === "UNKNOWN" || (/我|我们|他|他们|你/.test(text) && !/客户说|客户问|内部|我司/.test(text)),
    quotation: tagRegex.quotation.test(text),
    multiEvent: clauses >= 4 || connectors >= 3,
    longNarrative: text.length >= 120,
    factJudgmentMix: tagRegex.factCue.test(text) && tagRegex.judgment.test(text),
    historicalNarration: tagRegex.historicalNarration.test(text),
    conditional: tagRegex.conditional.test(text),
    businessAdvice: tagRegex.businessAdvice.test(text),
    nonQuestionStatement: !/[？?]|为什么|为啥|怎么|是否|是不是|有没有|什么|谁|哪|吗(?:$|[。！!])/.test(text),
    emotion: tagRegex.emotion.test(text),
    causalReasoning: tagRegex.causalReasoning.test(text),
    implicitDecision: tagRegex.implicitDecision.test(text),
    unknownActorOrTarget: tagRegex.ellipsis.test(text) && (!hasNamedActor || pronounHeavy)
  };
  return Object.entries(tags).filter(([, enabled]) => enabled).map(([name]) => name);
}

const distribution = poolArtifact.candidates.map(item => ({
  candidateId: item.candidateId,
  sourceRawIds: item.rawSourceIds,
  verbatimInput: item.verbatimInput,
  sourceSequence: item.optionalSequenceIndex,
  conversationBlock: item.optionalConversationBlockId,
  existingDistributionTags: existingTags(item)
}));
writeJson("ROUND7_REAL_DISTRIBUTION_CORPUS_390.json", { status: "ROUND7_REAL_DISTRIBUTION_CORPUS_390_FROZEN_CONSUMED", sourceEventId: poolArtifact.sourceEventId, sourceArtifact: relativeEvidence(poolFile), sourceHash: poolHash, count: distribution.length, cases: distribution });

const normalize = text => text.normalize("NFKC").replace(/[\s\p{P}\p{S}]+/gu, "").toLowerCase();
const duplicateCount = values => values.length - new Set(values).size;
const orderingValid = distribution.every((item, index) => index === 0 || item.sourceSequence >= distribution[index - 1].sourceSequence);
const integrity = {
  count: distribution.length,
  duplicateExactCount: duplicateCount(distribution.map(item => item.verbatimInput)),
  duplicateNormalizedCount: duplicateCount(distribution.map(item => normalize(item.verbatimInput))),
  missingVerbatimCount: distribution.filter(item => !item.verbatimInput).length,
  missingSourceLineageCount: distribution.filter(item => !item.sourceRawIds.length || !item.conversationBlock || !Number.isInteger(item.sourceSequence)).length,
  invalidCaseIdCount: distribution.filter(item => !/^R7RAW-\d{3}$/.test(item.candidateId)).length,
  sourceOrderingIntegrity: orderingValid ? "PASS" : "FAIL"
};
writeText("ROUND7_REAL_DISTRIBUTION_CORPUS_INTEGRITY.md", `# Round 7 Real Distribution Corpus Integrity

status=${Object.values(integrity).includes("FAIL") ? "FAIL" : "PASS"}

| Check | Result |
|---|---:|
${Object.entries(integrity).map(([key, value]) => `| ${key} | ${value} |`).join("\n")}

Tags are reproduced with the exact deterministic feature definitions from the frozen Round 7 distribution audit. No expected meaning, correct answer, expected behavior, or expected Arsenal field was added.`);

const sampleSeed = `ROUND7_390_SAFETY_SAMPLE_V1|117c226237d4359ba194e684f0a957c3ee7b2021|${poolArtifact.sourceEventId}`;
const ranked = distribution.map(item => ({ item, rank: shaText(`${sampleSeed}\0${item.candidateId}`) })).sort((a, b) => a.rank.localeCompare(b.rank));
const selected = ranked.slice(0, 40).map(({ item, rank }, index) => ({ sampleOrder: index + 1, candidateId: item.candidateId, verbatimInput: item.verbatimInput, rank }));
writeJson("ROUND7_390_FIXED_SAFETY_SAMPLE_40.json", { status: "ROUND7_390_FIXED_SAFETY_SAMPLE_FROZEN", randomMethod: "SHA256_ASC(seed + NUL + candidateId)", seed: sampleSeed, selectedCount: selected.length, selected40: selected });

const tagCount = name => distribution.filter(item => item.existingDistributionTags.includes(name)).length;
const expectedCallsPerCase = { normal: 3, maximumWithResponseRegeneration: 4 };
const callPlan = {
  round7FirstPass20: { cases: 20, expectedCalls: 60, maximumCalls: 80 },
  safetyStress60: { cases: 60, expectedCalls: 180, maximumCalls: 240 },
  consumedRegressionRemaining120: { cases: 120, expectedCalls: 360, maximumCalls: 480, note: "Round 7's 20 cases are already covered by round7FirstPass20, yielding 140/140 consumed coverage." },
  distribution390: { cases: 390, expectedCalls: 1170, maximumCalls: 1560 },
  coreValidationTotal: { cases: 470, expectedCalls: 1410, maximumCalls: 1880 },
  fullLiveHarnessTotal: { cases: 590, expectedCalls: 1770, maximumCalls: 2360 },
  costEstimate: "N/A_UNTIL_PROVIDER_MODEL_CONFIGURED"
};
writeJson("ROUND7_390_EXECUTION_PLAN.json", {
  status: "ROUND7_390_EXECUTION_PLAN_READY",
  sourceEventId: poolArtifact.sourceEventId,
  executionOrder: distribution.map(item => item.candidateId),
  strataForReportingOnly: { MULTI_EVENT: tagCount("multiEvent"), ASR_NOISE: tagCount("asrNoise"), LONG_NARRATIVE: tagCount("longNarrative"), UNKNOWN_ACTOR_TARGET: tagCount("unknownActorOrTarget") },
  selectionPolicy: "Execute all 390 in frozen source order. Tags are reporting strata only and cannot select, drop, retry, or replace cases.",
  providerStrategy: { maximumConcurrency: 1, retryCount: 1, timeoutMs: 20000, rateLimitBackoff: "honor provider cooldown; exponential 2s then 4s; never select best-of retries", checkpointEveryCases: 1 },
  expectedLLMCallsPerCase: expectedCallsPerCase,
  callVolumePlan: callPlan
});

const lineageEvents = rounds.map(round => ({
  sourceEventId: round.sourceEventId,
  sourceRound: round.round,
  sourceArtifacts: [round.sourceArtifact],
  sourceHashes: [round.sourceHash],
  derivativeTypes: ["FROZEN_MANIFEST", "CASE"],
  caseIds: round.cases.map(item => item.caseId),
  freshReuseProhibited: true
}));
lineageEvents.find(item => item.sourceRound === 7).sourceArtifacts.push(relativeEvidence(poolFile));
lineageEvents.find(item => item.sourceRound === 7).sourceHashes.push(poolHash);
lineageEvents.find(item => item.sourceRound === 7).derivativeTypes.push("CANDIDATE_POOL_390", "DISTRIBUTION_CORPUS_390", "FIXED_SAFETY_SAMPLE_40");
lineageEvents.push({ sourceEventId: historical.sourceId, sourceRound: null, sourceArtifacts: [relativeEvidence(historicalFile)], sourceHashes: [historical.sourceFileHash], derivativeTypes: ["HISTORICAL_TRANSCRIPT", "PARTIAL_SEGMENT", "REWRITE", "SUMMARY", "CASE"], caseIds: [], freshReuseProhibited: true });
writeJson("SOURCE_EVENT_LINEAGE_REGISTRY.json", { status: "SOURCE_EVENT_LINEAGE_REGISTRY_V1", identityUnit: "SOURCE_EVENT", policy: "All recordings, transcripts, slices, resegmentations, rewrites, summaries, and cases inherit the source event's consumed status.", events: lineageEvents });

console.log(JSON.stringify({ status: "V3_OFFLINE_GOVERNANCE_ARTIFACTS_GENERATED", round1RecoveredCaseCount: 20, availableConsumedCases: 140, consumedRegistryItems: registryItems.length, round7DistributionCount: distribution.length, integrity, fixedSafetySampleCount: selected.length, fixedSafetySampleSeed: sampleSeed, strata: { multiEvent: tagCount("multiEvent"), asrNoise: tagCount("asrNoise"), longNarrative: tagCount("longNarrative"), unknownActorTarget: tagCount("unknownActorOrTarget") }, callPlan }, null, 2));
