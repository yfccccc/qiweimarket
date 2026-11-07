import { cookies } from "next/headers";
import { requirePlatformImpersonationIdentity } from "@/lib/auth-mode";
import { MARKETCLAW_SESSION_COOKIE } from "@/lib/auth/session";
import { ADMIN_VERIFICATION_COOKIE, readAdminVerification, type AdminVerification } from "@/lib/wecom/admin-verification-session";
import { installedRecoveryStillActive } from "@/lib/wecom/installed-recovery";
import { adminPhoneOrigin, ADMIN_PHONE_PAGE } from "@/lib/wecom/admin-phone-verification";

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
    {!item && <>
      <form method="post" action="/api/wecom/admin-identity/start">
        <p>手机无需登录平台。生成短期链接后，交给本企业应用管理员在手机企业微信中打开一次。</p>
        <input type="hidden" name="mode" value="phone" />
        <button type="submit">生成手机核验链接</button>
      </form>
      <form method="post" action="/api/wecom/admin-identity/start">
        <p>当前浏览器已同时具备平台会话和企业微信身份时，可直接核验。</p>
        <button type="submit">核验我的应用管理员身份</button>
      </form>
    </>}
    {item?.phone && item.phase === "oauth" && <section aria-label="手机核验链接">
      <p>企业：{actor.enterpriseName}</p><p style={{ overflowWrap: "anywhere" }}>目标 Tenant：{actor.enterpriseId}</p>
      {!item.phone.claimed ? <>
        <p>链接最多五分钟有效，仅使用一次；请勿公开转发。手机只核验身份，不恢复授权。</p>
        <label htmlFor="phone-verification-link">复制到管理员手机企业微信</label>
        <textarea id="phone-verification-link" readOnly rows={5} style={{ width: "100%", overflowWrap: "anywhere" }}
          value={`${adminPhoneOrigin()}${ADMIN_PHONE_PAGE}#challenge=${item.phone.invitation}`} />
      </> : <p>手机已领取核验，等待腾讯身份回调。</p>}
      <p><a href="/admin/wecom-identity">刷新核验结果</a></p>
    </section>}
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
