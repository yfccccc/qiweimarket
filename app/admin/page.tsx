"use client";

import { useEffect, useState } from "react";

type Item = { id: string; title?: string; label?: string; status?: string; enabled?: boolean };
type Member = { id: string; name: string; email: string; role: "admin" | "sales"; enabled: boolean };
type RuntimeStatus = { provider: string; model: string; runtime: string; ready: boolean };
type AdminData = { arsenal: Item[]; phrases: Item[]; stages: Item[]; actions: Item[]; members: Member[]; runtime?: RuntimeStatus };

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
  const [data, setData] = useState<AdminData>({ arsenal: [], phrases: [], stages: [], actions: [], members: [] });
  const [pageState, setPageState] = useState<"loading" | "ready" | "forbidden" | "error">("loading");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("arsenal");
  const [memberName, setMemberName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState<"admin" | "sales">("sales");
  const [memberPassword, setMemberPassword] = useState("");
  const [memberMessage, setMemberMessage] = useState("");
  async function load() {
    const response = await fetch("/api/admin", { cache: "no-store" }).catch(() => null);
    if (response?.status === 403) { setPageState("forbidden"); return; }
    if (!response?.ok) { setPageState("error"); return; }
    setData(await response.json());
    setPageState("ready");
  }
  useEffect(() => { void load(); }, []);
  async function add() {
    await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, title, content: title, description: title, script: title }) });
    setTitle("");
    await load();
  }
  async function addMember() {
    setMemberMessage("");
    const response = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "member", name: memberName, email: memberEmail, role: memberRole, password: memberPassword }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { setMemberMessage(result.error || "成员创建失败"); return; }
    setMemberName(""); setMemberEmail(""); setMemberPassword("");
    setMemberMessage("成员已创建，可使用独立账号登录。");
    await load();
  }
  if (pageState === "loading") return <main className="shell auth-shell"><section className="auth-card"><h1>正在验证访问权限…</h1></section></main>;
  if (pageState === "forbidden") return <main className="shell auth-shell"><section className="auth-card"><h1>当前账号无访问权限</h1><p>请使用企业管理员账号访问此页面。</p></section></main>;
  if (pageState === "error") return <main className="shell auth-shell"><section className="auth-card"><h1>页面暂时无法加载</h1><p>请稍后重试；若问题持续，请联系管理员。</p></section></main>;
  const groups = [["arsenal", "武器库资料", data.arsenal], ["phrase", "基础话术", data.phrases], ["stage", "客户阶段", data.stages], ["action", "下一步动作", data.actions]] as const;
  return <main className="shell"><section className="hero"><p>MarketClaw 管理入口</p><h1>试点基础配置</h1><p>管理当前企业成员，以及客户作战闭环所需的四类基础条目。</p></section><section className="panel stack" style={{ marginTop: 18 }}><div className="card"><strong>企业成员</strong><p>只提供 ADMIN（老板）和 SALES（销售）两个固定角色，不包含部门、审批或多级权限。</p><div className="admin-create"><input value={memberName} onChange={event => setMemberName(event.target.value)} placeholder="成员姓名" maxLength={80} /><input type="email" value={memberEmail} onChange={event => setMemberEmail(event.target.value)} placeholder="成员邮箱" maxLength={320} /><select value={memberRole} onChange={event => setMemberRole(event.target.value === "admin" ? "admin" : "sales")}><option value="sales">SALES（销售）</option><option value="admin">ADMIN（老板）</option></select><input type="password" value={memberPassword} onChange={event => setMemberPassword(event.target.value)} placeholder="初始密码（至少 12 位）" minLength={12} maxLength={512} autoComplete="new-password" /><button className="primary" onClick={() => void addMember()} disabled={!memberName || !memberEmail || memberPassword.length < 12}>创建成员</button></div>{memberMessage ? <p role="status" className={memberMessage.includes("已创建") ? "state-message success" : "state-message error"}>{memberMessage}</p> : null}<div className="record-list">{data.members.map(member => <article key={member.id}><strong>{member.name}</strong><p>{member.email}</p><small>{member.role.toUpperCase()} · {member.enabled ? "已启用" : "已停用"}</small></article>)}</div></div>{data.runtime ? <div className="card"><strong>内部运行诊断</strong><p>{data.runtime.ready ? "V1 参谋运行环境已就绪" : "V1 参谋运行环境尚未就绪"}</p><small>Provider：{data.runtime.provider}　Model：{data.runtime.model}　Runtime：{data.runtime.runtime}</small></div> : null}<div className="admin-create"><select value={kind} onChange={event => setKind(event.target.value)}><option value="arsenal">武器库资料</option><option value="phrase">基础话术</option><option value="stage">客户阶段</option><option value="action">下一步动作</option></select><input value={title} onChange={event => setTitle(event.target.value)} placeholder="输入名称" /><button className="primary" onClick={() => void add()} disabled={!title}>新增</button></div>{groups.map(([itemKind, label, items]) => <div className="card" key={itemKind}><strong>{label}</strong>{items.map(item => <AdminRow item={item} kind={itemKind} reload={load} key={item.id} />)}</div>)}</section></main>;
}
