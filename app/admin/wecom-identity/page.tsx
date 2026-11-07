import { cookies } from "next/headers";
import { requirePlatformImpersonationIdentity } from "@/lib/auth-mode";
import { MARKETCLAW_SESSION_COOKIE } from "@/lib/auth/session";
import { ADMIN_VERIFICATION_COOKIE, readAdminVerification, type AdminVerification } from "@/lib/wecom/admin-verification-session";
import { installedRecoveryStillActive } from "@/lib/wecom/installed-recovery";

export const dynamic = "force-dynamic";
export default async function WecomAdministratorIdentityPage() {
  const actor = await requirePlatformImpersonationIdentity();
  const jar = await cookies();
  let item: AdminVerification | undefined;
  try { item = readAdminVerification(jar.get(ADMIN_VERIFICATION_COOKIE)?.value || "",
    jar.get(MARKETCLAW_SESSION_COOKIE)?.value || "", actor.enterpriseId); } catch { /* no verified proof */ }
  const verified = item && ["verified", "recovering", "completed"].includes(item.phase);
  const active = item?.phase === "completed" ? await installedRecoveryStillActive(item) : false;
  return <main className="page-shell" style={{ maxWidth: 640, margin: "0 auto", padding: "32px 20px" }}>
    <h1>企业微信管理员核验</h1>
    <dl>
      <dt>企业</dt><dd>{actor.enterpriseName}</dd>
      <dt>应用</dt><dd>MarketClaw</dd>
      <dt>管理员身份</dt><dd>{verified ? "已验证" : "未通过"}</dd>
      <dt>应用管理权限</dt><dd>{verified ? "有" : "未确认"}</dd>
    </dl>
    <p>此处核验的是应用管理员身份，不代表企业超级管理员权限。身份核验本身不恢复授权。</p>
    {item?.failure && <p role="alert">{item.failure}</p>}
    {!item && <form method="post" action="/api/wecom/admin-identity/start">
      <p>请在企业微信中使用本企业管理员账号，保持当前平台登录会话。</p>
      <button type="submit">核验我的应用管理员身份</button>
    </form>}
    {item?.phase === "verified" && <section aria-labelledby="recovery-heading">
      <h2 id="recovery-heading">确认恢复已安装应用的连接</h2>
      <p>企业：{actor.enterpriseName} · AgentID：{item.agentId}</p>
      <p style={{ overflowWrap: "anywhere" }}>目标 Tenant：{actor.enterpriseId}</p>
      <p>恢复当前企业与已安装 MarketClaw 的正式连接及正常业务访问。保留现有安装、员工配置、客户数据和历史授权审计。系统会再次核验腾讯当前授权与取消记录；条件不满足时拒绝恢复。</p>
      <form method="post" action="/api/wecom/admin-identity/confirm">
        <label style={{ display: "flex", alignItems: "flex-start", gap: 8 }}><input style={{ width: 18, height: 18, flexShrink: 0, marginTop: 3 }} type="checkbox" name="confirmation" value="restore-installed-authorization" required /> 我确认上述企业及恢复事项，并同意恢复连接。</label>
        <p><button style={{ minHeight: 44 }} type="submit">确认恢复本企业连接</button></p>
      </form>
    </section>}
    {item?.phase === "recovering" && <p role="status">恢复处理中。请勿重复提交。</p>}
    {item?.phase === "completed" && <p role="status">{active ? "恢复事务已完成，当前授权有效。企业微信安装和员工手机使用仍需实际验收。" : "历史恢复事务已完成，但当前授权已变化，不能认定仍然有效。请联系平台负责人。"}</p>}
    <p><a href="/admin/wecom-toolbar">返回企业微信连接</a></p>
  </main>;
}
