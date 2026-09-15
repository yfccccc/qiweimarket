"use client";

import { useEffect, useState } from "react";
import { AdminKnowledgePanel } from "@/components/admin-knowledge-panel";

type Item = { id: string; title?: string; label?: string; status?: string; enabled?: boolean };
type Member = { id: string; name: string; email: string; role: "admin" | "sales"; enabled: boolean };
type AiStatus = { healthy: boolean; model: string; checkedAt: string };
type AdminData = { arsenal: Item[]; phrases: Item[]; stages: Item[]; actions: Item[]; members: Member[]; knowledgeMvpEnabled?: boolean; aiStatus?: AiStatus };

function AdminRow({ item, kind, reload }: { item: Item; kind: string; reload: () => Promise<void> }) {
  const [title, setTitle] = useState(item.title || item.label || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const enabled = kind === "arsenal" ? item.status === "published" : Boolean(item.enabled);
  async function update(nextEnabled = enabled) {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/admin", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, id: item.id, title, enabled: nextEnabled }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "保存失败，请重试。");
      await reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "保存失败，请重试。");
    } finally { setBusy(false); }
  }
  return <div><div className="admin-row"><input value={title} onChange={event => setTitle(event.target.value)} aria-label={`${title}名称`} /><button className="secondary" disabled={busy || !title.trim()} onClick={() => update()}>保存</button><button className="secondary" disabled={busy} onClick={() => update(!enabled)}>{enabled ? "停用" : "启用"}</button></div>{error ? <p className="state-message error" role="alert">{error}</p> : null}</div>;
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
  const [bindingEmail, setBindingEmail] = useState("");
  const [bindingUserId, setBindingUserId] = useState("");
  const [bindingMessage, setBindingMessage] = useState("");
  const [resourceMessage, setResourceMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    setPageState("loading");
    const response = await fetch("/api/admin", { cache: "no-store" }).catch(() => null);
    if (response?.status === 403) { setPageState("forbidden"); return; }
    if (!response?.ok) { setPageState("error"); return; }
    setData(await response.json());
    setPageState("ready");
  }
  useEffect(() => { void load(); }, []);
  async function add() {
    if (busy || !title.trim()) return;
    setBusy(true); setResourceMessage("");
    try {
      const response = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, title, content: title, description: title, script: title }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "新增失败，请重试。");
      setTitle("");
      await load();
      setResourceMessage("内容已新增。");
    } catch (reason) {
      setResourceMessage(reason instanceof Error ? reason.message : "新增失败，请重试。");
    } finally { setBusy(false); }
  }
  async function addMember() {
    setMemberMessage("");
    const response = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "member", name: memberName, email: memberEmail, role: memberRole, password: memberPassword }) });
    setMemberPassword("");
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { setMemberMessage(result.error || "成员创建失败"); return; }
    setMemberName(""); setMemberEmail(""); setMemberPassword("");
    setMemberMessage("成员已创建，可使用独立账号登录。");
    await load();
  }
  async function bindWecomMember() {
    setBindingMessage("");
    const response = await fetch("/api/admin/wecom-bindings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ memberEmail: bindingEmail, wecomUserId: bindingUserId }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { setBindingMessage(result.error || "企微员工绑定失败"); return; }
    setBindingEmail(""); setBindingUserId("");
    setBindingMessage("企微员工已绑定，可从企业微信免登。");
  }
  if (pageState === "loading") return <main className="shell auth-shell"><section className="auth-card"><h1>正在验证访问权限…</h1></section></main>;
  if (pageState === "forbidden") return <main className="shell auth-shell"><section className="auth-card"><h1>当前账号无访问权限</h1><p>请使用企业管理员账号访问此页面。</p></section></main>;
  if (pageState === "error") return <main className="shell auth-shell"><section className="auth-card"><h1>页面暂时无法加载</h1><p>请重试；若问题持续，请联系管理员。</p><button className="primary" type="button" onClick={() => void load()}>重新加载</button></section></main>;
  const groups = [["arsenal", "武器库资料", data.arsenal], ["phrase", "基础话术", data.phrases], ["stage", "客户阶段", data.stages], ["action", "下一步动作", data.actions]] as const;
  return <main className="shell admin-product-shell"><section className="hero compact-hero"><p className="eyebrow">MarketClaw 管理</p><h1>企业设置</h1><p>管理企业成员、查看 AI 服务状态，并维护客户沟通资料。</p></section><section className="panel stack admin-product-sections" style={{ marginTop: 18 }}><section className="card"><div className="section-heading"><small>01</small><h2>企业成员</h2></div><p>成员只分为管理员和销售两种角色。每人使用独立账号。</p><div className="admin-create"><input value={memberName} onChange={event => setMemberName(event.target.value)} placeholder="姓名" maxLength={80} aria-label="成员姓名" /><input type="email" value={memberEmail} onChange={event => setMemberEmail(event.target.value)} placeholder="邮箱" maxLength={320} aria-label="成员邮箱" /><select value={memberRole} onChange={event => setMemberRole(event.target.value === "admin" ? "admin" : "sales")} aria-label="成员角色"><option value="sales">销售</option><option value="admin">管理员</option></select><input type="password" value={memberPassword} onChange={event => setMemberPassword(event.target.value)} placeholder="设置一次性初始密码（至少 12 位）" minLength={12} maxLength={512} autoComplete="new-password" aria-label="一次性初始密码" /><button className="primary" onClick={() => void addMember()} disabled={!memberName || !memberEmail || memberPassword.length < 12}>创建成员</button></div><small>初始密码仅用于首次交付，本页面不会保存或再次展示明文。</small>{memberMessage ? <p role="status" className={memberMessage.includes("已创建") ? "state-message success" : "state-message error"}>{memberMessage}</p> : null}<div className="record-list">{data.members.length ? data.members.map(member => <article key={member.id}><strong>{member.name}</strong><p>{member.email}</p><small>{member.role === "admin" ? "管理员" : "销售"} · {member.enabled ? "已启用" : "已停用"}</small></article>) : <p className="empty-hint">暂无正式成员，可在上方添加第一位企业成员。</p>}</div><div className="admin-create"><input type="email" value={bindingEmail} onChange={event => setBindingEmail(event.target.value)} placeholder="已创建成员的邮箱" maxLength={320} aria-label="待绑定成员邮箱" /><input value={bindingUserId} onChange={event => setBindingUserId(event.target.value)} placeholder="企业微信 UserID" maxLength={128} aria-label="企业微信 UserID" /><button className="secondary" type="button" onClick={() => void bindWecomMember()} disabled={!bindingEmail || !bindingUserId}>绑定企微员工</button></div><small>绑定只作用于当前已授权企业；UserID 不用于前端直接登录。</small>{bindingMessage ? <p role="status" className={bindingMessage.includes("已绑定") ? "state-message success" : "state-message error"}>{bindingMessage}</p> : null}</section><section className="card ai-status-card"><div className="section-heading"><small>02</small><h2>AI 运行状态</h2></div>{data.aiStatus ? <div className="ai-status-summary"><span className={data.aiStatus.healthy ? "status-dot healthy" : "status-dot unhealthy"} aria-hidden="true" /><div><strong>{data.aiStatus.healthy ? "服务正常" : "服务异常"}</strong><p>当前模型：{data.aiStatus.model}</p><small>最近检查：{new Date(data.aiStatus.checkedAt).toLocaleString("zh-CN")}</small></div></div> : <p>正在检查服务状态…</p>}</section>{data.knowledgeMvpEnabled ? <AdminKnowledgePanel /> : null}<section className="card"><div className="section-heading"><small>04</small><h2>资料管理</h2></div><p>维护销售可直接使用的资料、话术、客户阶段和下一步动作。</p><div className="admin-create"><select value={kind} onChange={event => setKind(event.target.value)}><option value="arsenal">武器库资料</option><option value="phrase">基础话术</option><option value="stage">客户阶段</option><option value="action">下一步动作</option></select><input value={title} onChange={event => setTitle(event.target.value)} placeholder="输入名称" /><button className="primary" onClick={() => void add()} disabled={busy || !title.trim()}>新增</button></div>{resourceMessage ? <p role="status" className={resourceMessage === "内容已新增。" ? "state-message success" : "state-message error"}>{resourceMessage}</p> : null}{groups.map(([itemKind, label, items]) => <div className="admin-resource-group" key={itemKind}><strong>{label}</strong>{items.length ? items.map(item => <AdminRow item={item} kind={itemKind} reload={load} key={item.id} />) : <p className="empty-hint">暂无内容，可按需添加。</p>}</div>)}</section></section></main>;
}
