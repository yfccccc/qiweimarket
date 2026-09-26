"use client";
import { useEffect, useState } from "react";
import { PageHeading } from "@/components/admin/admin-shell";

type Period = "today" | "7d" | "month";
type Totals = { calls: number; inputTokens: number | null; outputTokens: number | null; totalTokens: number | null; estimatedCost: number | null; currency: string | null; unavailableTokenCalls: number };
type Breakdown = Totals & { id: string; label: string };
type Usage = { period: Period; notice: string; summary: Totals; members: Breakdown[]; features: Breakdown[]; recent: Array<{ id: string; createdAt: string; memberName: string | null; feature: string; model: string; totalTokens: number | null; tokenStatus: string; estimatedCost: number | null; currency: string | null; status: string; knowledgeUsed: boolean; knowledgeCount: number }> };
type Status = { serviceStatus: string; provider: string; model: string; apiConfigured: boolean; maskedKey: string | null; knowledgeEnabled: boolean; lastSuccessAt: string | null; pricing: null | { currency: string; verifiedAt: string; source: string; tiers: Array<{ maximumInputTokens: number; inputPricePer1M: number; outputPricePer1M: number }> } };

const periods: Array<[Period, string]> = [["today", "今天"], ["7d", "近7天"], ["month", "本月"]];
const featureLabels: Record<string, string> = { smart_reply: "智能回复", knowledge_query: "知识问答", business_pack: "BusinessPack", other: "其他" };
function number(value: number | null) { return value === null ? "--" : new Intl.NumberFormat("zh-CN").format(value); }
function cost(value: number | null, currency: string | null) { return value === null ? "--" : `${currency === "CNY" ? "¥" : ""}${value.toFixed(6)}`; }
function time(value: string | null) { return value ? new Date(value).toLocaleString("zh-CN") : "暂无成功调用"; }

function Summary({ totals }: { totals: Totals }) {
  const items = [["调用次数", number(totals.calls)], ["输入 Token", number(totals.inputTokens)], ["输出 Token", number(totals.outputTokens)], ["总 Token", number(totals.totalTokens)], ["AI 成本", cost(totals.estimatedCost, totals.currency)]];
  return <div className="admin-ai-summary">{items.map(([label, value]) => <section className="admin-card" key={label}><span>{label}</span><strong>{value}</strong></section>)}</div>;
}

function BreakdownTable({ title, rows, feature = false }: { title: string; rows: Breakdown[]; feature?: boolean }) {
  return <section className="admin-card"><h2>{title}</h2><div className="admin-table-wrap"><table><thead><tr><th>{feature ? "功能" : "成员"}</th><th>调用</th><th>输入 Token</th><th>输出 Token</th><th>总 Token</th><th>成本</th></tr></thead><tbody>{rows.length ? rows.map(row => <tr key={row.id}><td>{feature ? featureLabels[row.label] ?? row.label : row.label}</td><td>{row.calls}</td><td>{number(row.inputTokens)}</td><td>{number(row.outputTokens)}</td><td>{number(row.totalTokens)}</td><td>{cost(row.estimatedCost, row.currency)}</td></tr>) : <tr><td colSpan={6}>本周期暂无 AI 调用</td></tr>}</tbody></table></div></section>;
}

