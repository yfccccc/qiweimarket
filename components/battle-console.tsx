"use client";

import { useState } from "react";
import type { AdvisorAnalysis, BattleState, ReplyMode } from "@/lib/types";
import { WeComChannelAdapter } from "@/components/wecom-channel-adapter";

const stageLabels = { new: "新客户", deep_following: "持续推进", risk_or_stalled: "风险或停滞" } as const;
const modes: Array<{ id: ReplyMode; label: string; hint: string }> = [
  { id: "short", label: "简短", hint: "适合即时回复" },
  { id: "standard", label: "标准", hint: "默认推荐" },
  { id: "detailed", label: "详细", hint: "适合内部转发" }
];

export function BattleConsole({ initialState, initialModule = "advisor", channel = "web" }: { initialState: BattleState; initialModule?: string; channel?: "web" | "wecom" }) {
  const [state, setState] = useState(initialState);
  const [packId, setPackId] = useState(initialState.currentBusinessPack.id);
  const [customerId, setCustomerId] = useState(initialState.customers[0]?.id ?? "");
  const [module, setModule] = useState(initialModule);
  const [communication, setCommunication] = useState(initialState.customers[0]?.lastCommunication ?? "");
  const [analysis, setAnalysis] = useState<AdvisorAnalysis | null>(null);
  const [replyMode, setReplyMode] = useState<ReplyMode>("standard");
  const [reply, setReply] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const customer = state.customers.find(item => item.id === customerId) ?? state.customers[0];
  const recommendations = analysis ? state.arsenal.filter(item => analysis.recommendedArsenalIds.includes(item.id)) : state.arsenal.slice(0, 4);

  function selectCustomer(id: string) {
    const next = state.customers.find(item => item.id === id); if (!next) return;
    setCustomerId(id); setCommunication(next.lastCommunication); setAnalysis(null); setReply(""); setNotice("");
  }

  async function selectPack(id: string) {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/state?businessPackId=${encodeURIComponent(id)}`, { cache: "no-store" });
      const next: BattleState = await response.json(); if (!response.ok) throw new Error("BusinessPack 加载失败");
      setState(next); setPackId(next.currentBusinessPack.id); selectCustomer(next.customers[0]?.id ?? "");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "BusinessPack 加载失败"); } finally { setBusy(false); }
  }

  async function analyze() {
    if (!customer || !communication.trim()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/battle/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enterpriseId: state.enterprise.id, businessPackId: packId, customerId: customer.id, channel, conversationContext: communication, communication }) });
      const payload = await response.json(); if (!response.ok) throw new Error(payload.error || "参谋分析失败");
      setAnalysis(payload.analysis); setReplyMode("standard"); setReply(payload.analysis.replies.standard); setModule("advisor"); setNotice("参谋分析完成。回复、资料和发送动作均需人工确认。");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "参谋分析失败"); } finally { setBusy(false); }
  }

  async function copyReply() {
    try { await navigator.clipboard.writeText(reply); setNotice("回复草稿已复制。请由人工粘贴并确认发送。"); } catch { setError("剪贴板不可用，请手动选中文本复制。"); }
  }

  async function prepareDraft() {
    if (!customer || !reply.trim()) return;
    setError("");
    const response = await fetch("/api/channel/draft", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enterpriseId: state.enterprise.id, businessPackId: packId, customerId: customer.id, channel, conversationContext: communication, content: reply }) });
    const payload = await response.json();
    if (!response.ok) { setError(payload.error || "草稿准备失败"); return; }
    setNotice("草稿已准备，仅供人工复制或粘贴；系统没有向客户发送消息。");
  }

  async function saveRecord() {
    if (!customer || !reply.trim()) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/battle/record", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enterpriseId: state.enterprise.id, businessPackId: packId, customerId: customer.id, channel, conversationContext: communication, originalCommunication: communication, finalReply: reply, arsenalIds: recommendations.map(item => item.id), actionTaken: "人工编辑并确认回复草稿及资料", nextAction: analysis?.recommendedAction || customer.nextAction, followUpAt: customer.nextFollowUpAt }) });
      const payload = await response.json(); if (!response.ok) throw new Error(payload.error || "作战记录保存失败");
      setState(previous => ({ ...previous, records: [payload.record, ...previous.records], customers: previous.customers.map(item => item.id === customer.id ? { ...item, lastCommunication: communication, nextAction: payload.record.nextAction, nextFollowUpAt: payload.record.followUpAt } : item) }));
      setModule("record"); setNotice("作战记录、跟进状态和客户沙盘已同步保存。");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "作战记录保存失败"); } finally { setBusy(false); }
  }

  return <main className={`shell product-workbench ${channel === "wecom" ? "wecom-workbench" : "web-workbench"}`} data-business-pack-id={packId}>
    <header className="product-header"><div><p className="eyebrow">MarketClaw 通用核心 / CNAS BusinessPack</p><h1>{channel === "wecom" ? "客户会话作战助手" : "客户作战台"}</h1><p>围绕同一客户上下文完成判断、回复、资料推荐和跟进记录。</p></div><div className="header-meta"><strong>{state.enterprise.name}</strong><span>{state.currentBusinessPack.name}</span><small>{packId}</small></div></header>
    {channel === "wecom" ? <WeComChannelAdapter onCustomer={selectCustomer} /> : null}
    <div className="product-grid">
      <aside className="product-sidebar">
        <label>当前业务包<select value={packId} onChange={event => void selectPack(event.target.value)}>{state.businessPacks.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>当前客户<select value={customer?.id ?? ""} onChange={event => selectCustomer(event.target.value)}>{state.customers.map(item => <option key={item.id} value={item.id}>{item.name} / {item.contact}</option>)}</select></label>
        <nav className="module-nav" aria-label="作战模块">{[["advisor", "参谋分析"], ["arsenal", "资料推荐"], ["customer", "客户沙盘"], ["record", "作战记录"]].map(([id, label]) => <button type="button" className={module === id ? "active" : ""} key={id} onClick={() => setModule(id)}>{label}</button>)}</nav>
        <div className="boundary"><strong>人工发送边界</strong><p>系统只生成分析、回复草稿和资料建议，不自动发送，不创建外部会话。</p></div>
      </aside>
      <section className="product-main">
        {busy ? <div className="state-message loading">加载中，请稍候。</div> : null}{error ? <div className="state-message error">{error}</div> : null}{notice ? <div className="state-message success">{notice}</div> : null}
        {customer ? <>
          <section className="context-strip"><div><small>客户</small><strong>{customer.name}</strong><span>{customer.contact}</span></div><div><small>当前阶段</small><strong>{stageLabels[customer.stage]}</strong><span>{customer.coreNeed}</span></div><div><small>关注点与风险</small><strong>{customer.obstacle}</strong><span>{customer.risk}</span></div></section>
          <section className="work-section" data-module="advisor"><div className="section-heading"><small>01 / 参谋分析</small><h2>客户问题与沟通内容</h2></div><textarea className="question-input" value={communication} onChange={event => setCommunication(event.target.value)} aria-label="客户问题或沟通内容" /><button className="primary-action" disabled={busy || !communication.trim()} onClick={() => void analyze()}>生成参谋分析与三档回复</button>{analysis ? <div className="analysis-block"><div><small>客户真实关注点</small><p>{analysis.realNeed}</p><small>沟通关系判断</small><p>{analysis.relationshipRead}</p></div><div><small>推荐策略与下一步</small><p>{analysis.strategy}</p><small>风险提示</small><p>{analysis.risks.join("；")}</p></div></div> : <p className="empty-hint">输入客户问题后，分析结果会保留在当前客户上下文中。</p>}</section>
          <section className="work-section" data-module="reply"><div className="section-heading"><small>02 / 回复草稿</small><h2>三档回复与人工编辑</h2></div><div className="reply-switcher">{modes.map(mode => <button type="button" key={mode.id} className={replyMode === mode.id ? "active" : ""} disabled={!analysis} onClick={() => { setReplyMode(mode.id); setReply(analysis?.replies[mode.id] ?? ""); }}>{mode.label}<small>{mode.hint}</small></button>)}</div><textarea className="reply-editor" value={reply} onChange={event => setReply(event.target.value)} placeholder="分析后在这里人工编辑回复草稿。" aria-label="人工编辑回复" /><div className="action-row"><button className="secondary-action" disabled={!reply.trim()} onClick={() => void prepareDraft()}>生成草稿</button><button className="secondary-action" disabled={!reply.trim()} onClick={() => void copyReply()}>复制编辑后回复</button><button className="primary-action" disabled={!reply.trim() || !analysis} onClick={() => void saveRecord()}>保存作战记录</button></div></section>
          <section className="work-section" data-module="arsenal"><div className="section-heading"><small>03 / 资料推荐</small><h2>匹配当前客户的资料</h2></div><div className="material-list">{recommendations.map(item => <article key={item.id}><strong>{item.title}</strong><p>{item.description}</p><small>{item.script}</small><button type="button" className="link-action" onClick={() => setNotice(`已准备资料草稿：${item.title}，仍需人工确认发送。`)}>准备资料草稿</button></article>)}</div></section>
          <section className="work-section" data-module="customer"><div className="section-heading"><small>04 / 客户沙盘</small><h2>当前客户、历史沟通与跟进</h2></div><div className="analysis-block"><div><small>历史沟通</small><p>{customer.lastCommunication}</p><small>机会</small><p>{customer.opportunity}</p></div><div><small>下一步跟进</small><p>{customer.nextAction}</p><small>跟进时间</small><p>{customer.nextFollowUpAt || "待人工安排"}</p></div></div></section>
          <section className="work-section" data-module="record"><div className="section-heading"><small>05 / 作战记录</small><h2>同一客户的历史动作</h2></div><div className="record-list">{state.records.filter(item => item.customerId === customer.id).slice(0, 5).map(item => <article key={item.id}><small>{item.createdAt} / {item.operator}</small><p>{item.finalReply}</p><span>{item.nextAction}</span></article>)}{!state.records.some(item => item.customerId === customer.id) ? <p className="empty-hint">暂无记录，保存本次人工确认后的草稿即可形成跟进记录。</p> : null}</div></section>
        </> : <div className="empty-state"><h2>当前业务包暂无客户</h2><p>请先选择已有 BusinessPack 或由管理员完成本地数据装载。</p></div>}
      </section>
    </div>
  </main>;
}
