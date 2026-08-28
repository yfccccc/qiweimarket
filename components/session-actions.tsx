"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";

export function SessionActions() {
  const pathname = usePathname();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (pathname === "/login") return null;

  async function logout() {
    setSubmitting(true);
    setError("");
    const response = await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    if (!response?.ok) {
      setSubmitting(false);
      setError("退出失败，请重试。");
      return;
    }
    window.location.href = "/login";
  }

  return <aside className="session-actions" aria-label="当前会话">
    <a href="/">工作台</a>
    <a href="/admin">管理</a>
    <button type="button" onClick={() => void logout()} disabled={submitting}>{submitting ? "正在退出…" : "退出登录"}</button>
    {error ? <span role="alert">{error}</span> : null}
  </aside>;
}
