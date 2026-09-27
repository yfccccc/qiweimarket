"use client";

import { useEffect, useState } from "react";
import { PlatformShell } from "@/components/platform/platform-shell";
import { EnterpriseCreateForm } from "@/components/platform/enterprise-create-form";
import { EnterpriseLifecycleTable } from "@/components/platform/enterprise-lifecycle-table";
import type { EnterpriseCreateInput, EnterpriseLifecycleRequest, EnterpriseSummary } from "@/components/platform/enterprise-types";

const ACTION_MESSAGES: Record<EnterpriseLifecycleRequest["action"], string> = {
  update_profile: "企业运营信息已更新，到期日期已重新计算。",
  disable: "企业已停用，企业成员和现有企业会话已停止访问。",
  restore: "企业已恢复正常状态，可以重新登录和使用。",
  archive: "企业已归档，可在归档企业筛选中查询。",
  request_delete: "企业已进入删除待确认状态；本版本未删除任何数据。"
};

export default function PlatformPage() {
  const [enterprises, setEnterprises] = useState<EnterpriseSummary[]>([]);
  const [administrator, setAdministrator] = useState<{ name: string; email: string } | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [pendingId, setPendingId] = useState("");

  async function reload() {
    const response = await fetch("/api/platform/enterprises", { cache: "no-store" });
    if (!response.ok) throw new Error(response.status === 401 ? "请使用平台管理员账号登录。" : "平台总后台暂时无法加载。");
    const result = await response.json();
    setEnterprises(result.enterprises);
    setAdministrator(result.platformAdministrator);
  }

  useEffect(() => { void reload().catch(reason => setError(reason instanceof Error ? reason.message : "加载失败")); }, []);

  async function createEnterprise(input: EnterpriseCreateInput) {
    if (busy) return false;
    setBusy(true); setError(""); setMessage("");
    const response = await fetch("/api/platform/enterprises", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input)
    }).catch(() => null);
    const result = await response?.json().catch(() => ({}));
    if (!response?.ok) setError(result?.error || "企业开通失败，请重试。");
    else {
      setMessage("企业、生命周期信息和首位企业管理员已安全开通。企微授权仍需单独完成。");
      await reload();
    }
    setBusy(false);
    return Boolean(response?.ok);
  }

  async function updateLifecycle(request: EnterpriseLifecycleRequest) {
    if (pendingId) return false;
    setPendingId(request.enterpriseId); setError(""); setMessage("");
    const response = await fetch("/api/platform/enterprises", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request)
    }).catch(() => null);
    const result = await response?.json().catch(() => ({}));
    if (!response?.ok) setError(result?.error || "企业状态更新失败，请重试。");
    else {
      setMessage(ACTION_MESSAGES[request.action]);
      await reload();
    }
    setPendingId("");
    return Boolean(response?.ok);
  }

  async function enterEnterprise(enterprise: EnterpriseSummary) {
    if (pendingId) return;
    setPendingId(enterprise.id); setError(""); setMessage("");
    const response = await fetch("/api/platform/impersonation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enterpriseId: enterprise.id })
    }).catch(() => null);
    const result = await response?.json().catch(() => ({}));
    if (!response?.ok) {
      setError(result?.error || "暂时无法进入该企业，请重试。");
      setPendingId("");
      return;
    }
    window.location.assign(result.redirectTo || "/admin");
  }

  return <PlatformShell administrator={administrator}>
    <div className="admin-page-heading"><h1>企业管理</h1><p>统一管理企业开通、运营状态和服务期限。停用与归档只限制访问，企业数据、知识库和经营配置始终保留。</p></div>
    {error ? <p className="state-message error" role="alert">{error}</p> : null}
    {message ? <p className="state-message success" role="status">{message}</p> : null}
    <EnterpriseCreateForm busy={busy} onCreate={createEnterprise} />
    <EnterpriseLifecycleTable enterprises={enterprises} pendingId={pendingId} onEnter={enterEnterprise} onAction={updateLifecycle} />
  </PlatformShell>;
}
