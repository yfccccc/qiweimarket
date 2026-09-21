"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

type EnterpriseSummary = {
  id: string;
  name: string;
  createdAt: string;
  memberCount: number;
  activeAdministratorCount: number;
  wecomAuthorizationCount: number;
  websiteProvisionedAt: string | null;
};

export default function PlatformPage() {
  const [enterprises, setEnterprises] = useState<EnterpriseSummary[]>([]);
  const [administrator, setAdministrator] = useState<{ name: string; email: string } | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function reload() {
    const response = await fetch("/api/platform/enterprises", { cache: "no-store" });
    if (!response.ok) throw new Error(response.status === 401 ? "请使用平台管理员账号登录。" : "平台总后台暂时无法加载。");
    const result = await response.json();
    setEnterprises(result.enterprises);
    setAdministrator(result.platformAdministrator);
  }

  useEffect(() => { void reload().catch(reason => setError(reason instanceof Error ? reason.message : "加载失败")); }, []);

  async function createEnterprise(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const formElement = event.currentTarget;
    setBusy(true); setError(""); setMessage("");
    const form = new FormData(formElement);
    const response = await fetch("/api/platform/enterprises", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        enterpriseName: form.get("enterpriseName"),
        administratorName: form.get("administratorName"),
        administratorEmail: form.get("administratorEmail"),
        administratorPassword: form.get("administratorPassword")
      })
    }).catch(() => null);
    const result = await response?.json().catch(() => ({}));
    if (!response?.ok) setError(result?.error || "企业开通失败，请重试。");
    else {
      formElement.reset();
      setMessage("企业和首位企业管理员已安全开通。企微授权仍需单独完成。");
      await reload();
    }
    setBusy(false);
  }

  return <div className="admin-console platform-console">
    <a className="admin-skip" href="#platform-main">跳至页面内容</a>
    <aside className="admin-sidebar">
      <Link className="admin-brand" href="/platform">MarketClaw<span>平台总后台</span></Link>
      <nav aria-label="平台后台导航"><Link href="/platform" aria-current="page">企业管理</Link></nav>
      <Link className="admin-return" href="/">返回登录身份首页</Link>
    </aside>
    <div className="admin-workspace">
      <header className="admin-identity" aria-label="当前平台身份">
        <div><span>当前身份</span><strong>平台管理员</strong></div>
        {administrator ? <div className="admin-pack"><span>{administrator.name}</span><span>{administrator.email}</span></div> : null}
      </header>
      <main id="platform-main" className="admin-main">
        <div className="admin-page-heading"><h1>企业管理</h1><p>创建企业与首位企业管理员。平台管理员仅查看企业元信息，不能代登录或读取企业私有内容。</p></div>
        {error ? <p className="state-message error" role="alert">{error}</p> : null}
        {message ? <p className="state-message success" role="status">{message}</p> : null}
        <section className="admin-card"><h2>开通企业</h2>
          <form className="admin-member-form" onSubmit={event => void createEnterprise(event)}>
            <label>企业名称<input name="enterpriseName" required maxLength={120} autoComplete="organization" /></label>
            <label>首位管理员姓名<input name="administratorName" required maxLength={80} autoComplete="name" /></label>
            <label>首位管理员邮箱<input name="administratorEmail" type="email" required maxLength={320} autoComplete="off" /></label>
            <label>初始化密码<input name="administratorPassword" type="password" required minLength={12} maxLength={512} autoComplete="new-password" /></label>
            <div className="admin-form-footer"><small>网站账号开通不会创建或激活企业微信授权。</small><button className="primary" disabled={busy}>{busy ? "正在开通…" : "创建企业并开通管理员"}</button></div>
          </form>
        </section>
        <section className="admin-card"><h2>企业列表 <small>{enterprises.length} 家</small></h2>
          <div className="admin-table-wrap"><table><thead><tr><th>企业</th><th>成员</th><th>有效管理员</th><th>网站开通</th><th>企微授权记录</th></tr></thead>
            <tbody>{enterprises.map(enterprise => <tr key={enterprise.id}><td><strong>{enterprise.name}</strong><small className="admin-user-id">{enterprise.id}</small></td><td>{enterprise.memberCount}</td><td>{enterprise.activeAdministratorCount}</td><td>{enterprise.websiteProvisionedAt ? "已记录" : "历史/企微来源"}</td><td>{enterprise.wecomAuthorizationCount}</td></tr>)}</tbody>
          </table></div>
          {!enterprises.length ? <p className="empty-hint">尚未开通企业。</p> : null}
        </section>
      </main>
    </div>
  </div>;
}