export function AiOperationsPanel() {
  const [tab, setTab] = useState<"service" | "usage">("service");
  const [period, setPeriod] = useState<Period>("month");
  const [status, setStatus] = useState<Status | null>(null);
  const [usage, setUsage] = useState<Usage | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { void fetch("/api/admin/ai/status", { cache: "no-store" }).then(async response => { if (!response.ok) throw new Error("AI 服务状态暂时无法加载"); setStatus(await response.json()); }).catch(reason => setError(reason.message)); }, []);
  useEffect(() => { if (tab !== "usage") return; setError(""); void fetch(`/api/admin/ai/usage?period=${period}`, { cache: "no-store" }).then(async response => { if (!response.ok) throw new Error("AI 用量暂时无法加载"); setUsage(await response.json()); }).catch(reason => setError(reason.message)); }, [tab, period]);
  return <>
    <PageHeading title="AI运营" description="查看当前企业实际使用的 AI 服务，以及本版本上线后的真实调用、Token 与成本。" />
    <div className="admin-ai-tabs" role="tablist" aria-label="AI运营页面"><button role="tab" aria-selected={tab === "service"} onClick={() => setTab("service")}>AI服务</button><button role="tab" aria-selected={tab === "usage"} onClick={() => setTab("usage")}>用量与费用</button></div>
    {error ? <section className="admin-card" role="alert"><h2>加载失败</h2><p>{error}</p></section> : null}
    {tab === "service" ? <section aria-label="AI服务">
      {!status ? <p role="status">正在加载 AI 服务状态…</p> : <div className="admin-ai-service-grid">
        <section className="admin-card"><span>AI服务</span><strong>{status.serviceStatus === "configured" ? "已配置" : "需要配置"}</strong><small>最近成功调用：{time(status.lastSuccessAt)}</small></section>
        <section className="admin-card"><span>服务商 / 模型</span><strong>{status.provider}</strong><code>{status.model}</code></section>
        <section className="admin-card"><span>API配置</span><strong>{status.apiConfigured ? "已配置" : "未配置"}</strong><small>{status.maskedKey ?? "未向前端返回任何密钥信息"}</small></section>
        <section className="admin-card"><span>知识库检索</span><strong>{status.knowledgeEnabled ? "已启用" : "未启用"}</strong><small>AI调用会记录是否命中企业知识</small></section>
        <section className="admin-card admin-ai-pricing"><span>当前价格配置</span>{status.pricing ? <><strong>{status.pricing.currency} / 百万 Token</strong><div className="admin-table-wrap"><table><thead><tr><th>输入长度</th><th>输入</th><th>输出</th></tr></thead><tbody>{status.pricing.tiers.map(tier => <tr key={tier.maximumInputTokens}><td>≤ {tier.maximumInputTokens / 1000}k</td><td>{tier.inputPricePer1M}</td><td>{tier.outputPricePer1M}</td></tr>)}</tbody></table></div><small>官方价格核对：{status.pricing.verifiedAt}。每条记录保存调用时价格快照。</small></> : <strong>待配置</strong>}</section>
      </div>}
    </section> : <section aria-label="用量与费用">
      <div className="admin-ai-periods" aria-label="统计周期">{periods.map(([value, label]) => <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}>{label}</button>)}</div>
      {!usage ? <p role="status">正在加载 AI 用量…</p> : <div className="admin-ai-usage"><p className="admin-toolbar-note">{usage.notice} Token 仅使用服务商真实返回值；不可用时显示“--”。成本按调用时官方 Token 价格快照估算。</p><Summary totals={usage.summary} /><BreakdownTable title="成员用量" rows={usage.members} /><BreakdownTable title="功能用量" rows={usage.features} feature /><section className="admin-card"><h2>最近AI调用</h2><div className="admin-table-wrap"><table><thead><tr><th>时间</th><th>成员</th><th>功能</th><th>模型</th><th>Token</th><th>成本</th><th>状态</th></tr></thead><tbody>{usage.recent.length ? usage.recent.map(row => <tr key={row.id}><td>{time(row.createdAt)}</td><td>{row.memberName ?? "未知成员"}</td><td>{featureLabels[row.feature] ?? row.feature}{row.knowledgeUsed ? ` · 知识 ${row.knowledgeCount}` : ""}</td><td>{row.model}</td><td>{row.tokenStatus === "AVAILABLE" ? number(row.totalTokens) : "--"}</td><td>{cost(row.estimatedCost, row.currency)}</td><td>{row.status}</td></tr>) : <tr><td colSpan={7}>本周期暂无 AI 调用</td></tr>}</tbody></table></div></section></div>}
    </section>}
  </>;
}
