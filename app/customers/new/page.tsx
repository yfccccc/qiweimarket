"use client";

import { FormEvent, useEffect, useState } from "react";

declare global { interface Window { wx?: { invoke: (name: string) => Promise<Record<string, unknown>> } } }

export default function NewCustomerPage() {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [wecomExternalUserId, setWecomExternalUserId] = useState("");

  useEffect(() => {
    let active = true;
    if (!window.wx?.invoke) return;
    window.wx.invoke("getCurExternalContact").then(result => {
      const value = String(result.userId || result.externalUserId || "");
      if (active && value) setWecomExternalUserId(value);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  async function createCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: form.get("name"), contact: form.get("contact"), currentConcern: form.get("currentConcern"), wecomExternalUserId })
    }).catch(() => null);
    const result = await response?.json().catch(() => null);
    if (!response?.ok || !result?.customer) {
      setSubmitting(false);
      setError(result?.error || "客户创建失败，请稍后重试。");
      return;
    }
    const params = new URLSearchParams({ businessPackId: result.customer.businessPackId, customerId: result.customer.id });
    window.location.href = `/wecom-sidebar/customer-sandbox?${params.toString()}`;
  }

  return <main className="shell tenant-entry-form-shell">
    <section className="hero compact-hero">
      <p className="eyebrow">添加第一个客户</p>
      <h1>先记录最少信息，马上开始判断</h1>
      <p>只需客户名称。联系人和当前关注点可以稍后补充，不需要业务包或技术 ID。</p>
      {wecomExternalUserId ? <small className="context-confirmation">已识别当前企微客户，保存后将自动关联。</small> : null}
    </section>
    <form className="card tenant-entry-form" onSubmit={event => void createCustomer(event)}>
      <label>客户名称<input name="name" required maxLength={120} autoFocus placeholder="例如：某某公司" /></label>
      <label>联系人或角色（选填）<input name="contact" maxLength={120} placeholder="例如：采购负责人" /></label>
      <label>当前最关心的问题（选填）<textarea name="currentConcern" maxLength={1000} placeholder="粘贴一句客户原话，进入后即可生成第一份判断。" /></label>
      {error ? <p role="alert" className="state-message error">{error}</p> : null}
      <div className="action-row"><a className="secondary-action" href="/">返回</a><button className="primary-action" disabled={submitting} type="submit">{submitting ? "正在创建…" : "创建并进入客户沙盘"}</button></div>
      <small>系统只保存你确认提交的信息，不会自动发送消息。</small>
    </form>
  </main>;
}
