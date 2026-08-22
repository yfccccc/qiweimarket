"use client";

import { useEffect, useState } from "react";

type Item = { id: string; title?: string; label?: string; status?: string; enabled?: boolean };
type RuntimeStatus = { provider: string; model: string; runtime: string; ready: boolean };
type AdminData = { arsenal: Item[]; phrases: Item[]; stages: Item[]; actions: Item[]; runtime?: RuntimeStatus };

function AdminRow({ item, kind, reload }: { item: Item; kind: string; reload: () => Promise<void> }) {
  const [title, setTitle] = useState(item.title || item.label || "");
  const enabled = kind === "arsenal" ? item.status === "published" : Boolean(item.enabled);
  async function update(nextEnabled = enabled) {
    await fetch("/api/admin", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, id: item.id, title, enabled: nextEnabled }) });
    await reload();
  }
  return <div className="admin-row"><input value={title} onChange={event => setTitle(event.target.value)} aria-label={`${title}名称`} /><button className="secondary" onClick={() => update()}>保存</button><button className="secondary" onClick={() => update(!enabled)}>{enabled ? "停用" : "启用"}</button></div>;
}

export default function AdminPage() {
  const [data, setData] = useState<AdminData>({ arsenal: [], phrases: [], stages: [], actions: [] });
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("arsenal");
  async function load() { setData(await fetch("/api/admin").then(response => response.json())); }
  useEffect(() => { void load(); }, []);
  async function add() {
    await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, title, content: title, description: title, script: title }) });
    setTitle("");
    await load();
  }
  const groups = [["arsenal", "武器库资料", data.arsenal], ["phrase", "基础话术", data.phrases], ["stage", "客户阶段", data.stages], ["action", "下一步动作", data.actions]] as const;
  return <main className="shell"><section className="hero"><p>MarketClaw 管理入口</p><h1>试点基础配置</h1><p>这里只维护当前客户作战闭环所需的四类基础条目。企业、管理员和销售账号仍由技术人员按开通 SOP 人工创建。</p></section><section className="panel stack" style={{ marginTop: 18 }}><div className="card"><strong>试点开通边界</strong><p>第一阶段不提供自助开通。需要新增企业或账号时，请联系获授权技术人员执行企业开通与首客验收流程。</p><small>开通顺序：创建企业 → 创建管理员 → 创建销售账号 → 配置首批资料 → 完成首客验收。</small></div>{data.runtime ? <div className="card"><strong>内部运行诊断</strong><p>{data.runtime.ready ? "V1 参谋运行环境已就绪" : "V1 参谋运行环境尚未就绪"}</p><small>Provider：{data.runtime.provider}　Model：{data.runtime.model}　Runtime：{data.runtime.runtime}</small></div> : null}<div className="admin-create"><select value={kind} onChange={event => setKind(event.target.value)}><option value="arsenal">武器库资料</option><option value="phrase">基础话术</option><option value="stage">客户阶段</option><option value="action">下一步动作</option></select><input value={title} onChange={event => setTitle(event.target.value)} placeholder="输入名称" /><button className="primary" onClick={add} disabled={!title}>新增</button></div>{groups.map(([itemKind, label, items]) => <div className="card" key={itemKind}><strong>{label}</strong>{items.map(item => <AdminRow item={item} kind={itemKind} reload={load} key={item.id} />)}</div>)}</section></main>;
}
