"use client";

import { FormEvent, useEffect, useState } from "react";
import { useCustomerProfile } from "./use-customer-profile";
import { CustomerWeaponSelector } from "./customer-weapon-library";
import type { ManualFollowupResult } from "./types";
import styles from "./customer-operations.module.css";

function localDateTime(value: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function CustomerManualFollowupForm({ customerId, onSaved }: {
  customerId: string;
  onSaved?: (result: ManualFollowupResult) => void | Promise<void>;
}) {
  const { data, loading, error, reload } = useCustomerProfile(customerId);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [formKey, setFormKey] = useState(0);

  useEffect(() => { setMessage(""); setFormKey(value => value + 1); }, [customerId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setMessage("");
    const response = await fetch(`/api/customers/${encodeURIComponent(customerId)}/followups`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: form.get("content"),
        actionTaken: form.get("actionTaken"),
        nextAction: form.get("nextAction"),
        followUpAt: form.get("followUpAt"),
        currentStageId: form.get("currentStageId"),
        arsenalIds: form.getAll("arsenalIds")
      })
    }).catch(() => null);
    const result = await response?.json().catch(() => null) as ManualFollowupResult & { error?: string } | null;
    if (!response?.ok || !result?.record) {
      setMessage(result?.error || "跟进记录保存失败，请稍后重试。");
      setSaving(false);
      return;
    }
    await onSaved?.(result);
    await reload();
    setSaving(false);
    setFormKey(value => value + 1);
    setMessage("跟进记录已保存，客户下一步已同步更新。");
  }

  if (loading) return <section className={styles.panel} aria-busy="true"><p className={styles.muted}>正在准备跟进记录…</p></section>;
  if (error || !data) return <section className={styles.panel}><p role="alert" className={`${styles.message} ${styles.error}`}>{error || "跟进表单不可用"}</p><button className="secondary-action" type="button" onClick={() => void reload()}>重试</button></section>;

  const { customer, options } = data;
  return <form key={`${customerId}-${formKey}`} className={`${styles.panel} ${styles.form}`} onSubmit={event => void save(event)}>
    <div className={styles.heading}><div><p className={styles.muted}>人工确认 · 不调用 AI</p><h2>新增跟进记录</h2></div></div>
    <p className={styles.muted}>保存后生成唯一正式 BattleRecord，并在同一事务中更新客户阶段、下一步和跟进时间。</p>
    <label>本次跟进内容<textarea name="content" required maxLength={4000} rows={4} placeholder="记录客户原话、沟通结论或本次进展" /></label>
    <div className={styles.grid}>
      <label>实际动作<textarea name="actionTaken" maxLength={1500} rows={2} placeholder="例如：发送样品并确认验收标准" /></label>
      <label>客户推进阶段<select name="currentStageId" defaultValue={customer.currentStage?.id || ""}><option value="">保持阶段待确认</option>{options.stages.map(stage => <option key={stage.id} value={stage.id} disabled={!stage.enabled && stage.id !== customer.currentStage?.id}>{stage.label}{stage.enabled ? "" : "（已停用）"}</option>)}</select></label>
      <label className={styles.wide}>下一步动作<textarea name="nextAction" required maxLength={2000} rows={2} defaultValue={customer.nextAction} /></label>
      <label>下次跟进时间<input name="followUpAt" type="datetime-local" defaultValue={localDateTime(customer.nextFollowUpAt)} /></label>
    </div>
    <CustomerWeaponSelector weapons={options.weapons} currentStageId={customer.currentStage?.id || ""} />
    {message ? <p role={message.startsWith("跟进记录已") ? "status" : "alert"} className={`${styles.message} ${message.startsWith("跟进记录已") ? "" : styles.error}`}>{message}</p> : null}
    <div className={styles.actions}><button className="primary-action" type="submit" disabled={saving}>{saving ? "正在保存…" : "保存跟进记录"}</button></div>
  </form>;
}
