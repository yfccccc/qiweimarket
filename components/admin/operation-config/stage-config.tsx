"use client";
import { useState, type FormEvent } from "react";
import { ConfigState, OperationPageIntro, SaveMessage } from "./operation-page";
import { useOperationConfig, type SalesStageItem } from "./use-operation-config";

const emptyStage = { name: "", description: "", goal: "", recommendedActions: "", aiRules: "" };

function StageRow({ item, index, total, save }: { item: SalesStageItem; index: number; total: number; save: (body: Record<string, unknown>) => Promise<void> }) {
  const [form, setForm] = useState({ name: item.label, description: item.description, goal: item.goal, recommendedActions: item.recommendedActions, aiRules: item.aiRules });
  const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  async function run(body: Record<string, unknown>, success = "已保存。") { setBusy(true); setMessage(""); try { await save(body); setMessage(success); } catch (error) { setMessage(error instanceof Error ? error.message : "保存失败，请重试。"); } finally { setBusy(false); } }
  return <article className="operation-editor-card">
    <div className="operation-stage-heading"><strong><span>{index + 1}</span>{item.label}</strong><div><button aria-label={`${item.label}上移`} className="secondary" disabled={busy || index === 0} onClick={() => void run({ kind: "stage", id: item.id, operation: "move", direction: "up" }, "顺序已更新。")}>↑</button><button aria-label={`${item.label}下移`} className="secondary" disabled={busy || index === total - 1} onClick={() => void run({ kind: "stage", id: item.id, operation: "move", direction: "down" }, "顺序已更新。")}>↓</button></div></div>
    <div className="operation-form-grid"><label>阶段名称<input value={form.name} maxLength={80} onChange={event => setForm({ ...form, name: event.target.value })} /></label><label>阶段说明<input value={form.description} maxLength={500} onChange={event => setForm({ ...form, description: event.target.value })} /></label><label>阶段目标<textarea value={form.goal} maxLength={1000} onChange={event => setForm({ ...form, goal: event.target.value })} /></label><label>建议动作<textarea value={form.recommendedActions} maxLength={1200} onChange={event => setForm({ ...form, recommendedActions: event.target.value })} /></label><label className="operation-wide">AI建议规则<textarea value={form.aiRules} maxLength={1200} onChange={event => setForm({ ...form, aiRules: event.target.value })} /></label></div>
    <div className="operation-row-footer"><span className="admin-badge">{item.enabled ? "已启用" : "已停用"}</span><div><button className="secondary" disabled={busy || !form.name.trim()} onClick={() => void run({ kind: "stage", id: item.id, ...form, enabled: item.enabled })}>保存</button><button className="secondary" disabled={busy} onClick={() => void run({ kind: "stage", id: item.id, ...form, enabled: !item.enabled })}>{item.enabled ? "停用" : "启用"}</button></div></div><SaveMessage value={message} />
  </article>;
}

export function StageConfig() {
  const { data, error, loading, reload, mutate } = useOperationConfig(); const [form, setForm] = useState(emptyStage);
  const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  async function create(event: FormEvent) { event.preventDefault(); setBusy(true); setMessage(""); try { await mutate("POST", { kind: "stage", ...form }); setForm(emptyStage); setMessage("已添加经营阶段。"); } catch (error) { setMessage(error instanceof Error ? error.message : "新增失败，请重试。"); } finally { setBusy(false); } }
  async function activateTemplate() { setBusy(true); setMessage(""); try { await mutate("POST", { kind: "template", template: "stages" }); setMessage("经营阶段模板已启用。"); } catch (error) { setMessage(error instanceof Error ? error.message : "模板启用失败，请重试。"); } finally { setBusy(false); } }
  return <><OperationPageIntro title="销售流程" description="配置企业从新客户到复购的经营阶段、阶段目标和建议动作。" /><ConfigState loading={loading} error={error} retry={() => void reload()} />
    {data ? <><section className="operation-template-bar"><div><strong>标准经营阶段</strong><p>新客户 → 需求确认 → 方案沟通 → 报价阶段 → 商务谈判 → 成交 → 复购</p></div><button className="secondary" disabled={busy} onClick={() => void activateTemplate()}>一键启用默认阶段</button></section><SaveMessage value={message} />
      <section className="admin-card operation-section"><div className="operation-section-title"><div><h2>新增经营阶段</h2><p>新增后可用上下按钮调整顺序。</p></div></div><form className="operation-create-form" onSubmit={create}><div className="operation-form-grid"><label>阶段名称<input required maxLength={80} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label><label>阶段说明<input maxLength={500} value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label><label>阶段目标<textarea maxLength={1000} value={form.goal} onChange={event => setForm({ ...form, goal: event.target.value })} /></label><label>建议动作<textarea maxLength={1200} value={form.recommendedActions} onChange={event => setForm({ ...form, recommendedActions: event.target.value })} /></label><label className="operation-wide">AI建议规则<textarea maxLength={1200} value={form.aiRules} onChange={event => setForm({ ...form, aiRules: event.target.value })} /></label></div><button className="primary" disabled={busy || !form.name.trim()}>新增经营阶段</button></form></section>
      <section className="operation-editor-list" aria-label="经营阶段列表">{data.salesStages.length ? data.salesStages.map((item, index) => <StageRow key={item.id} item={item} index={index} total={data.salesStages.length} save={body => mutate("PATCH", body).then(() => undefined)} />) : <section className="admin-card"><p className="empty-hint">暂无经营阶段，可启用默认阶段或自行新增。</p></section>}</section></> : null}
  </>;
}
