"use client";

import { FormEvent, useEffect, useState } from "react";
import { PlatformShell } from "@/components/platform/platform-shell";

type Member = { id: string; name: string; email: string; role: string; enabled: boolean; identity: { id: string; mustChangePassword: boolean; lastLoginAt: string | null } | null };
type Enterprise = { id: string; name: string; users: Member[] };
type PlatformAdministrator = { id: string; name: string; email: string; enabled: boolean; identity: { id: string; mustChangePassword: boolean; lastLoginAt: string | null } | null };

export default function PlatformAccountsPage() {
  const [enterprises, setEnterprises] = useState<Enterprise[]>([]);
  const [platformAdministrators, setPlatformAdministrators] = useState<PlatformAdministrator[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [credential, setCredential] = useState("");
  const [busy, setBusy] = useState(false);
  async function reload() {
    const response = await fetch("/api/platform/accounts", { cache: "no-store" });
    if (!response.ok) throw new Error("账号列表暂时无法加载");
    const result = await response.json(); setEnterprises(result.enterprises); setPlatformAdministrators(result.platformAdministrators);
  }
  useEffect(() => { void reload().catch(reason => setError(reason.message)); }, []);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setBusy(true); setError(""); setMessage(""); setCredential("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/platform/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enterpriseId: form.get("enterpriseId"), name: form.get("name"), email: form.get("email") }) }).catch(() => null);
    const result = await response?.json().catch(() => ({}));
    if (!response?.ok) setError(result.error || "账号创建失败"); else { setCredential(result.temporaryCredential); setMessage("企业管理员已创建，请立即安全交付一次性临时凭据。"); (event.currentTarget as HTMLFormElement).reset(); await reload(); }
    setBusy(false);
  }
  async function act(enterpriseId: string, member: Member, action: "reset_password" | "set_enabled") {
    const label = action === "reset_password" ? "重置密码" : member.enabled ? "停用账号" : "恢复账号";
    if (!window.confirm(`确认${label}：${member.name}？`)) return;
    setBusy(true); setError(""); setMessage(""); setCredential("");
    const response = await fetch("/api/platform/accounts", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enterpriseId, memberId: member.id, action, enabled: !member.enabled }) }).catch(() => null);
    const result = await response?.json().catch(() => ({}));
    if (!response?.ok) setError(result.error || `${label}失败`); else { if (result.temporaryCredential) setCredential(result.temporaryCredential); setMessage(`${label}成功${result.temporaryCredential ? "，请立即安全交付一次性临时凭据。" : "。"}`); await reload(); }
    setBusy(false);
  }
  async function platformAct(member: PlatformAdministrator, action: "reset_password" | "set_enabled") {
    const label = action === "reset_password" ? "重置密码" : member.enabled ? "停用账号" : "恢复账号";
    if (!window.confirm(`确认${label}：${member.name}？`)) return;
    setBusy(true); setError(""); setMessage(""); setCredential("");
    const response = await fetch("/api/platform/accounts", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scope: "platform", platformAdminId: member.id, action, enabled: !member.enabled }) }).catch(() => null);
    const result = await response?.json().catch(() => ({}));
    if (!response?.ok) setError(result.error || `${label}失败`); else { if (result.temporaryCredential) setCredential(result.temporaryCredential); setMessage(`${label}成功${result.temporaryCredential ? "，请立即安全交付一次性临时凭据。" : "。"}`); await reload(); }
    setBusy(false);
  }
  async function rescueRequest(body: Record<string, unknown>, success: string) {
    setBusy(true); setError(""); setMessage(""); setCredential("");
    const response = await fetch("/api/platform/accounts", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const result = await response?.json().catch(() => ({}));
    if (!response?.ok) setError(result.error || `${success}失败`); else { setMessage(`${success}成功。相关旧会话已失效。`); await reload(); }
    setBusy(false);
  }
  async function correctProfile(member: { name: string; email: string; identity: { id: string } | null }) {
    if (!member.identity) return;
    const name = window.prompt("修正姓名", member.name)?.trim(); if (!name) return;
    const email = window.prompt("修正登录邮箱", member.email)?.trim(); if (!email) return;
    if (!window.confirm(`确认将账号资料修正为 ${name} / ${email}？所有旧会话将失效。`)) return;
    await rescueRequest({ action: "update_profile", targetIdentityId: member.identity.id, name, email }, "账号资料修正");
  }
  async function invalidate(identityId: string | undefined) {
    if (!identityId || !window.confirm("确认使该账号所有旧会话立即失效？")) return;
    await rescueRequest({ action: "invalidate_sessions", targetIdentityId: identityId }, "会话失效");
  }
  async function correctMembership(currentEnterprise: Enterprise, member: Member) {
    const targetName = window.prompt(`目标企业名称（当前：${currentEnterprise.name}）\n可选：${enterprises.map(item => item.name).join("、")}`, currentEnterprise.name)?.trim();
    if (!targetName) return;
    const target = enterprises.find(item => item.name === targetName);
    if (!target) { setError("未找到该目标企业，请使用完整企业名称。"); return; }
    const role = window.prompt("目标角色：admin 或 sales", member.role)?.trim();
    if (role !== "admin" && role !== "sales") { setError("角色只允许 admin 或 sales。"); return; }
    if (!window.confirm(`确认将 ${member.name} 修正为 ${target.name} / ${role}？如有业务历史，系统会拒绝跨企业移动。`)) return;
    await rescueRequest({ action: "correct_membership", memberId: member.id, currentEnterpriseId: currentEnterprise.id, targetEnterpriseId: target.id, role }, "企业与角色纠错");
  }
  return <PlatformShell><header className="admin-page-heading"><span className="admin-eyebrow">账号安全</span><h1>企业账号管理</h1><p>只管理企业账号生命周期，不读取企业客户或业务数据。</p></header>
    {error ? <p className="state-message error" role="alert">{error}</p> : null}{message ? <p className="state-message success" role="status">{message}</p> : null}{credential ? <output className="temporary-credential" aria-label="一次性临时凭据">{credential}</output> : null}
    <section className="admin-card"><h2>平台管理员</h2><p className="admin-muted">平台管理员账号与企业业务数据权限分离；最后一名已启用的平台管理员不能被停用。</p><div className="admin-table-wrap"><table><thead><tr><th>用户</th><th>状态</th><th>操作</th></tr></thead><tbody>{platformAdministrators.map(member => <tr key={member.id}><td><strong>{member.name}</strong><small className="admin-user-id">{member.email}</small></td><td>{member.enabled ? member.identity?.mustChangePassword ? "待首次改密" : "已启用" : "已停用"}</td><td><div className="member-actions"><button disabled={busy} onClick={() => void correctProfile(member)}>修正资料</button><button disabled={busy} onClick={() => void platformAct(member, "set_enabled")}>{member.enabled ? "停用" : "恢复"}</button><button disabled={busy} onClick={() => void platformAct(member, "reset_password")}>重置密码</button><button disabled={busy || !member.identity} onClick={() => void invalidate(member.identity?.id)}>注销会话</button></div></td></tr>)}</tbody></table></div></section>
    <section className="admin-card"><h2>创建企业管理员</h2><form className="admin-member-form" onSubmit={event => void create(event)}><label>企业<select name="enterpriseId" required><option value="">请选择</option>{enterprises.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>姓名<input name="name" required maxLength={80} /></label><label>邮箱<input name="email" type="email" required maxLength={320} /></label><div className="admin-form-footer"><small>系统生成 24 小时有效的一次性临时凭据。</small><button className="primary" disabled={busy}>创建管理员</button></div></form></section>
    {enterprises.map(enterprise => <section className="admin-card" key={enterprise.id}><h2>{enterprise.name} <small>{enterprise.users.length} 人</small></h2><div className="admin-table-wrap"><table><thead><tr><th>用户</th><th>角色</th><th>状态</th><th>救援操作</th></tr></thead><tbody>{enterprise.users.map(member => <tr key={member.id}><td><strong>{member.name}</strong><small className="admin-user-id">{member.email}</small></td><td>{member.role}</td><td>{member.enabled ? member.identity?.mustChangePassword ? "待首次改密" : "已启用" : "已停用"}</td><td><div className="member-actions"><button disabled={busy || !member.identity} onClick={() => void correctProfile(member)}>修正资料</button><button disabled={busy} onClick={() => void correctMembership(enterprise, member)}>纠正企业/角色</button><button disabled={busy} onClick={() => void act(enterprise.id, member, "set_enabled")}>{member.enabled ? "停用" : "恢复"}</button><button disabled={busy} onClick={() => void act(enterprise.id, member, "reset_password")}>重置密码</button><button disabled={busy || !member.identity} onClick={() => void invalidate(member.identity?.id)}>注销会话</button></div></td></tr>)}</tbody></table></div></section>)}
  </PlatformShell>;
}
