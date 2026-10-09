"use client";

import { FormEvent, useEffect, useState } from "react";
import { PlatformShell } from "@/components/platform/platform-shell";
import { TemporaryCredentialFields, type TemporaryCredentialMode } from "@/components/admin/temporary-credential-fields";

type Member = { id: string; name: string; email: string; role: string; enabled: boolean; identity: { id: string; mustChangePassword: boolean; lastLoginAt: string | null } | null };
type Enterprise = { id: string; name: string; users: Member[] };
type PlatformAdministrator = { id: string; name: string; email: string; enabled: boolean; identity: { id: string; mustChangePassword: boolean; lastLoginAt: string | null } | null };
type ResetTarget = { scope: "platform"; id: string; name: string } | { scope: "enterprise"; id: string; enterpriseId: string; name: string };

export default function PlatformAccountsPage() {
  const [enterprises, setEnterprises] = useState<Enterprise[]>([]);
  const [platformAdministrators, setPlatformAdministrators] = useState<PlatformAdministrator[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [credential, setCredential] = useState("");
  const [busy, setBusy] = useState(false);
  const [createCredentialMode, setCreateCredentialMode] = useState<TemporaryCredentialMode>("manual");
  const [createCredential, setCreateCredential] = useState("");
  const [createCredentialConfirmation, setCreateCredentialConfirmation] = useState("");
  const [resetTarget, setResetTarget] = useState<ResetTarget | null>(null);
  const [resetCredentialMode, setResetCredentialMode] = useState<TemporaryCredentialMode>("manual");
  const [resetCredential, setResetCredential] = useState("");
  const [resetCredentialConfirmation, setResetCredentialConfirmation] = useState("");
  async function reload() {
    const response = await fetch("/api/platform/accounts", { cache: "no-store" });
    if (!response.ok) throw new Error("账号列表暂时无法加载");
    const result = await response.json(); setEnterprises(result.enterprises); setPlatformAdministrators(result.platformAdministrators);
  }
  useEffect(() => { void reload().catch(reason => setError(reason.message)); }, []);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setBusy(true); setError(""); setMessage(""); setCredential("");
    const form = new FormData(event.currentTarget);
    if (createCredentialMode === "manual" && createCredential !== createCredentialConfirmation) { setError("两次输入的临时密码不一致"); setBusy(false); return; }
    const credentialBody = createCredentialMode === "manual" ? { temporaryCredential: createCredential, confirmTemporaryCredential: createCredentialConfirmation } : {};
    const response = await fetch("/api/platform/accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enterpriseId: form.get("enterpriseId"), name: form.get("name"), email: form.get("email"), ...credentialBody }) }).catch(() => null);
    const result = await response?.json().catch(() => ({}));
    if (!response?.ok) setError(result.error || "账号创建失败"); else { setCredential(result.temporaryCredential || ""); setMessage(result.temporaryCredential ? "企业管理员已创建，请立即安全交付一次性临时凭据。" : "企业管理员已创建，手工临时密码已生效；系统未保存或返回明文。"); (event.currentTarget as HTMLFormElement).reset(); setCreateCredentialMode("manual"); setCreateCredential(""); setCreateCredentialConfirmation(""); await reload(); }
    setBusy(false);
  }
  async function act(enterpriseId: string, member: Member) {
    const label = member.enabled ? "停用账号" : "恢复账号";
    if (!window.confirm(`确认${label}：${member.name}？`)) return;
    setBusy(true); setError(""); setMessage(""); setCredential("");
    const response = await fetch("/api/platform/accounts", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enterpriseId, memberId: member.id, action: "set_enabled", enabled: !member.enabled }) }).catch(() => null);
    const result = await response?.json().catch(() => ({}));
    if (!response?.ok) setError(result.error || `${label}失败`); else { setMessage(`${label}成功。`); await reload(); }
    setBusy(false);
  }
  async function platformAct(member: PlatformAdministrator) {
    const label = member.enabled ? "停用账号" : "恢复账号";
    if (!window.confirm(`确认${label}：${member.name}？`)) return;
    setBusy(true); setError(""); setMessage(""); setCredential("");
    const response = await fetch("/api/platform/accounts", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ scope: "platform", platformAdminId: member.id, action: "set_enabled", enabled: !member.enabled }) }).catch(() => null);
    const result = await response?.json().catch(() => ({}));
    if (!response?.ok) setError(result.error || `${label}失败`); else { setMessage(`${label}成功。`); await reload(); }
    setBusy(false);
  }
  function beginReset(target: ResetTarget) {
    setResetTarget(target); setResetCredentialMode("manual"); setResetCredential(""); setResetCredentialConfirmation(""); setCredential(""); setError(""); setMessage("");
  }
  async function submitReset(event: FormEvent) {
    event.preventDefault();
    if (!resetTarget || busy) return;
    if (resetCredentialMode === "manual" && resetCredential !== resetCredentialConfirmation) { setError("两次输入的临时密码不一致"); return; }
    if (!window.confirm(`确认重置密码：${resetTarget.name}？其旧密码与旧会话将立即失效。`)) return;
    setBusy(true); setError(""); setMessage(""); setCredential("");
    const credentialBody = resetCredentialMode === "manual" ? { temporaryCredential: resetCredential, confirmTemporaryCredential: resetCredentialConfirmation } : {};
    const targetBody = resetTarget.scope === "platform" ? { scope: "platform", platformAdminId: resetTarget.id } : { enterpriseId: resetTarget.enterpriseId, memberId: resetTarget.id };
    const response = await fetch("/api/platform/accounts", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...targetBody, action: "reset_password", ...credentialBody }) }).catch(() => null);
    const result = await response?.json().catch(() => ({}));
    if (!response?.ok) setError(result.error || "重置密码失败");
    else { setCredential(result.temporaryCredential || ""); setMessage(result.temporaryCredential ? "重置密码成功，请立即安全交付一次性临时凭据。" : "重置密码成功，手工临时密码已生效；系统未保存或返回明文。"); setResetTarget(null); await reload(); }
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
    {resetTarget ? <section className="admin-card"><h2>重置 {resetTarget.name} 的密码</h2><form className="admin-member-form" onSubmit={event => void submitReset(event)}><TemporaryCredentialFields mode={resetCredentialMode} onModeChange={setResetCredentialMode} password={resetCredential} onPasswordChange={setResetCredential} confirmation={resetCredentialConfirmation} onConfirmationChange={setResetCredentialConfirmation} /><div className="admin-form-footer"><small>有效期 24 小时，首次登录必须改密；旧密码与旧会话立即失效。</small><button className="primary" disabled={busy}>{busy ? "正在设置…" : "确认重置"}</button><button type="button" disabled={busy} onClick={() => setResetTarget(null)}>取消</button></div></form></section> : null}
    <section className="admin-card"><h2>平台管理员</h2><p className="admin-muted">平台管理员账号与企业业务数据权限分离；最后一名已启用的平台管理员不能被停用。</p><div className="admin-table-wrap"><table><thead><tr><th>用户</th><th>状态</th><th>操作</th></tr></thead><tbody>{platformAdministrators.map(member => <tr key={member.id}><td><strong>{member.name}</strong><small className="admin-user-id">{member.email}</small></td><td>{member.enabled ? member.identity?.mustChangePassword ? "待首次改密" : "已启用" : "已停用"}</td><td><div className="member-actions"><button disabled={busy} onClick={() => void correctProfile(member)}>修正资料</button><button disabled={busy} onClick={() => void platformAct(member)}>{member.enabled ? "停用" : "恢复"}</button><button disabled={busy} onClick={() => beginReset({ scope: "platform", id: member.id, name: member.name })}>重置密码</button><button disabled={busy || !member.identity} onClick={() => void invalidate(member.identity?.id)}>注销会话</button></div></td></tr>)}</tbody></table></div></section>
    <section className="admin-card"><h2>创建企业管理员</h2><form className="admin-member-form" onSubmit={event => void create(event)}><label>企业<select name="enterpriseId" required><option value="">请选择</option>{enterprises.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>姓名<input name="name" required maxLength={80} /></label><label>邮箱<input name="email" type="email" required maxLength={320} /></label><TemporaryCredentialFields mode={createCredentialMode} onModeChange={setCreateCredentialMode} password={createCredential} onPasswordChange={setCreateCredential} confirmation={createCredentialConfirmation} onConfirmationChange={setCreateCredentialConfirmation} /><div className="admin-form-footer"><small>临时密码有效 24 小时；数据库只保存哈希，首次登录必须改密。</small><button className="primary" disabled={busy}>创建管理员</button></div></form></section>
    {enterprises.map(enterprise => <section className="admin-card" key={enterprise.id}><h2>{enterprise.name} <small>{enterprise.users.length} 人</small></h2><p className="admin-muted">tenantId：<code>{enterprise.id}</code></p><div className="admin-table-wrap"><table><thead><tr><th>用户</th><th>角色</th><th>状态</th><th>救援操作</th></tr></thead><tbody>{enterprise.users.map(member => <tr key={member.id}><td><strong>{member.name}</strong><small className="admin-user-id">{member.email}</small></td><td>{member.role}</td><td>{member.enabled ? member.identity?.mustChangePassword ? "待首次改密" : "已启用" : "已停用"}</td><td><div className="member-actions"><button disabled={busy || !member.identity} onClick={() => void correctProfile(member)}>修正资料</button><button disabled={busy} onClick={() => void correctMembership(enterprise, member)}>纠正企业/角色</button><button disabled={busy} onClick={() => void act(enterprise.id, member)}>{member.enabled ? "停用" : "恢复"}</button><button disabled={busy} onClick={() => beginReset({ scope: "enterprise", id: member.id, enterpriseId: enterprise.id, name: member.name })}>重置密码</button><button disabled={busy || !member.identity} onClick={() => void invalidate(member.identity?.id)}>注销会话</button></div></td></tr>)}</tbody></table></div></section>)}
  </PlatformShell>;
}
