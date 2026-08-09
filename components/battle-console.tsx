"use client";

import { useMemo, useRef, useState } from "react";
import type { AdvisorAnalysis, ArsenalItem, BattleRecord, BattleState, Customer, ReplyMode } from "@/lib/types";
import { WeComChannelAdapter } from "@/components/wecom-channel-adapter";

const stageLabels: Record<Customer["stage"], string> = {
  new: "初步了解",
  deep_following: "持续推进",
  risk_or_stalled: "风险停滞"
};

const modes: Array<{ id: ReplyMode; label: string; hint: string }> = [
  { id: "short", label: "简短", hint: "企业微信即时回复" },
  { id: "standard", label: "标准", hint: "默认推荐，可直接编辑" },
  { id: "detailed", label: "详细", hint: "复杂解释和内部转发" }
];

const modules = [
  { id: "advisor", label: "参谋" },
  { id: "reply", label: "回复" },
  { id: "arsenal", label: "资料" },
  { id: "followup", label: "跟进" },
  { id: "record", label: "记录" }
];

const intentLabels = {
  investment_concern: "投入时机与必要性",
  delay_impact: "当前是否必须启动",
  pilot_start: "小范围启动方案",
  timeline_question: "整体推进周期与节点",
  blocker_question: "主要实施卡点",
  ownership_question: "双方责任分工"
} as const;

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

function recordSummary(record: BattleRecord) {
  return record.finalReply.replace(/\s+/g, " ").slice(0, 96);
}

