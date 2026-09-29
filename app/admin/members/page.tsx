"use client";
import { useState, type FormEvent } from "react";
import { PageHeading, useAdmin, type Member } from "@/components/admin/admin-shell";

function MemberRow({ member, onSaved }: { member: Member; onSaved: () => Promise<void> }) {
  const [role, setRole] = useState(member.role);
  const [enabled, setEnabled] = useState(member.enabled);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [temporaryCredential, setTemporaryCredential] = useState("");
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
  async function resetPassword() {
    if (!window.confirm(`确认重置 ${member.name} 的密码？其旧密码与旧会话将立即失效。`)) return;
    setBusy(true); setMessage(""); setTemporaryCredential("");
    const response = await fetch("/api/admin", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "member", action: "reset_password", id: member.id }) }).catch(() => null);
    const result = await response?.json().catch(() => ({}));
    if (!response?.ok) setMessage(result?.error || "密码重置失败，请重试。");
    else { setTemporaryCredential(result.temporaryCredential); setMessage("一次性临时凭据已生成，请立即安全交付。关闭后无法再次查看。"); await onSaved(); }
    setBusy(false);
  }
  return <tr><td><strong>{member.name}</strong><small className="admin-user-id">{member.id}</small></td><td>{member.email}</td>
    <td><select aria-label={`${member.name}的角色`} value={role} onChange={event => setRole(event.target.value as "admin" | "sales")}><option value="admin">管理员</option><option value="sales">销售</option></select></td>
    <td><select aria-label={`${member.name}的状态`} value={enabled ? "enabled" : "disabled"} onChange={event => setEnabled(event.target.value === "enabled")}><option value="enabled">已启用</option><option value="disabled">已停用</option></select></td>
    <td><div className="member-actions"><button type="button" disabled={busy || (role === member.role && enabled === member.enabled)} onClick={() => void save()}>{busy ? "处理中…" : "保存"}</button><button type="button" disabled={busy} onClick={() => void resetPassword()}>重置密码</button></div>{message ? <small className={message === "已保存" ? "member-save-ok" : "member-save-error"} role="status">{message}</small> : null}{temporaryCredential ? <output className="temporary-credential" aria-label={`${member.name}的一次性临时凭据`}>{temporaryCredential}</output> : null}</td>
  </tr>;
}
export default function MembersPage() {
  const { data, reload } = useAdmin();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("sales");
  const [temporaryCredential, setTemporaryCredential] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function addMember(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "member", name, email, role }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "成员创建失败，请重试。");
      setName(""); setEmail("");
      setTemporaryCredential(result.temporaryCredential || "");
      setMessage("成员已创建。请立即安全交付下方一次性临时凭据，首次登录后必须设置个人密码。");
      await reload();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "成员创建失败，请重试。"); }
    finally { setBusy(false); }
  }
  return <>
    <PageHeading title="企业成员" description="管理企业内的管理员和销售账号，每人使用独立账号。" />
    <section className="admin-card"><h2 id="new-member">新增成员</h2>
      <form onSubmit={addMember} className="admin-member-form">
        <label>姓名<input value={name} onChange={event => setName(event.target.value)} required maxLength={80} autoComplete="off" /></label>
        <label>邮箱 / 账号<input type="email" value={email} onChange={event => setEmail(event.target.value)} required maxLength={320} autoComplete="off" /></label>
        <label>角色<select value={role} onChange={event => setRole(event.target.value)}><option value="sales">销售（sales）</option><option value="admin">管理员（admin）</option></select></label>
        <div className="admin-form-footer"><small>系统生成 24 小时有效的一次性临时凭据；数据库只保存哈希。</small><button className="primary" disabled={busy || !name.trim() || !email.trim()}>{busy ? "正在创建…" : "新增成员"}</button></div>
      </form>
      {message ? <p role="status" className={"state-message " + (message.startsWith("成员已创建") ? "success" : "error")}>{message}</p> : null}
      {temporaryCredential ? <output className="temporary-credential" aria-label="新成员一次性临时凭据">{temporaryCredential}</output> : null}
    </section>
    <section className="admin-card"><h2>已有成员 <small>{data.members.length} 人</small></h2>
      <div className="admin-table-wrap"><table><thead><tr><th>姓名</th><th>账号</th><th>角色</th><th>状态</th><th>操作</th></tr></thead><tbody>{data.members.map(member => <MemberRow key={`${member.id}-${member.role}-${member.enabled}`} member={member} onSaved={reload} />)}</tbody></table></div>
      <p className="admin-muted">不能停用或降权最后一名已启用的企业管理员。企业管理员不能授予平台管理员权限；密码只能重置，不能查看。</p>
      {!data.members.length ? <p className="empty-hint">暂无成员，请在上方添加。</p> : null}
    </section>
  </>;
}
