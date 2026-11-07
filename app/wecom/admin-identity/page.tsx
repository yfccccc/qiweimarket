import { cookies } from "next/headers";
import { ADMIN_PHONE_COOKIE, readAdminPhoneVerification, type AdminVerification } from "@/lib/wecom/admin-verification-session";
import { assertAdminPhoneSponsor } from "@/lib/wecom/admin-phone-verification";
import { WecomAdminPhoneStart } from "@/components/wecom-admin-phone-start";
export const dynamic = "force-dynamic";
export const metadata = { title: "企业微信管理员核验 · MarketClaw", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default async function WecomAdminPhonePage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  let item: AdminVerification | undefined;
  try {
    const current = readAdminPhoneVerification((await cookies()).get(ADMIN_PHONE_COOKIE)?.value || "");
    await assertAdminPhoneSponsor(current);
    item = current;
  } catch { item = undefined; }
  const failed = (await searchParams).result === "failed";
  const verified = !failed && item?.phase === "verified";
  return <main className="page-shell" style={{ maxWidth: 640, margin: "0 auto", padding: "32px 20px" }}>
    <h1>企业微信管理员核验</h1>
    <dl><dt>企业</dt><dd>{item?.target.enterpriseName || "等待有效核验链接"}</dd>
      <dt>应用</dt><dd>MarketClaw</dd>
      <dt>管理员身份</dt><dd>{verified ? "已验证" : "未通过"}</dd>
      <dt>应用管理权限</dt><dd>{verified ? "有" : "未确认"}</dd></dl>
    <p>仅核验应用管理员身份，不代表企业超级管理员权限。本页面不恢复授权、不创建账号或员工绑定。</p>
    {verified ? <p role="status">核验完成，结果已关联发起核验的后台会话。请通知平台负责人。</p>
      : <><WecomAdminPhoneStart />{(failed || item?.phase === "failed") && <p role="alert">{item?.failure || "身份核验未通过。请联系平台负责人核查，不要重复安装或授权。"}</p>}</>}
  </main>;
}
