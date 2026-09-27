"use client";

import { useRef, type FormEvent } from "react";
import {
  ENTERPRISE_SOURCE_LABELS,
  ENTERPRISE_SOURCE_TYPES,
  ENTERPRISE_TYPE_LABELS,
  ENTERPRISE_TYPES,
  type EnterpriseSourceType,
  type EnterpriseType
} from "@/lib/platform/enterprise-lifecycle-contract";
import type { EnterpriseCreateInput } from "@/components/platform/enterprise-types";

export function EnterpriseCreateForm({ busy, onCreate }: { busy: boolean; onCreate: (input: EnterpriseCreateInput) => Promise<boolean> }) {
  const formRef = useRef<HTMLFormElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const created = await onCreate({
      enterpriseName: String(form.get("enterpriseName") || ""),
      enterpriseType: String(form.get("enterpriseType")) as EnterpriseType,
      sourceType: String(form.get("sourceType")) as EnterpriseSourceType,
      serviceDurationDays: Number(form.get("serviceDurationDays")),
      administratorName: String(form.get("administratorName") || ""),
      administratorEmail: String(form.get("administratorEmail") || ""),
      administratorPassword: String(form.get("administratorPassword") || "")
    });
    if (created) formRef.current?.reset();
  }

  return <section className="admin-card">
    <div className="platform-section-heading">
      <div><h2>开通企业</h2><p>自动记录开通日期、正常状态及到期日期；不创建计费或自动续费。</p></div>
    </div>
    <form ref={formRef} className="admin-member-form" onSubmit={event => void submit(event)}>
      <label>企业名称<input name="enterpriseName" required maxLength={120} autoComplete="organization" /></label>
      <label>企业类型<select name="enterpriseType" defaultValue="formal">{ENTERPRISE_TYPES.map(value => <option key={value} value={value}>{ENTERPRISE_TYPE_LABELS[value]}</option>)}</select></label>
      <label>企业来源<select name="sourceType" defaultValue="platform_created">{ENTERPRISE_SOURCE_TYPES.map(value => <option key={value} value={value}>{ENTERPRISE_SOURCE_LABELS[value]}</option>)}</select></label>
      <label>服务期限<select name="serviceDurationDays" defaultValue="365"><option value="30">30 天</option><option value="90">90 天</option><option value="365">365 天</option></select></label>
      <label>首位管理员姓名<input name="administratorName" required maxLength={80} autoComplete="name" /></label>
      <label>首位管理员邮箱<input name="administratorEmail" type="email" required maxLength={320} autoComplete="off" /></label>
      <label className="platform-create-password">初始化密码<input name="administratorPassword" type="password" required minLength={12} maxLength={512} autoComplete="new-password" /></label>
      <div className="admin-form-footer"><small>网站账号开通不会创建或激活企业微信授权。</small><button className="primary" disabled={busy}>{busy ? "正在开通…" : "创建企业并开通管理员"}</button></div>
    </form>
  </section>;
}
