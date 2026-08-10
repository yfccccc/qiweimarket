"use client";

async function choose(identity: "test-sales" | "test-admin") {
  await fetch("/api/auth/test-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identity })
  });
  window.location.href = "/";
}

async function clearSession() {
  await fetch("/api/auth/test-session", { method: "DELETE" });
  window.location.reload();
}

export default function LoginPage() {
  return <main className="shell auth-shell">
    <section className="auth-card">
      <p className="eyebrow">MarketClaw</p>
      <h1>内部测试环境</h1>
      <p>本地 / 预生产测试模式不需要密码。正式环境必须使用认证登录。</p>
      <div className="auth-actions">
        <button className="primary-action" type="button" onClick={() => void choose("test-sales")}>进入销售测试</button>
        <button className="secondary-action" type="button" onClick={() => void choose("test-admin")}>进入管理员测试</button>
        <button className="link-action" type="button" onClick={() => void clearSession()}>清除测试会话</button>
      </div>
      <small>仅用于本地 / 预生产测试，正式环境必须认证登录。</small>
    </section>
  </main>;
}
