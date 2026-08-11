"use client";

import { useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { AdvisorAnalysis, ArsenalItem, BattleRecord, BattleState, Customer, ReplyMode, SalesIntent } from "@/lib/types";
import { WeComChannelAdapter } from "@/components/wecom-channel-adapter";

const stageLabels: Record<Customer["stage"], string> = {
  new: "初步了解",
  deep_following: "持续推进",
  risk_or_stalled: "存在风险 / 推进可能停滞"
};

const modes: Array<{ id: ReplyMode; label: string; hint: string }> = [
  { id: "short", label: "简短", hint: "微信 1–2 句" },
  { id: "standard", label: "标准", hint: "常规沟通 3–5 句" },
  { id: "detailed", label: "详细", hint: "完整说明，不含内部分析" }
];

function normalizeReplyMessage(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function fingerprintReplyMessage(value: string) {
  let hash = 2166136261;
  for (const character of normalizeReplyMessage(value)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function createReplyContextBase(businessPackId: string, customerId: string, messageFingerprint: string, analysisRevision: number) {
  return [businessPackId, customerId, messageFingerprint, String(analysisRevision)].map(encodeURIComponent).join(":");
}

function createReplyContextKey(contextBase: string, mode: ReplyMode) {
  return `${contextBase}:${mode}`;
}

const modules = [
  { id: "advisor", label: "参谋" },
  { id: "reply", label: "回复" },
  { id: "arsenal", label: "资料" },
  { id: "followup", label: "跟进" },
  { id: "record", label: "记录" }
];

const intentLabels: Record<SalesIntent, string> = {
  investment_concern: "投入时机与必要性",
  delay_impact: "当前是否必须启动",
  pilot_start: "小范围启动方案",
  timeline_question: "整体推进周期与节点",
  blocker_question: "主要实施卡点",
  ownership_question: "双方责任分工",
  price_objection: "价格异议",
  comparison: "比价/方案比较",
  self_supply_comparison: "自备料比较",
  quality_concern: "品质稳定性",
  color_consistency: "色差与批次一致性",
  stability_concern: "稳定性顾虑",
  delivery_question: "交期与交付",
  urgency: "急单与提速",
  replenishment: "补单",
  case_request: "案例需求",
  trust_concern: "信任与历史风险",
  existing_supplier: "已有供应商",
  deferral: "暂缓考虑",
  browsing: "先了解看看",
  quote_request: "报价需求",
  sample_request: "样品需求",
  material_request: "资料需求",
  meeting_invitation: "邀约沟通",
  decision_maker: "决策人",
  budget_concern: "预算顾虑",
  milestone: "时间节点"
};

function customerStageText(customer: Customer) {
  return `${stageLabels[customer.stage]} / ${customer.coreNeed}`;
}

function materialFit(item: ArsenalItem, customer: Customer, analysis: AdvisorAnalysis | null) {
  const source = `${item.title} ${item.category} ${item.description} ${item.script}`.toLowerCase();
  const customerText = `${customer.coreNeed} ${customer.obstacle} ${customer.lastCommunication}`.toLowerCase();
  const score = ["周期", "费用", "资料", "流程", "风险", "评审", "案例", "清单"].reduce((total, keyword) => total + (source.includes(keyword) && customerText.includes(keyword) ? 1 : 0), 0);
  if (analysis?.recommendedArsenalIds.includes(item.id)) return "当前参谋推荐";
  if (score > 0) return "客户问题匹配";
  return "常用补充资料";
}

function materialCategoryLabel(category: string) {
  const labels: Record<string, string> = {
    new: "初步沟通",
    deep_following: "持续推进",
    risk_or_stalled: "风险提醒"
  };
  return labels[category] ?? category;
}

function customerStateLabel(value: string) {
  return value
    .replace(/^new[:：]\s*/, "初步了解：")
    .replace(/^deep_following[:：]\s*/, "持续推进：")
    .replace(/^risk_or_stalled[:：]\s*/, "存在风险 / 推进可能停滞：");
}

const arsenalScenarios = ["全部", "产品介绍", "客户案例", "价格解释", "品质证明", "交付保障", "异议处理", "成交工具", "活动邀约"] as const;
type ArsenalScenario = typeof arsenalScenarios[number];

function cleanWeaponTitle(title: string) {
  return title.replace(/\.(pdf|docx|xlsx|pptx)$/i, "");
}

function weaponScenario(item: ArsenalItem): ArsenalScenario {
  const source = `${item.title} ${item.category} ${item.description} ${item.script}`;
  if (/价格|费用|报价|成本|投入|预算/.test(source)) return "价格解释";
  if (/案例|客户|成功|行业/.test(source)) return "客户案例";
  if (/质量|品质|能力|认可|证明|设备|方法|校准|验证/.test(source)) return "品质证明";
  if (/周期|流程|交付|排期|推进|计划/.test(source)) return "交付保障";
  if (/风险|异议|顾虑|不信任|成功率|区别|CMA/.test(source)) return "异议处理";
  if (/清单|自查|评估表|工具|资料准备/.test(source)) return "成交工具";
  if (/邀约|沟通|首次|会议|评估/.test(source)) return "活动邀约";
  return "产品介绍";
}

function weaponUseCase(item: ArsenalItem) {
  const scenario = weaponScenario(item);
  if (scenario === "价格解释") return "客户质疑费用或投入时，用来拆清报价依据、范围和隐性工作量。";
  if (scenario === "品质证明") return "客户不确定能力基础时，用来解释人员、设备、方法和体系证据。";
  if (scenario === "交付保障") return "客户追问周期或排期时，用来说明推进步骤和影响变量。";
  if (scenario === "异议处理") return "客户犹豫、不信任或拿 CMA 对比时，用来降低理解成本。";
  if (scenario === "成交工具") return "客户愿意继续聊时，用来收集信息并推动下一步评估。";
  if (scenario === "活动邀约") return "首次沟通或邀约评估时，用来快速补齐判断信息。";
  if (scenario === "客户案例") return "客户想看同类经验时，用来建立信任和推进对话。";
  return item.description || "用于向客户解释产品价值和适用场景。";
}

function arsenalWeaponName(item: ArsenalItem) {
  return cleanWeaponTitle(item.title)
    .replace(/^CNAS/, "")
    .replace(/认可|申请|说明|资料/g, match => match === "资料" ? "" : match)
    .replace(/[_.-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim() || cleanWeaponTitle(item.title);
}

function arsenalProblemKeywords(item: ArsenalItem) {
  const scenario = weaponScenario(item);
  if (scenario === "价格解释") return ["价格贵", "费用预算", "报价解释"];
  if (scenario === "品质证明") return ["品质疑虑", "能力证明", "客户不信任"];
  if (scenario === "交付保障") return ["交付周期", "急单", "流程不清"];
  if (scenario === "异议处理") return ["客户犹豫", "风险担心", "CMA 对比"];
  if (scenario === "成交工具") return ["补齐信息", "评估推进", "下一步确认"];
  if (scenario === "活动邀约") return ["首次沟通", "邀约评估", "约电话"];
  if (scenario === "客户案例") return ["要案例", "要背书", "同类客户"];
  return ["产品了解", "基础介绍", "价值说明"];
}

function arsenalUseMoment(item: ArsenalItem) {
  const scenario = weaponScenario(item);
  if (scenario === "价格解释") return "客户觉得价格高、想先知道费用或拿其他方案比价时。";
  if (scenario === "品质证明") return "客户担心能力、质量、认证基础或交付可靠性时。";
  if (scenario === "交付保障") return "客户追问周期、排期、急单能不能做或流程怎么走时。";
  if (scenario === "异议处理") return "客户犹豫、不信任、担心风险或把 CNAS/CMA 混在一起问时。";
  if (scenario === "成交工具") return "客户愿意继续聊，但还缺资料、范围、决策信息或评估依据时。";
  if (scenario === "活动邀约") return "首次沟通后，需要把客户带到电话、评估或下一次具体沟通时。";
  if (scenario === "客户案例") return "客户想看同类经验、参考案例或需要增强信任时。";
  return "客户需要先理解产品/服务是什么、能解决什么问题时。";
}

function arsenalProblemSolved(item: ArsenalItem) {
  return item.description || weaponUseCase(item);
}

function arsenalHowToUse(item: ArsenalItem) {
  const scenario = weaponScenario(item);
  if (scenario === "成交工具") return "先让客户按清单补齐关键信息，再约定评估或报价节奏。";
  if (scenario === "价格解释") return "不要直接甩文件，先点出客户比较口径，再用资料解释整单成本和范围。";
  if (scenario === "异议处理") return "先承认顾虑合理，再用资料拆成可验证事项，避免硬推成交。";
  if (scenario === "交付保障") return "先确认客户目标时间，再用资料说明哪些因素会影响周期。";
  return item.script || "先结合客户问题讲一句为什么发它，再让客户看对应部分。";
}

function recordSummary(record: BattleRecord) {
  return record.finalReply.replace(/\s+/g, " ").slice(0, 96);
}

function customerStageDecision(customer: Customer) {
  if (customer.stage === "deep_following") return "成交推进";
  if (customer.stage === "risk_or_stalled") return "异议处理 / 暂缓";
  return "需求了解";
}

function customerIntentLevel(customer: Customer, records: BattleRecord[]) {
  if (customer.stage === "deep_following" && records.length > 0) return "高";
  if (customer.stage === "deep_following") return "中";
  if (customer.stage === "risk_or_stalled") return "低";
  return "待判断";
}

function customerDealPossibility(customer: Customer, records: BattleRecord[]) {
  if (customer.stage === "deep_following") {
    return {
      level: "中",
      reason: `${customer.opportunity}，但还需要处理「${customer.obstacle}」。`
    };
  }
  if (customer.stage === "risk_or_stalled") {
    return {
      level: "低",
      reason: `当前主要风险是「${customer.risk}」，需要先解除卡点再推进成交。`
    };
  }
  if (records.length > 0) {
    return {
      level: "中",
      reason: `已有沟通记录，客户关注「${customer.coreNeed}」，下一步要验证真实需求强度。`
    };
  }
  return {
    level: "暂无法判断",
    reason: `当前只看到初始需求「${customer.coreNeed}」，还缺少预算、周期和决策信息。`
  };
}

function customerPrimaryConcern(customer: Customer) {
  const source = `${customer.coreNeed} ${customer.obstacle} ${customer.risk}`;
  if (/价格|费用|报价|成本|预算|投入/.test(source)) return "价格 / 成本";
  if (/质量|品质|能力|认证|CNAS|CMA|证明/.test(source)) return "品质 / 信任";
  if (/周期|交付|排期|时间|进度/.test(source)) return "交付 / 周期";
  if (/审批|决策|老板|负责人|权限/.test(source)) return "决策 / 审批";
  return customer.coreNeed;
}

function recommendedCustomerWeapons(customer: Customer, arsenal: ArsenalItem[]) {
  const source = `${customer.coreNeed} ${customer.obstacle} ${customer.risk} ${customer.nextAction}`;
  const ranked = arsenal
    .map(item => {
      const text = `${item.title} ${item.category} ${item.description} ${item.script}`;
      let score = item.stage === customer.stage ? 2 : 0;
      ["价格", "费用", "成本", "报价", "周期", "交付", "质量", "品质", "案例", "信任", "风险", "异议", "清单", "评估"].forEach(keyword => {
        if (source.includes(keyword) && text.includes(keyword)) score += 2;
      });
      if (weaponScenario(item) === "成交工具" && customer.stage === "deep_following") score += 1;
      if (weaponScenario(item) === "异议处理" && customer.stage === "risk_or_stalled") score += 2;
      return { item, score };
    })
    .sort((left, right) => right.score - left.score);
  return ranked.filter(entry => entry.score > 0).slice(0, 2).map(entry => entry.item);
}

function customerNextActions(customer: Customer, weapons: ArsenalItem[]) {
  const actions = [customer.nextAction];
  if (weapons[0]) actions.push(`配合「${cleanWeaponTitle(weapons[0].title)}」解释：${weaponUseCase(weapons[0])}`);
  if (customer.stage === "new") actions.push("追问客户当前最急的产品、数量、交付时间和决策人。");
  if (customer.stage === "deep_following") actions.push("确认客户是否认可方案范围，并约定下一次推进时间。");
  if (customer.stage === "risk_or_stalled") actions.push("先拆解客户顾虑，不急于逼单，确认卡点是否仍可被解决。");
  return Array.from(new Set(actions.filter(Boolean))).slice(0, 3);
}

function formatSandboxDate(value: string) {
  if (!value) return "暂无记录";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value.slice(0, 10);
  return parsed.toLocaleDateString("zh-CN", { month: "numeric", day: "numeric" });
}

function actionLogMaterials(record: BattleRecord, arsenal: ArsenalItem[]) {
  return record.arsenalIds
    .map(id => arsenal.find(item => item.id === id))
    .filter((item): item is ArsenalItem => Boolean(item));
}

function actionLogDoneAction(record: BattleRecord, arsenal: ArsenalItem[]) {
  const materials = actionLogMaterials(record, arsenal).map(item => cleanWeaponTitle(item.title));
  if (materials.length) return `已记录使用资料：${materials.join("、")}`;
  return record.actionTaken || "已完成人工确认的客户沟通动作";
}

function actionLogCustomerFeedback(record: BattleRecord) {
  return record.originalCommunication.replace(/\s+/g, " ").slice(0, 120) || "本条记录未保存客户原话。";
}

function actionLogResult(record: BattleRecord) {
  return "已记录人工确认的沟通与资料动作；客户后续结果待跟进确认。";
}

function actionLogTodos(customer: Customer, records: BattleRecord[]) {
  const latest = records[0];
  const items = [
    latest?.nextAction,
    customer.nextAction,
    latest?.followUpAt ? `${formatSandboxDate(latest.followUpAt)} 跟进：${latest.nextAction}` : ""
  ];
  return Array.from(new Set(items.filter(Boolean))).slice(0, 3);
}

function actionLogResumePoint(customer: Customer, records: BattleRecord[], arsenal: ArsenalItem[]) {
  const latest = records[0];
  if (!latest) return `还没有作战记录。先从「${customer.coreNeed}」切入，确认客户真实需求和下一步动作。`;
  const materials = actionLogMaterials(latest, arsenal).map(item => cleanWeaponTitle(item.title));
  const materialText = materials.length ? `上次已关联「${materials.join("、")}」。` : "";
  return `${customer.obstacle} ${materialText}下一步从「${latest.nextAction || customer.nextAction}」继续。`;
}

export function BattleConsole({ initialState, initialModule = "advisor", channel = "web", advisorFocus = false, arsenalFocus = false, customerSandboxFocus = false, actionLogFocus = false, initialCustomerId = null }: { initialState: BattleState; initialModule?: string; channel?: "web" | "wecom"; advisorFocus?: boolean; arsenalFocus?: boolean; customerSandboxFocus?: boolean; actionLogFocus?: boolean; initialCustomerId?: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requestedInitialCustomerId = initialCustomerId?.trim() || "";
  const initialCustomer = requestedInitialCustomerId ? initialState.customers.find(item => item.id === requestedInitialCustomerId) : initialState.customers[0];
  const explicitInvalidCustomer = Boolean(requestedInitialCustomerId && !initialCustomer);
  const [state, setState] = useState(initialState);
  const [packId, setPackId] = useState(initialState.currentBusinessPack.id);
  const [customerId, setCustomerId] = useState(initialCustomer?.id ?? "");
  const [module, setModule] = useState(initialModule === "arsenal" || initialModule === "customer" || initialModule === "record" ? initialModule : "advisor");
  const [communication, setCommunication] = useState(initialCustomer?.lastCommunication ?? "");
  const [analysis, setAnalysis] = useState<AdvisorAnalysis | null>(null);
  const [replyMode, setReplyMode] = useState<ReplyMode>("standard");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [activeReplyContextBase, setActiveReplyContextBase] = useState("");
  const [manualReply, setManualReply] = useState("");
  const [replyDirty, setReplyDirty] = useState(false);
  const [regenerateConfirmed, setRegenerateConfirmed] = useState(false);
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([]);
  const [followUpAt, setFollowUpAt] = useState(initialCustomer?.nextFollowUpAt?.slice(0, 10) ?? "");
  const [followUpStatus, setFollowUpStatus] = useState("待记录");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [arsenalQuery, setArsenalQuery] = useState("");
  const [arsenalScenario, setArsenalScenario] = useState<ArsenalScenario>("全部");
  const [expandedArsenalId, setExpandedArsenalId] = useState("");
  const followUpInputRef = useRef<HTMLInputElement>(null);
  const activeCustomerIdRef = useRef(initialCustomer?.id ?? "");
  const activeBusinessPackIdRef = useRef(initialState.currentBusinessPack.id);
  const activeMessageFingerprintRef = useRef(fingerprintReplyMessage(initialCustomer?.lastCommunication ?? ""));
  const activeReplyContextBaseRef = useRef("");
  const customerContextVersionRef = useRef(0);
  const analysisRequestSequenceRef = useRef(0);
  const packRequestSequenceRef = useRef(0);

  const customer = explicitInvalidCustomer ? undefined : state.customers.find(item => item.id === customerId) ?? (!requestedInitialCustomerId ? state.customers[0] : undefined);
  const customerRecords = customer ? state.records.filter(item => item.customerId === customer.id).slice(0, 6) : [];
  const recommendedMaterials = useMemo(() => {
    const ids = analysis?.recommendedArsenalIds ?? [];
    const rank = (id: string) => {
      const index = ids.indexOf(id);
      return index < 0 ? Number.MAX_SAFE_INTEGER : index;
    };
    return [...state.arsenal].sort((left, right) => rank(left.id) - rank(right.id)).slice(0, 8);
  }, [analysis, state.arsenal]);
  const arsenalWeapons = useMemo(() => {
    const query = arsenalQuery.trim().toLowerCase();
    return state.arsenal
      .map(item => ({
        item,
        scenario: weaponScenario(item),
        displayName: arsenalWeaponName(item),
        useCase: weaponUseCase(item),
        useMoment: arsenalUseMoment(item),
        problemSolved: arsenalProblemSolved(item),
        howToUse: arsenalHowToUse(item),
        problemKeywords: arsenalProblemKeywords(item)
      }))
      .filter(entry => arsenalScenario === "全部" || entry.scenario === arsenalScenario)
      .filter(entry => {
        if (!query) return true;
        const searchable = `${entry.displayName} ${entry.item.title} ${entry.item.category} ${entry.item.description} ${entry.item.script} ${entry.scenario} ${entry.useCase} ${entry.useMoment} ${entry.problemSolved} ${entry.howToUse} ${entry.problemKeywords.join(" ")}`.toLowerCase();
        return searchable.includes(query);
      });
  }, [arsenalQuery, arsenalScenario, state.arsenal]);
  const usedArsenalIds = useMemo(() => new Set(state.records.flatMap(record => record.arsenalIds)), [state.records]);
  const sandboxWeapons = useMemo(() => customer ? recommendedCustomerWeapons(customer, state.arsenal) : [], [customer, state.arsenal]);
  const sandboxActions = useMemo(() => customer ? customerNextActions(customer, sandboxWeapons) : [], [customer, sandboxWeapons]);
  const sandboxDeal = useMemo(() => customer ? customerDealPossibility(customer, customerRecords) : null, [customer, customerRecords]);
  const sandboxIntent = useMemo(() => customer ? customerIntentLevel(customer, customerRecords) : "待判断", [customer, customerRecords]);
  const latestRecord = customerRecords[0];
  const actionLogTodoItems = useMemo(() => customer ? actionLogTodos(customer, customerRecords) : [], [customer, customerRecords]);
  const actionLogResume = useMemo(() => customer ? actionLogResumePoint(customer, customerRecords, state.arsenal) : "", [customer, customerRecords, state.arsenal]);
  const replyContextValid = Boolean(
    analysis
      && activeReplyContextBase
      && activeReplyContextBaseRef.current === activeReplyContextBase
      && activeBusinessPackIdRef.current === packId
      && activeCustomerIdRef.current === customer?.id
      && activeMessageFingerprintRef.current === fingerprintReplyMessage(communication)
  );

  function hrefWithCustomer(targetPath: string, nextCustomerId = customer?.id || customerId) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextCustomerId) params.set("customerId", nextCustomerId);
    else params.delete("customerId");
    const query = params.toString();
    return query ? `${targetPath}?${query}` : targetPath;
  }

  function syncCustomerToUrl(nextCustomerId: string) {
    if (!nextCustomerId || searchParams.get("customerId") === nextCustomerId) return;
    router.replace(hrefWithCustomer(pathname, nextCustomerId), { scroll: false });
  }

  function resetForCustomer(next: Customer) {
    activeCustomerIdRef.current = next.id;
    activeMessageFingerprintRef.current = fingerprintReplyMessage(next.lastCommunication);
    activeReplyContextBaseRef.current = "";
    customerContextVersionRef.current += 1;
    analysisRequestSequenceRef.current += 1;
    setCustomerId(next.id);
    setCommunication(next.lastCommunication);
    setAnalysis(null);
    setReplyMode("standard");
    setReplyDrafts({});
    setActiveReplyContextBase("");
    setManualReply("");
    setReplyDirty(false);
    setRegenerateConfirmed(false);
    setSelectedMaterialIds([]);
    setFollowUpAt(next.nextFollowUpAt?.slice(0, 10) ?? "");
    setFollowUpStatus("待记录");
    setNotice("");
    setError("");
    setBusy(false);
  }

  function updateCommunication(value: string) {
    const nextFingerprint = fingerprintReplyMessage(value);
    if (nextFingerprint !== activeMessageFingerprintRef.current) {
      activeMessageFingerprintRef.current = nextFingerprint;
      activeReplyContextBaseRef.current = "";
      analysisRequestSequenceRef.current += 1;
      setAnalysis(null);
      setReplyDrafts({});
      setActiveReplyContextBase("");
      setManualReply("");
      setReplyDirty(false);
      setRegenerateConfirmed(false);
      setSelectedMaterialIds([]);
      setNotice("");
      setError("");
      setBusy(false);
    }
    setCommunication(value);
  }

  function selectCustomer(id: string) {
    const next = state.customers.find(item => item.id === id);
    if (next) {
      resetForCustomer(next);
      syncCustomerToUrl(next.id);
    }
  }

  async function selectPack(id: string) {
    const requestSequence = packRequestSequenceRef.current + 1;
    packRequestSequenceRef.current = requestSequence;
    const requestIsCurrent = () => packRequestSequenceRef.current === requestSequence;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/state?businessPackId=${encodeURIComponent(id)}`, { cache: "no-store" });
      const next: BattleState = await response.json();
      if (!requestIsCurrent()) return;
      if (!response.ok) throw new Error("BusinessPack 加载失败");
      setState(next);
      setPackId(next.currentBusinessPack.id);
      activeBusinessPackIdRef.current = next.currentBusinessPack.id;
      if (next.customers[0]) resetForCustomer(next.customers[0]);
    } catch (reason) {
      if (requestIsCurrent()) {
        activeBusinessPackIdRef.current = packId;
        setError(reason instanceof Error ? reason.message : "BusinessPack 加载失败");
      }
    } finally {
      if (requestIsCurrent()) setBusy(false);
    }
  }

  async function analyze() {
    if (!customer || !communication.trim()) return;
    if (analysis && replyDirty && !regenerateConfirmed) {
      setRegenerateConfirmed(true);
      setNotice("当前回复含人工修改。再次点击“重新生成并覆盖人工修改”才会覆盖；跟进日期不会改变。");
      return;
    }
    const requestCustomerId = customer.id;
    const requestBusinessPackId = packId;
    const requestCommunication = communication;
    const requestMessageFingerprint = fingerprintReplyMessage(requestCommunication);
    const requestSequence = analysisRequestSequenceRef.current + 1;
    analysisRequestSequenceRef.current = requestSequence;
    activeMessageFingerprintRef.current = requestMessageFingerprint;
    const requestIsCurrent = () => analysisRequestSequenceRef.current === requestSequence
      && activeBusinessPackIdRef.current === requestBusinessPackId
      && activeCustomerIdRef.current === requestCustomerId
      && activeMessageFingerprintRef.current === requestMessageFingerprint;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/battle/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enterpriseId: state.enterprise.id, businessPackId: requestBusinessPackId, customerId: requestCustomerId, channel, conversationContext: requestCommunication, communication: requestCommunication })
      });
      const payload = await response.json();
      if (!requestIsCurrent()) return;
      if (!response.ok) throw new Error(payload.error || "参谋分析失败");
      const nextAnalysis: AdvisorAnalysis = payload.analysis;
      if (nextAnalysis.grounding?.businessPackId !== requestBusinessPackId || nextAnalysis.grounding?.customerId !== requestCustomerId || normalizeReplyMessage(nextAnalysis.summary) !== normalizeReplyMessage(requestCommunication)) {
        throw new Error("分析与回复客户上下文不一致");
      }
      const nextReplyContextBase = createReplyContextBase(requestBusinessPackId, requestCustomerId, requestMessageFingerprint, requestSequence);
      activeReplyContextBaseRef.current = nextReplyContextBase;
      setAnalysis(nextAnalysis);
      setReplyDrafts(Object.fromEntries(modes.map(item => [createReplyContextKey(nextReplyContextBase, item.id), nextAnalysis.replies[item.id]])));
      setActiveReplyContextBase(nextReplyContextBase);
      setReplyMode("standard");
      setManualReply(nextAnalysis.replies.standard);
      setReplyDirty(false);
      setRegenerateConfirmed(false);
      setSelectedMaterialIds([]);
      setModule("reply");
      setNotice("参谋分析完成，三档回复、资料和跟进建议已绑定当前客户。");
    } catch (reason) {
      if (requestIsCurrent()) {
        activeReplyContextBaseRef.current = "";
        setAnalysis(null);
        setReplyDrafts({});
        setActiveReplyContextBase("");
        setManualReply("");
        setReplyDirty(false);
        setError(reason instanceof Error ? reason.message : "参谋分析失败");
      }
    } finally {
      if (requestIsCurrent()) setBusy(false);
    }
  }

  function chooseReplyMode(mode: ReplyMode) {
    const contextBase = activeReplyContextBaseRef.current;
    if (!contextBase || contextBase !== activeReplyContextBase) {
      setReplyMode(mode);
      setManualReply("");
      return;
    }
    setReplyDrafts(previous => ({ ...previous, [createReplyContextKey(contextBase, replyMode)]: manualReply }));
    setReplyMode(mode);
    setManualReply(replyDrafts[createReplyContextKey(contextBase, mode)] || "");
  }

  function updateManualReply(value: string) {
    setManualReply(value);
    const contextBase = activeReplyContextBaseRef.current;
    if (contextBase && contextBase === activeReplyContextBase) {
      setReplyDrafts(previous => ({ ...previous, [createReplyContextKey(contextBase, replyMode)]: value }));
    }
    setReplyDirty(true);
    setRegenerateConfirmed(false);
  }

  async function copyReply() {
    try {
      await navigator.clipboard.writeText(manualReply);
      setNotice("已复制人工编辑后的回复。仍需销售回到企业微信手动发送。");
    } catch {
      setError("剪贴板不可用，请手动选中文本复制。");
    }
  }

  async function prepareDraft() {
    if (!customer || !manualReply.trim() || !replyContextValid) return;
    const requestCustomerId = customer.id;
    const requestBusinessPackId = packId;
    const requestContextVersion = customerContextVersionRef.current;
    const requestMessageFingerprint = activeMessageFingerprintRef.current;
    const requestReplyContextBase = activeReplyContextBaseRef.current;
    const requestIsCurrent = () => customerContextVersionRef.current === requestContextVersion
      && activeBusinessPackIdRef.current === requestBusinessPackId
      && activeCustomerIdRef.current === requestCustomerId
      && activeMessageFingerprintRef.current === requestMessageFingerprint
      && activeReplyContextBaseRef.current === requestReplyContextBase;
    setError("");
    try {
      const response = await fetch("/api/channel/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enterpriseId: state.enterprise.id, businessPackId: requestBusinessPackId, customerId: requestCustomerId, channel, conversationContext: communication, content: manualReply })
      });
      const payload = await response.json();
      if (!requestIsCurrent()) return;
      if (!response.ok) throw new Error(payload.error || "草稿准备失败");
      if (payload.customerId !== requestCustomerId || payload.businessPackId !== requestBusinessPackId) throw new Error("草稿客户上下文不一致");
      setNotice("企业微信草稿承接已完成本地准备，automaticSendEnabled=false，未向客户发送。");
    } catch (reason) {
      if (requestIsCurrent()) setError(reason instanceof Error ? reason.message : "草稿准备失败");
    }
  }

  async function saveRecord() {
    if (!customer || !manualReply.trim() || !replyContextValid) return;
    const requestCustomerId = customer.id;
    const requestBusinessPackId = packId;
    const requestContextVersion = customerContextVersionRef.current;
    const requestIsCurrent = () => customerContextVersionRef.current === requestContextVersion && activeCustomerIdRef.current === requestCustomerId;
    const requestCommunication = communication;
    setBusy(true);
    setError("");
    try {
      const selected = selectedMaterialIds;
      const nextAction = analysis?.recommendedAction || customer.nextAction;
      const confirmedFollowUpAt = followUpInputRef.current?.value || followUpAt;
      const response = await fetch("/api/battle/record", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enterpriseId: state.enterprise.id,
          businessPackId: requestBusinessPackId,
          customerId: requestCustomerId,
          channel,
          conversationContext: requestCommunication,
          originalCommunication: requestCommunication,
          finalReply: manualReply,
          arsenalIds: selected,
          actionTaken: `人工编辑${modes.find(item => item.id === replyMode)?.label || "标准"}回复，资料${selected.length}项，状态：${followUpStatus}`,
          nextAction,
          followUpAt: confirmedFollowUpAt ? `${confirmedFollowUpAt}T09:00:00.000Z` : customer.nextFollowUpAt
        })
      });
      const payload = await response.json();
      if (!requestIsCurrent()) return;
      if (!response.ok) throw new Error(payload.error || "作战记录保存失败");
      if (payload.record?.customerId !== requestCustomerId || payload.record?.businessPackId !== requestBusinessPackId) throw new Error("作战记录客户上下文不一致");
      setState(previous => ({
        ...previous,
        records: [payload.record, ...previous.records],
        customers: previous.customers.map(item => item.id === requestCustomerId ? { ...item, lastCommunication: requestCommunication, nextAction: payload.record.nextAction, nextFollowUpAt: payload.record.followUpAt } : item)
      }));
      setModule("record");
      setFollowUpStatus("已记录");
      setFollowUpAt(payload.record.followUpAt?.slice(0, 10) ?? "");
      setNotice("作战记录、跟进状态和客户沙盘已同步保存。");
    } catch (reason) {
      if (requestIsCurrent()) setError(reason instanceof Error ? reason.message : "作战记录保存失败");
    } finally {
      if (requestIsCurrent()) setBusy(false);
    }
  }

  function toggleMaterial(id: string) {
    setSelectedMaterialIds(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id]);
  }

  function renderCustomerContextNav(hideIdentity = false) {
    return <nav className="customer-context-nav" aria-label="客户作战模块导航" data-current-customer-id={customer?.id || ""}>
      {!hideIdentity ? <div className="customer-context-identity"><small>当前客户</small><strong>{customer?.name}</strong><span>{customer?.id}</span></div> : null}
      <a aria-current={pathname === "/wecom-sidebar/advisor" ? "page" : undefined} href={hrefWithCustomer("/wecom-sidebar/advisor")}>参谋部</a>
      <a aria-current={pathname === "/wecom-sidebar/customer-sandbox" ? "page" : undefined} href={hrefWithCustomer("/wecom-sidebar/customer-sandbox")}>客户沙盘</a>
      <a aria-current={pathname === "/wecom-sidebar/arsenal" ? "page" : undefined} href={hrefWithCustomer("/wecom-sidebar/arsenal")}>武器库</a>
      <a aria-current={pathname === "/wecom-sidebar/action-log" ? "page" : undefined} href={hrefWithCustomer("/wecom-sidebar/action-log")}>作战记录</a>
    </nav>;
  }

  if (explicitInvalidCustomer) {
    return <main className="shell"><section className="empty-state" data-testid="invalid-customer-context"><h1>当前客户不存在或不可访问</h1><p>URL 中的 customerId 不属于当前 BusinessPack，系统不会自动切换到其他客户。请返回客户列表或使用有效客户链接。</p></section></main>;
  }

  if (!customer) {
    return <main className="shell"><section className="empty-state"><h1>当前业务包暂无客户</h1><p>请先选择已有 BusinessPack 或由管理员完成本地数据装载。</p></section></main>;
  }

  if (actionLogFocus) {
    return <main className="shell action-log-focus-shell" data-business-pack-id={packId} data-channel={channel}>
      <header className="golden-header action-log-focus-header">
        <div>
          <p className="eyebrow">MarketClaw 作战记录</p>
          <h1>知道上次做到哪，今天就从这里继续</h1>
          <p>这里只记录人工确认后的业务动作；AI 建议会被标成待执行，不会冒充已经发生的客户事实。</p>
        </div>
      </header>

      {channel === "wecom" ? <WeComChannelAdapter onCustomer={selectCustomer} /> : null}
      {renderCustomerContextNav()}

      <section className="action-log-main">
        <section className="work-section action-log-customer">
          <div className="section-heading"><small>客户</small><h2>{customer.name}</h2></div>
          <label>切换客户<select value={customer.id} onChange={event => selectCustomer(event.target.value)}>{state.customers.map(item => <option key={item.id} value={item.id}>{item.name} / {item.contact}</option>)}</select></label>
          <div className="action-log-customer-meta">
            <span>{customer.contact}</span>
            <span>{customerStageDecision(customer)}</span>
            <span>{customer.coreNeed}</span>
          </div>
        </section>

        <section className="work-section action-log-todo-card">
          <div className="section-heading"><small>A / 当前待办</small><h2>接下来需要处理什么</h2></div>
          {actionLogTodoItems.length ? <ol className="action-log-todo-list">
            {actionLogTodoItems.map(item => <li key={item}><span>待执行</span>{item}</li>)}
          </ol> : <p className="empty-hint">暂无明确待办。建议先回到参谋部确认下一次沟通动作，人工确认后再进入记录。</p>}
        </section>

        <section className="work-section action-log-resume-card">
          <div className="section-heading"><small>B / 下一次从这里继续</small><h2>断点续接</h2></div>
          <p>{actionLogResume}</p>
        </section>

        <section className="work-section action-log-history-card">
          <div className="section-heading"><small>C / 最近作战记录</small><h2>{customerRecords.length ? "按时间倒序" : "暂无历史记录"}</h2></div>
          {customerRecords.length ? <div className="action-log-record-list">
            {customerRecords.map(record => {
              const materials = actionLogMaterials(record, state.arsenal);
              return <article key={record.id} className="action-log-record-card">
                <div className="record-card-head">
                  <strong>{formatSandboxDate(record.createdAt)}</strong>
                  <span>已发生</span>
                </div>
                <div className="record-card-body">
                  <section>
                    <small>做了什么</small>
                    <p>{actionLogDoneAction(record, state.arsenal)}</p>
                    {materials.length ? <div className="record-materials">{materials.map(item => <a key={item.id} href={hrefWithCustomer("/wecom-sidebar/arsenal")}>{cleanWeaponTitle(item.title)}</a>)}</div> : null}
                  </section>
                  <section>
                    <small>客户反馈</small>
                    <p>{actionLogCustomerFeedback(record)}</p>
                  </section>
                  <section>
                    <small>当前结果</small>
                    <p>{actionLogResult(record)}</p>
                  </section>
                  <section className="record-next-section">
                    <small>下一步 / 待执行</small>
                    <p>{record.nextAction || "待人工确认下一步。"}</p>
                    <span>{record.followUpAt ? `${formatSandboxDate(record.followUpAt)} 跟进` : "时间待安排"}</span>
                  </section>
                </div>
              </article>;
            })}
          </div> : <p className="empty-hint">还没有人工确认后的业务动作。参谋部生成回复不等于已执行，只有人工发送并保存后才会进入这里。</p>}
        </section>

        <section className="work-section action-log-boundary-card">
          <div className="section-heading"><small>安全边界</small><h2>建议不是事实</h2></div>
          <p><strong>已发生：</strong>人工确认后保存的沟通、资料或跟进行为。</p>
          <p><strong>待执行：</strong>AI 或销售规划出的下一步，不会自动标记为已联系、已发送或客户已反馈。</p>
        </section>
      </section>
    </main>;
  }

  if (customerSandboxFocus) {
    return <main className="shell customer-sandbox-focus-shell" data-business-pack-id={packId} data-channel={channel}>
      <header className="golden-header customer-sandbox-focus-header">
        <div>
          <p className="eyebrow">MarketClaw 客户沙盘</p>
          <h1>先看客户卡在哪里，再决定下一步怎么推进</h1>
          <p>这页不做 CRM 大表单，只把客户、状态、卡点、成交可能性和下一步动作收拢到一条销售作战线。</p>
        </div>
      </header>

      {channel === "wecom" ? <WeComChannelAdapter onCustomer={selectCustomer} /> : null}
      {renderCustomerContextNav()}

      <section className="customer-sandbox-main">
        <section className="work-section sandbox-customer-overview">
          <div className="section-heading"><small>A / 客户概况</small><h2>{customer.name}</h2></div>
          <label>切换客户<select value={customer.id} onChange={event => selectCustomer(event.target.value)}>{state.customers.map(item => <option key={item.id} value={item.id}>{item.name} / {item.contact}</option>)}</select></label>
          <div className="sandbox-overview-grid">
            <article><small>联系人</small><strong>{customer.contact}</strong></article>
            <article><small>客户类型</small><strong>{customer.enterprise}</strong></article>
            <article><small>最近沟通</small><strong>{formatSandboxDate(latestRecord?.createdAt || customer.nextFollowUpAt)}</strong></article>
          </div>
        </section>

        <section className="work-section sandbox-status-card">
          <div className="section-heading"><small>B / 当前状态</small><h2>现在推进到哪一步？</h2></div>
          <div className="sandbox-status-grid">
            <article>
              <small>当前阶段</small>
              <strong>{customerStageDecision(customer)}</strong>
              <span>{stageLabels[customer.stage]}</span>
            </article>
            <article>
              <small>当前热度 / 意向</small>
              <strong>{sandboxIntent}</strong>
              <span>{customer.coreNeed}</span>
            </article>
          </div>
        </section>

        <section className="work-section sandbox-judgement-card">
          <div className="section-heading"><small>C / 核心判断</small><h2>客户为什么还没往前走？</h2></div>
          <div className="sandbox-judgement-list">
            <article><small>客户真正关心</small><p>{customerPrimaryConcern(customer)}</p></article>
            <article><small>当前最大卡点</small><p>{customer.obstacle}</p></article>
            <article><small>当前风险</small><p>{customer.risk}</p></article>
          </div>
        </section>

        <section className="work-section sandbox-possibility-card">
          <div className="section-heading"><small>D / 成交可能性</small><h2>{sandboxDeal?.level}</h2></div>
          <p>{sandboxDeal?.reason}</p>
        </section>

        <section className="work-section sandbox-next-card">
          <div className="section-heading"><small>E / 建议下一步</small><h2>销售现在具体做什么</h2></div>
          <ol className="sandbox-action-list">
            {sandboxActions.map(action => <li key={action}>{action}</li>)}
          </ol>
        </section>

        {sandboxWeapons.length ? <section className="work-section sandbox-weapons-card">
          <div className="section-heading"><small>F / 推荐武器</small><h2>需要资料时，用同一套武器库</h2></div>
          <div className="sandbox-weapon-list">
            {sandboxWeapons.map(item => <article key={item.id}>
              <small>{weaponScenario(item)}</small>
              <strong>{cleanWeaponTitle(item.title)}</strong>
              <p>{weaponUseCase(item)}</p>
              <a className="link-action" href={hrefWithCustomer("/wecom-sidebar/arsenal")}>去武器库查看 / 使用</a>
            </article>)}
          </div>
        </section> : null}

        <section className="work-section sandbox-record-card">
          <div className="section-heading"><small>G / 最近动作</small><h2>最近发生过什么</h2></div>
          {customerRecords.length ? <div className="sandbox-record-list">
            {customerRecords.slice(0, 3).map(record => <article key={record.id}>
              <small>{formatSandboxDate(record.createdAt)}</small>
              <p>{record.actionTaken || recordSummary(record)}</p>
              <span>下一步：{record.nextAction}</span>
            </article>)}
          </div> : <p className="empty-hint">暂无作战记录。完整历史仍在作战记录模块，这里只保留最近关键动作。</p>}
        </section>
      </section>
    </main>;
  }

  if (arsenalFocus) {
    return <main className="shell arsenal-focus-shell" data-business-pack-id={packId} data-channel={channel}>
      <header className="golden-header arsenal-focus-header">
        <div>
          <p className="eyebrow">MarketClaw 武器库</p>
          <h1>客户问题来了，马上找能推进成交的武器</h1>
          <p>按客户问题和销售场景找：先看什么时候用、解决什么问题，再人工确认用于客户沟通。</p>
        </div>
      </header>

      {renderCustomerContextNav()}

      <section className="arsenal-focus-main">
        <section className="work-section arsenal-search-section">
          <div className="section-heading"><small>1 / 找武器</small><h2>客户现在卡在什么问题？</h2></div>
          <input
            value={arsenalQuery}
            onChange={event => setArsenalQuery(event.target.value)}
            placeholder="搜产品、客户问题、异议、场景、关键词，例如：价格贵 / 品质 / 交付 / 急单 / 案例 / 客户不信任"
            aria-label="搜索武器库资料"
          />
          <div className="arsenal-quick-searches" aria-label="常见客户问题">
            {["价格贵", "品质", "交付", "急单", "案例", "客户不信任", "补单"].map(item => <button key={item} type="button" onClick={() => setArsenalQuery(item)}>{item}</button>)}
          </div>
        </section>

        <section className="work-section arsenal-scenario-section">
          <div className="section-heading"><small>2 / 按场景找</small><h2>销售场景，不是文件类型</h2></div>
          <div className="arsenal-scenario-tabs" aria-label="销售场景分类">
            {arsenalScenarios.map(item => <button key={item} type="button" className={arsenalScenario === item ? "active" : ""} onClick={() => setArsenalScenario(item)}>{item}</button>)}
          </div>
        </section>

        <section className="work-section arsenal-result-section">
          <div className="section-heading"><small>3 / 武器卡片</small><h2>{arsenalWeapons.length ? `找到 ${arsenalWeapons.length} 个可用武器` : "没有匹配武器"}</h2></div>
          {arsenalWeapons.length ? <div className="weapon-list">
            {arsenalWeapons.map(({ item, scenario, displayName, useMoment, problemSolved, howToUse, problemKeywords }) => {
              const expanded = expandedArsenalId === item.id;
              const alreadyUsed = usedArsenalIds.has(item.id);
              return <article key={item.id} className="weapon-card">
                <div className="weapon-card-main">
                  <div className="weapon-card-tags">
                    <small>{scenario}</small>
                    {alreadyUsed ? <small className="record-linked">作战记录关联</small> : null}
                  </div>
                  <h3>{displayName}</h3>
                  <p>{useMoment}</p>
                  <span>解决：{problemSolved}</span>
                  <div className="weapon-keywords">{problemKeywords.map(keyword => <em key={keyword}>{keyword}</em>)}</div>
                </div>
                {expanded ? <div className="weapon-detail">
                  <strong>这份资料怎么用</strong>
                  <p><b>这是什么：</b>{displayName}</p>
                  <p><b>什么时候用：</b>{useMoment}</p>
                  <p><b>解决客户什么问题：</b>{problemSolved}</p>
                  <p><b>应该怎么用：</b>{howToUse}</p>
                  <small>原始资料名：{item.title}</small>
                </div> : null}
                <div className="weapon-actions">
                  <button className="secondary-action" type="button" onClick={() => setExpandedArsenalId(expanded ? "" : item.id)}>{expanded ? "收起详情" : "查看资料"}</button>
                  <button className="primary-action" type="button" onClick={() => {
                    setSelectedMaterialIds(previous => previous.includes(item.id) ? previous : [...previous, item.id]);
                    setNotice(`已标记“${displayName}”用于客户沟通。这里只做人工使用准备，不会自动发送给客户。`);
                  }}>用于客户沟通</button>
                </div>
              </article>;
            })}
          </div> : <p className="empty-hint">换个客户问题或场景试试，例如“价格贵”“品质”“交付”“急单”“案例”“客户不信任”。</p>}
        </section>

        <section className="work-section arsenal-bridge-section">
          <div className="section-heading"><small>4 / 模块衔接</small><h2>同一套 ArsenalItem</h2></div>
          <p>参谋部推荐资料、客户沙盘推荐武器、作战记录的 arsenalIds 都指向当前 BusinessPack 的 ArsenalItem；在这里找到同一份武器后，销售仍需人工确认再使用。</p>
          {selectedMaterialIds.length ? <small>本次已标记 {selectedMaterialIds.length} 份资料可用。</small> : <small>还没有标记使用资料。</small>}
        </section>

        {notice ? <div className="state-message success">{notice}</div> : null}
        {error ? <div className="state-message error">{error}</div> : null}
      </section>
    </main>;
  }

  if (advisorFocus) {
    const intentSummary = analysis?.detectedIntents?.length
      ? analysis.detectedIntents.map(item => item === "pilot_start" && analysis.semanticSignals?.pilotScope ? `从${analysis.semanticSignals.pilotScope}小范围开始` : intentLabels[item]).join(" / ")
      : "待分析";
    return <main className="shell advisor-focus-shell" data-business-pack-id={packId} data-channel={channel}>
      <header className="golden-header advisor-focus-header">
        <div>
          <p className="eyebrow">MarketClaw 参谋部</p>
          <h1>先判断，再回复，再推进</h1>
          <p>销售只需要围绕当前客户内容，确认推荐回复和下一步动作；系统不会自动发送客户消息。</p>
        </div>
      </header>

      {channel === "wecom" ? <WeComChannelAdapter onCustomer={selectCustomer} /> : null}
      {renderCustomerContextNav(true)}

      <section className="advisor-focus-main">
        <section className="advisor-customer-summary" data-testid="current-customer-pin" data-current-customer-id={customer.id}>
          <div className="advisor-summary-primary">
            <div className="advisor-summary-identity"><small>当前客户</small><strong>{customer.name}</strong><span>{customer.contact}</span></div>
            <label className="advisor-customer-switch"><span>切换客户</span><select value={customer.id} onChange={event => selectCustomer(event.target.value)}>{state.customers.map(item => <option key={item.id} value={item.id}>{item.name} / {item.contact}</option>)}</select></label>
          </div>
          <div className="advisor-summary-secondary">
            <span><small>阶段</small><strong>{stageLabels[customer.stage]}</strong></span>
            <span className="advisor-summary-focus"><small>核心问题</small><strong>{customer.coreNeed}</strong></span>
            <span className="advisor-summary-obstacle"><small>主要阻碍</small><strong>{customer.obstacle}</strong></span>
            <details><summary>查看完整风险</summary><p><b>主要阻碍：</b>{customer.obstacle}</p><p><b>风险：</b>{customer.risk}</p></details>
          </div>
        </section>

        <div className="advisor-workspace">
          <div className="advisor-primary-column">
            <section className="work-section reply-section advisor-focus-reply" data-reply-context-key={replyContextValid ? createReplyContextKey(activeReplyContextBase, replyMode) : ""} data-reply-context-valid={replyContextValid ? "true" : "false"}>
              <div className="section-heading"><small>A / 推荐回复</small><h2>人工确认后再发送</h2></div>
              <div className="advisor-question-block">
                <div className="advisor-question-label"><strong>客户刚刚说了什么</strong><span>先确认本轮问题，再生成建议。</span></div>
                <textarea className="question-input" value={communication} onChange={event => updateCommunication(event.target.value)} aria-label="客户问题或沟通内容" />
                <div className="advisor-generate-row"><span>生成后可切换三档并人工编辑。</span><button className="primary-action" disabled={busy || !communication.trim()} onClick={() => void analyze()} type="button">{regenerateConfirmed ? "重新生成并覆盖人工修改" : "生成 AI 判断和推荐回复"}</button></div>
              </div>
              <div className="reply-switcher" aria-label="回复长度">{modes.map(item => <button type="button" key={item.id} className={replyMode === item.id ? "active" : ""} aria-pressed={replyMode === item.id} disabled={!replyContextValid} onClick={() => chooseReplyMode(item.id)}>{item.label}<small>{item.hint}</small></button>)}</div>
              <textarea className="reply-editor advisor-focus-reply-editor" value={manualReply} onChange={event => updateManualReply(event.target.value)} placeholder="生成后只显示当前所选档位的客户回复，可直接人工编辑。" aria-label="人工编辑回复" />
              <div className="advisor-reply-footer"><p className="operation-order">推荐回复仅面向客户，不含销售内部判断；复制、草稿承接和发送均需人工确认。</p><div className="action-row">
                <button className="secondary-action" disabled={!replyContextValid || !manualReply.trim()} onClick={() => void prepareDraft()} type="button">准备企业微信草稿</button>
                <button className="secondary-action" disabled={!replyContextValid || !manualReply.trim()} onClick={() => void copyReply()} type="button">复制回复</button>
              </div></div>
            </section>

            <section className="work-section advisor-focus-judgement">
              <div className="section-heading"><small>B / 当前判断</small><h2>{analysis ? "销售接下来怎么推进" : "等待 AI 判断"}</h2></div>
              {analysis ? <div className="analysis-grid compact-analysis">
                <article><small>客户意图</small><p>{intentSummary}</p></article>
                <article><small>当前状态</small><p>{customerStateLabel(analysis.customerState)}</p></article>
                <article><small>核心顾虑</small><p>{analysis.realNeed}</p></article>
                <article><small>沟通策略</small><p>{analysis.strategy}</p></article>
                <article className="advisor-next-action"><small>下一步动作</small><p>{analysis.recommendedAction}</p></article>
              </div> : <p className="empty-hint">生成后仅展示客户意图、状态、顾虑、沟通策略和下一步动作。</p>}
              <div className="advisor-record-row"><span>确认人工发送后，再把本次动作写入作战记录。</span><button className="secondary-action advisor-save-action" disabled={!replyContextValid || !manualReply.trim()} onClick={() => void saveRecord()} type="button">人工发送后，保存作战记录</button></div>
            </section>
          </div>

          <aside className="advisor-recommendation-column" aria-label="推荐资料">
            <section className="work-section advisor-focus-material">
              <div className="section-heading"><small>C / 推荐资料</small><h2>最适合当前问题的 3 份</h2></div>
              {analysis && recommendedMaterials.length ? <div className="material-list compact-material-list">{recommendedMaterials.slice(0, 3).map(item => <article key={item.id} className={selectedMaterialIds.includes(item.id) ? "selected" : ""}>
                <div className="advisor-material-meta"><span>{materialCategoryLabel(item.category)}</span><em>{materialFit(item, customer, analysis)}</em></div>
                <strong className="advisor-material-name">{item.title}</strong>
                <p className="advisor-material-use">{arsenalUseMoment(item)}</p>
                <details className="advisor-material-reason"><summary>为什么推荐</summary><p>{item.description}</p><small>{item.script}</small></details>
                <button className="link-action" type="button" onClick={() => toggleMaterial(item.id)}>{selectedMaterialIds.includes(item.id) ? "已加入本次记录" : "＋ 加入"}</button>
              </article>)}</div> : <p className="empty-hint">完成当前问题分析后，这里只显示最适合推进的 3 份资料。</p>}
            </section>
          </aside>
        </div>

        {busy ? <div className="state-message loading">正在处理当前客户内容。</div> : null}
        {error ? <div className="state-message error">{error}</div> : null}
        {notice ? <div className="state-message success">{notice}</div> : null}
      </section>
    </main>;
  }

  return <main className={`shell cnas-golden-workbench ${channel === "wecom" ? "wecom-workbench" : "web-workbench"}`} data-business-pack-id={packId} data-channel={channel}>
    <header className="golden-header">
      <div>
        <p className="eyebrow">CNAS销售助手 / 当前客户连续作战</p>
        <h1>{channel === "wecom" ? "企业微信侧边栏作战台" : "MarketClaw 客户作战台"}</h1>
        <p>同一客户上下文内完成问题判断、三档回复、资料推荐、跟进和作战记录。</p>
      </div>
      <div className="header-meta">
        <strong>{customer.name}</strong>
        <span>{customer.contact} / {customerStageText(customer)}</span>
        <small>{state.enterprise.name} / {state.currentBusinessPack.name}</small>
      </div>
    </header>

    {channel === "wecom" ? <WeComChannelAdapter onCustomer={selectCustomer} /> : null}

    <section className="customer-pin" data-testid="current-customer-pin">
      <div><small>当前客户</small><strong>{customer.name}</strong><span>{customer.contact}</span></div>
      <div><small>阶段与关注点</small><strong>{stageLabels[customer.stage]}</strong><span>{customer.coreNeed}</span></div>
      <div><small>主要阻碍</small><strong>{customer.obstacle}</strong><span>{customer.risk}</span></div>
    </section>

    <div className="golden-layout">
      <aside className="golden-sidebar">
        <label>业务包<select value={packId} onChange={event => void selectPack(event.target.value)}>{state.businessPacks.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>客户<select value={customer.id} onChange={event => selectCustomer(event.target.value)}>{state.customers.map(item => <option key={item.id} value={item.id}>{item.name} / {item.contact}</option>)}</select></label>
        <nav className="module-nav" aria-label="作战模块">{modules.map(item => <button key={item.id} className={module === item.id ? "active" : ""} onClick={() => setModule(item.id)} type="button">{item.label}</button>)}</nav>
        <section className="safety-card">
          <strong>人工发送边界</strong>
          <p>系统只准备回复草稿和资料建议，automaticSendEnabled=false。销售必须人工确认后再发送。</p>
        </section>
      </aside>

      <section className="golden-main">
        {busy ? <div className="state-message loading">正在处理当前客户作战上下文。</div> : null}
        {error ? <div className="state-message error">{error}</div> : null}
        {notice ? <div className="state-message success">{notice}</div> : null}

        <section className="work-section advisor-section" data-module="advisor">
          <div className="section-heading"><small>01 / 当前问题</small><h2>客户问题输入与上下文判断</h2></div>
          <div className="context-grid">
            <article><small>客户基础资料</small><p>{customer.enterprise} / {customer.contact}</p><p>{customer.opportunity}</p></article>
            <article><small>历史沟通摘要</small><p>{customer.lastCommunication}</p></article>
            <article><small>决策关系</small><p>{customer.stakeholderRead}</p></article>
          </div>
          <textarea className="question-input" value={communication} onChange={event => updateCommunication(event.target.value)} aria-label="客户问题或沟通内容" />
          <button className="primary-action" disabled={busy || !communication.trim()} onClick={() => void analyze()} type="button">{regenerateConfirmed ? "重新生成并覆盖人工修改" : "生成参谋分析与三档回复"}</button>
        </section>

        <section className="work-section analysis-section" data-module="analysis">
          <div className="section-heading"><small>02 / 参谋分析</small><h2>意图、风险、策略、下一步</h2></div>
          {analysis ? <div className="analysis-grid">
            <article><small>客户当前关注</small><p>{analysis.detectedIntents?.length ? analysis.detectedIntents.map(item => item === "pilot_start" && analysis.semanticSignals?.pilotScope ? `是否可以从${analysis.semanticSignals.pilotScope}小范围开始` : intentLabels[item]).join(" / ") : "当前没有识别到明确推进信号，建议结合最近沟通人工确认"}</p></article>
            <article><small>当前客户状态</small><p>{analysis.customerState}</p></article>
            <article><small>客户真实关注点</small><p>{analysis.realNeed}</p></article>
            <article><small>客户可能顾虑</small><p>{analysis.possibility}</p></article>
            <article><small>沟通策略</small><p>{analysis.strategy}</p></article>
            <article><small>风险判断</small><ul>{analysis.risks.map(item => <li key={item}>{item}</li>)}</ul></article>
            <article><small>下一步行动</small><p>{analysis.recommendedAction}</p></article>
          </div> : <p className="empty-hint">输入或选择客户问题后，参谋分析会在这里展开，并同步驱动回复、资料和跟进。</p>}
        </section>

        <section className="work-section reply-section" data-module="reply" data-reply-context-key={replyContextValid ? createReplyContextKey(activeReplyContextBase, replyMode) : ""} data-reply-context-valid={replyContextValid ? "true" : "false"}>
          <div className="section-heading"><small>03 / 三档回复</small><h2>切换、编辑、复制和草稿承接</h2></div>
          <div className="reply-switcher">{modes.map(item => <button type="button" key={item.id} className={replyMode === item.id ? "active" : ""} disabled={!replyContextValid} onClick={() => chooseReplyMode(item.id)}>{item.label}<small>{item.hint}</small></button>)}</div>
          <textarea className="reply-editor" value={manualReply} onChange={event => updateManualReply(event.target.value)} placeholder="分析完成后在这里人工编辑回复。切换三档不会丢失当前编辑。" aria-label="人工编辑回复" />
          <p className="operation-order"><strong>推荐顺序：</strong>1. 确认回复并复制或承接草稿 → 2. 回到企业微信人工发送 → 3. 确认已发送后保存作战记录。</p>
          <div className="action-row">
            <button className="secondary-action" disabled={!replyContextValid || !manualReply.trim()} onClick={() => void prepareDraft()} type="button">1. 企业微信草稿承接</button>
            <button className="secondary-action" disabled={!replyContextValid || !manualReply.trim()} onClick={() => void copyReply()} type="button">1. 一键复制回复</button>
            <button className="primary-action" disabled={!replyContextValid || !manualReply.trim()} onClick={() => void saveRecord()} type="button">3. 确认人工发送后保存作战记录</button>
          </div>
        </section>

        <section className="work-section material-section" data-module="arsenal">
          <div className="section-heading"><small>04 / 资料推荐</small><h2>匹配当前客户的资料和话术</h2></div>
          <div className="material-list">{recommendedMaterials.map(item => <article key={item.id} className={selectedMaterialIds.includes(item.id) ? "selected" : ""}>
            <div className="material-title"><strong>{item.title}</strong><span>{materialFit(item, customer, analysis)}</span></div>
            <p><b>类型：</b>{item.category}</p>
            <p><b>推荐原因：</b>{item.description}</p>
            <p><b>客户匹配点：</b>{customer.coreNeed} / {customer.obstacle}</p>
            <small>{item.script}</small>
            <button className="link-action" type="button" onClick={() => toggleMaterial(item.id)}>{selectedMaterialIds.includes(item.id) ? "已加入本次记录" : "加入本次记录"}</button>
          </article>)}</div>
        </section>

        <section className="work-section followup-section" data-module="followup">
          <div className="section-heading"><small>05 / 跟进建议</small><h2>动作、时间、目标和状态</h2></div>
          <div className="followup-grid">
            <article><small>建议动作</small><p>{analysis?.recommendedAction || customer.nextAction}</p></article>
            <article><small>跟进目标</small><p>确认{customer.obstacle}，推进{customer.coreNeed}。</p></article>
            <article><small>风险提醒</small><p>{customer.risk}</p></article>
            <label>跟进时间<input key={`${packId}:${customer.id}`} ref={followUpInputRef} type="date" defaultValue={followUpAt} onInput={event => setFollowUpAt(event.currentTarget.value)} onChange={event => setFollowUpAt(event.target.value)} /></label>
            <label>当前状态<select value={followUpStatus} onChange={event => setFollowUpStatus(event.target.value)}><option>待记录</option><option>已记录</option><option>需补资料</option><option>需人工复核</option></select></label>
          </div>
        </section>

        <section className="work-section record-section" data-module="record">
          <div className="section-heading"><small>06 / 作战记录</small><h2>历史动作和本次闭环</h2></div>
          <div className="record-list">{customerRecords.map(item => <article key={item.id}>
            <small>{item.createdAt} / {item.operator}</small>
            <p>{recordSummary(item)}</p>
            <span>{item.nextAction} / {item.followUpAt || "待安排"}</span>
          </article>)}
          {!customerRecords.length ? <p className="empty-hint">暂无历史作战记录。保存本次人工编辑回复后，会生成包含资料、跟进和渠道来源的记录。</p> : null}</div>
        </section>
      </section>
    </div>
  </main>;
}