export function BattleConsole({ initialState, initialModule = "advisor", channel = "web" }: { initialState: BattleState; initialModule?: string; channel?: "web" | "wecom" }) {
  const [state, setState] = useState(initialState);
  const [packId, setPackId] = useState(initialState.currentBusinessPack.id);
  const [customerId, setCustomerId] = useState(initialState.customers[0]?.id ?? "");
  const [module, setModule] = useState(initialModule === "arsenal" || initialModule === "customer" || initialModule === "record" ? initialModule : "advisor");
  const [communication, setCommunication] = useState(initialState.customers[0]?.lastCommunication ?? "");
  const [analysis, setAnalysis] = useState<AdvisorAnalysis | null>(null);
  const [replyMode, setReplyMode] = useState<ReplyMode>("standard");
  const [replyDrafts, setReplyDrafts] = useState<Record<ReplyMode, string>>({ short: "", standard: "", detailed: "" });
  const [manualReply, setManualReply] = useState("");
  const [replyDirty, setReplyDirty] = useState(false);
  const [regenerateConfirmed, setRegenerateConfirmed] = useState(false);
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([]);
  const [followUpAt, setFollowUpAt] = useState(initialState.customers[0]?.nextFollowUpAt?.slice(0, 10) ?? "");
  const [followUpStatus, setFollowUpStatus] = useState("待记录");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const followUpInputRef = useRef<HTMLInputElement>(null);

  const customer = state.customers.find(item => item.id === customerId) ?? state.customers[0];
  const customerRecords = customer ? state.records.filter(item => item.customerId === customer.id).slice(0, 6) : [];
  const recommendedMaterials = useMemo(() => {
    const ids = analysis?.recommendedArsenalIds ?? [];
    const rank = (id: string) => {
      const index = ids.indexOf(id);
      return index < 0 ? Number.MAX_SAFE_INTEGER : index;
    };
    return [...state.arsenal].sort((left, right) => rank(left.id) - rank(right.id)).slice(0, 8);
  }, [analysis, state.arsenal]);

  function resetForCustomer(next: Customer) {
    setCustomerId(next.id);
    setCommunication(next.lastCommunication);
    setAnalysis(null);
    setReplyMode("standard");
    setReplyDrafts({ short: "", standard: "", detailed: "" });
    setManualReply("");
    setReplyDirty(false);
    setRegenerateConfirmed(false);
    setSelectedMaterialIds([]);
    setFollowUpAt(next.nextFollowUpAt?.slice(0, 10) ?? "");
    setFollowUpStatus("待记录");
    setNotice("");
    setError("");
  }

  function selectCustomer(id: string) {
    const next = state.customers.find(item => item.id === id);
    if (next) resetForCustomer(next);
  }

  async function selectPack(id: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/state?businessPackId=${encodeURIComponent(id)}`, { cache: "no-store" });
      const next: BattleState = await response.json();
      if (!response.ok) throw new Error("BusinessPack 加载失败");
      setState(next);
      setPackId(next.currentBusinessPack.id);
      if (next.customers[0]) resetForCustomer(next.customers[0]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "BusinessPack 加载失败");
    } finally {
      setBusy(false);
    }
  }

  async function analyze() {
    if (!customer || !communication.trim()) return;
    if (analysis && replyDirty && !regenerateConfirmed) {
      setRegenerateConfirmed(true);
      setNotice("当前回复含人工修改。再次点击“重新生成并覆盖人工修改”才会覆盖；跟进日期不会改变。");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/battle/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enterpriseId: state.enterprise.id, businessPackId: packId, customerId: customer.id, channel, conversationContext: communication, communication })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "参谋分析失败");
      const nextAnalysis: AdvisorAnalysis = payload.analysis;
      setAnalysis(nextAnalysis);
      setReplyDrafts(nextAnalysis.replies);
      setReplyMode("standard");
      setManualReply(nextAnalysis.replies.standard);
      setReplyDirty(false);
      setRegenerateConfirmed(false);
      setSelectedMaterialIds(nextAnalysis.recommendedArsenalIds);
      setModule("reply");
      setNotice("参谋分析完成，三档回复、资料和跟进建议已绑定当前客户。");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "参谋分析失败");
    } finally {
      setBusy(false);
    }
  }

  function chooseReplyMode(mode: ReplyMode) {
    setReplyDrafts(previous => ({ ...previous, [replyMode]: manualReply }));
    setReplyMode(mode);
    setManualReply(replyDrafts[mode] || analysis?.replies[mode] || "");
  }

  function updateManualReply(value: string) {
    setManualReply(value);
    setReplyDrafts(previous => ({ ...previous, [replyMode]: value }));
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
    if (!customer || !manualReply.trim()) return;
    setError("");
    const response = await fetch("/api/channel/draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enterpriseId: state.enterprise.id, businessPackId: packId, customerId: customer.id, channel, conversationContext: communication, content: manualReply })
    });
    const payload = await response.json();
    if (!response.ok) {
      setError(payload.error || "草稿准备失败");
      return;
    }
    setNotice("企业微信草稿承接已完成本地准备，automaticSendEnabled=false，未向客户发送。");
  }

  async function saveRecord() {
    if (!customer || !manualReply.trim()) return;
    setBusy(true);
    setError("");
    try {
      const selected = selectedMaterialIds.length ? selectedMaterialIds : recommendedMaterials.slice(0, 2).map(item => item.id);
      const nextAction = analysis?.recommendedAction || customer.nextAction;
      const confirmedFollowUpAt = followUpInputRef.current?.value || followUpAt;
      const response = await fetch("/api/battle/record", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enterpriseId: state.enterprise.id,
          businessPackId: packId,
          customerId: customer.id,
          channel,
          conversationContext: communication,
          originalCommunication: communication,
          finalReply: manualReply,
          arsenalIds: selected,
          actionTaken: `人工编辑${modes.find(item => item.id === replyMode)?.label || "标准"}回复，资料${selected.length}项，状态：${followUpStatus}`,
          nextAction,
          followUpAt: confirmedFollowUpAt ? `${confirmedFollowUpAt}T09:00:00.000Z` : customer.nextFollowUpAt
        })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "作战记录保存失败");
      setState(previous => ({
        ...previous,
        records: [payload.record, ...previous.records],
        customers: previous.customers.map(item => item.id === customer.id ? { ...item, lastCommunication: communication, nextAction: payload.record.nextAction, nextFollowUpAt: payload.record.followUpAt } : item)
      }));
      setModule("record");
      setFollowUpStatus("已记录");
      setFollowUpAt(payload.record.followUpAt?.slice(0, 10) ?? "");
      setNotice("作战记录、跟进状态和客户沙盘已同步保存。");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "作战记录保存失败");
    } finally {
      setBusy(false);
    }
  }

  function toggleMaterial(id: string) {
    setSelectedMaterialIds(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id]);
  }

  if (!customer) {
    return <main className="shell"><section className="empty-state"><h1>当前业务包暂无客户</h1><p>请先选择已有 BusinessPack 或由管理员完成本地数据装载。</p></section></main>;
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
          <textarea className="question-input" value={communication} onChange={event => setCommunication(event.target.value)} aria-label="客户问题或沟通内容" />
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

        <section className="work-section reply-section" data-module="reply">
          <div className="section-heading"><small>03 / 三档回复</small><h2>切换、编辑、复制和草稿承接</h2></div>
          <div className="reply-switcher">{modes.map(item => <button type="button" key={item.id} className={replyMode === item.id ? "active" : ""} disabled={!analysis} onClick={() => chooseReplyMode(item.id)}>{item.label}<small>{item.hint}</small></button>)}</div>
          <textarea className="reply-editor" value={manualReply} onChange={event => updateManualReply(event.target.value)} placeholder="分析完成后在这里人工编辑回复。切换三档不会丢失当前编辑。" aria-label="人工编辑回复" />
          <p className="operation-order"><strong>推荐顺序：</strong>1. 确认回复并复制或承接草稿 → 2. 回到企业微信人工发送 → 3. 确认已发送后保存作战记录。</p>
          <div className="action-row">
            <button className="secondary-action" disabled={!manualReply.trim()} onClick={() => void prepareDraft()} type="button">1. 企业微信草稿承接</button>
            <button className="secondary-action" disabled={!manualReply.trim()} onClick={() => void copyReply()} type="button">1. 一键复制回复</button>
            <button className="primary-action" disabled={!manualReply.trim()} onClick={() => void saveRecord()} type="button">3. 确认人工发送后保存作战记录</button>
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
