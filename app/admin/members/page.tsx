"use client";
import { useState, type FormEvent } from "react";
import { PageHeading, useAdmin, type Member } from "@/components/admin/admin-shell";

function MemberRow({ member, onSaved }: { member: Member; onSaved: () => Promise<void> }) {
  const [role, setRole] = useState(member.role);
  const [enabled, setEnabled] = useState(member.enabled);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save() {
    setBusy(true); setMessage("");
    const response = await fetch("/api/admin", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "member", id: member.id, role, enabled })
    }).catch(() => null);
    const result = await response?.json().catch(() => ({}));
    if (!response?.ok) setMessage(result?.error || "成员更新失败，请重试。");
    else { setMessage("已保存"); await onSaved(); }
    setBusy(false);
  }
  return <tr><td><strong>{member.name}</strong><small className="admin-user-id">{member.id}</small></td><td>{member.email}</td>
    <td><select aria-label={`${member.name}的角色`} value={role} onChange={event => setRole(event.target.value as "admin" | "sales")}><option value="admin">管理员</option><option value="sales">销售</option></select></td>
    <td><select aria-label={`${member.name}的状态`} value={enabled ? "enabled" : "disabled"} onChange={event => setEnabled(event.target.value === "enabled")}><option value="enabled">已启用</option><option value="disabled">已停用</option></select></td>
    <td><button type="button" disabled={busy || (role === member.role && enabled === member.enabled)} onClick={() => void save()}>{busy ? "保存中…" : "保存"}</button>{message ? <small className={message === "已保存" ? "member-save-ok" : "member-save-error"} role="status">{message}</small> : null}</td>
  </tr>;
}
export default function MembersPage() {
  const { data, reload } = useAdmin();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("sales");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function addMember(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "member", name, email, role, password }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "成员创建失败，请重试。");
      setName(""); setEmail(""); setPassword("");
      setMessage("成员已创建，可使用独立账号登录。");
      await reload();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "成员创建失败，请重试。"); }
    finally { setPassword(""); setBusy(false); }
  }
  return <>
    <PageHeading title="企业成员" description="管理企业内的管理员和销售账号，每人使用独立账号。" />
    <section className="admin-card"><h2 id="new-member">新增成员</h2>
      <form onSubmit={addMember} className="admin-member-form">
        <label>姓名<input value={name} onChange={event => setName(event.target.value)} required maxLength={80} autoComplete="off" /></label>
        <label>邮箱 / 账号<input type="email" value={email} onChange={event => setEmail(event.target.value)} required maxLength={320} autoComplete="off" /></label>
        <label>角色<select value={role} onChange={event => setRole(event.target.value)}><option value="sales">销售（sales）</option><option value="admin">管理员（admin）</option></select></label>
        <label>初始化密码<input type="password" value={password} onChange={event => setPassword(event.target.value)} required minLength={12} maxLength={512} autoComplete="new-password" placeholder="至少 12 位" /></label>
        <div className="admin-form-footer"><small>初始密码用于交付账号，不会在列表中显示。</small><button className="primary" disabled={busy || !name.trim() || !email.trim() || password.length < 12}>{busy ? "正在创建…" : "新增成员"}</button></div>
      </form>
      {message ? <p role="status" className={"state-message " + (message.startsWith("成员已创建") ? "success" : "error")}>{message}</p> : null}
    </section>
    <section className="admin-card"><h2>已有成员 <small>{data.members.length} 人</small></h2>
      <div className="admin-table-wrap"><table><thead><tr><th>姓名</th><th>账号</th><th>角色</th><th>状态</th><th>操作</th></tr></thead><tbody>{data.members.map(member => <MemberRow key={`${member.id}-${member.role}-${member.enabled}`} member={member} onSaved={reload} />)}</tbody></table></div>
      <p className="admin-muted">不能停用或降权最后一名已启用的企业管理员。企业管理员不能授予平台管理员权限。</p>
      {!data.members.length ? <p className="empty-hint">暂无成员，请在上方添加。</p> : null}
    </section>
  </>;
}
