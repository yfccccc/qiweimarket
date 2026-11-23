"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useCustomerProfile } from "./use-customer-profile";
import { CustomerWeaponSelector } from "./customer-weapon-library";
import { FollowupPlanFields } from "./followup-plan-fields";
import type { ManualFollowupResult } from "./types";
import type { FollowupDraft } from "@/lib/sales/followup-draft";
import type { FollowupPlanMode } from "@/lib/followup-confirmation";
import styles from "./customer-operations.module.css";

type EditableDraft = FollowupDraft & { planMode?: FollowupPlanMode };

function manualDraft(sourceText: string, currentStageId: string): FollowupDraft {
  return { summary: sourceText.slice(0, 1500), customerConcern: "", result: "", actionTaken: "", suggestedStageId: currentStageId, nextAction: "", followUpAt: "", pendingFacts: "", mode: "manual_fallback", provider: "", model: "" };
}

function sessionKey(memberId: string, customerId: string, sessionId: string) {
  return `marketclaw:followup-draft:v3:${memberId}:${customerId}:${sessionId || "manual"}`;
}

type StoredFollowup = { sourceText?: string; draft?: EditableDraft; requestId?: string; customerResponse?: string; status?: string };

export function CustomerManualFollowupForm({ customerId, memberId, conversationContext = "", conversationSessionId = "", customerMessage = "", compact = false, onSaved }: { customerId: string; memberId?: string; conversationContext?: string; conversationSessionId?: string; customerMessage?: string; compact?: boolean; onSaved?: (result: ManualFollowupResult) => void | Promise<void> }) {
  const { data, loading, error, reload } = useCustomerProfile(customerId);
  const [sourceText, setSourceText] = useState("");
  const [draft, setDraft] = useState<EditableDraft | null>(null);
  const [organizing, setOrganizing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [customerResponse, setCustomerResponse] = useState("");
  const [editingSource, setEditingSource] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [draftStorageKey, setDraftStorageKey] = useState("");
  const autoStarted = useRef("");
  const activeOrganizeKey = useRef("");
  const confirmationId = useRef("");
  const inFlight = useRef(false);
  const manualKey = memberId ? sessionKey(memberId, customerId, "") : "";
  useEffect(() => {
    setSourceText(""); setDraft(null); setMessage(""); setDraftStorageKey(""); setCustomerResponse(""); setEditingSource(false);
    autoStarted.current = ""; activeOrganizeKey.current = ""; confirmationId.current = "";
    setFormKey(value => value + 1);
  }, [customerId, memberId]);

  useEffect(() => {
    if (!manualKey || conversationSessionId) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(manualKey) || "null") as StoredFollowup | null;
      if (!saved?.draft) return;
      confirmationId.current = saved.requestId || crypto.randomUUID();
      setSourceText(saved.sourceText || "");
      setCustomerResponse(saved.customerResponse || "");
      setDraftStorageKey(manualKey);
      setDraft(saved.draft);
    } catch { sessionStorage.removeItem(manualKey); }
  }, [manualKey, conversationSessionId]);

  function storeDraft(key: string, source: string, next: EditableDraft, feedback: string) {
    if (key) sessionStorage.setItem(key, JSON.stringify({ sourceText: source, draft: next, requestId: confirmationId.current, customerResponse: feedback } satisfies StoredFollowup));
  }

  async function organize(sourceOverride?: string, storageKeyOverride?: string) {
    const source = (sourceOverride ?? sourceText).trim();
    if (!source) return;
    setEditingSource(false);
    const requestKey = storageKeyOverride || draftStorageKey || `manual:${Date.now()}`;
    activeOrganizeKey.current = requestKey;
    setSourceText(source);
    setOrganizing(true); setMessage("");
    const response = await fetch(`/api/customers/${encodeURIComponent(customerId)}/followups/draft`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceText: source }) }).catch(() => null);
    const result = await response?.json().catch(() => null) as { draft?: FollowupDraft; error?: string } | null;
    if (activeOrganizeKey.current !== requestKey) return;
    const key = storageKeyOverride || draftStorageKey || manualKey;
    let nextDraft: FollowupDraft;
    if (!response?.ok || !result?.draft) {
      nextDraft = manualDraft(source, data?.customer.currentStage?.id || "");
      setMessage("AI整理暂不可用，可以直接人工记录。");
    } else {
      nextDraft = result.draft;
      setMessage(result.draft.mode === "ai" ? "AI已根据本次沟通整理，请确认后保存。" : "AI整理暂不可用，可以直接人工记录。");
    }
    if (conversationContext && storageKeyOverride) {
      nextDraft = { ...nextDraft, suggestedStageId: data?.customer.currentStage?.id || "" };
      setMessage("已整理建议草稿。请填写实际沟通结果，未发送的建议不能记为已完成动作。");
    }
    nextDraft = { ...nextDraft, result: "", actionTaken: "" };
    confirmationId.current ||= crypto.randomUUID();
    setDraft(nextDraft);
    setDraftStorageKey(key);
    storeDraft(key, source, nextDraft, customerResponse);
    setOrganizing(false);
  }

  useEffect(() => {
    const source = conversationContext.trim();
    if (!data || !source || !memberId || !conversationSessionId) return;
    const key = sessionKey(memberId, customerId, conversationSessionId);
    if (autoStarted.current === key) return;
    autoStarted.current = key;
    activeOrganizeKey.current = key;
    setSourceText(source);
    setDraft(null);
    setCustomerResponse("");
    confirmationId.current = "";
    setMessage("AI正在根据当前会话整理跟进草稿…");
    setOrganizing(true);
    setDraftStorageKey(key);
    const stored = sessionStorage.getItem(key);
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as StoredFollowup;
        if (parsed.draft) {
          setSourceText(parsed.sourceText || source);
          setDraft(parsed.draft);
          setCustomerResponse(parsed.customerResponse || "");
          confirmationId.current = parsed.requestId || crypto.randomUUID();
          setMessage("AI已根据本次沟通整理，请确认后保存。");
          setOrganizing(false);
          return;
        }
        if (parsed.status === "saved") {
          setMessage("本会话跟进已保存，无需重复整理。");
          setOrganizing(false);
          return;
        }
      } catch { sessionStorage.removeItem(key); }
    }
    sessionStorage.setItem(key, JSON.stringify({ sourceText: source, status: "organizing" }));
    void organize(source, key);
  }, [conversationContext, conversationSessionId, customerId, data, memberId]);

  function update<K extends keyof EditableDraft>(key: K, value: EditableDraft[K]) { setDraft(current => {
    if (!current) return current;
    const next = { ...current, [key]: value };
    storeDraft(draftStorageKey, sourceText, next, customerResponse);
    return next;
  }); }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!draft || inFlight.current || !data) return;
    if (!draft.result.trim() || !draft.actionTaken.trim() || !customerResponse.trim()) {
      setMessage("请填写实际动作、实际结果和客户反馈，再确认保存。"); return;
    }
    const form = new FormData(event.currentTarget);
    inFlight.current = true;
    confirmationId.current ||= crypto.randomUUID();
    storeDraft(draftStorageKey, sourceText, draft, customerResponse);
    setSaving(true); setMessage("");
    const response = await fetch(`/api/customers/${encodeURIComponent(customerId)}/followups`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      content: sourceText.trim() || customerMessage,
      requestId: confirmationId.current,
      expectedOwnerUserId: data.customer.owner?.id ?? null,
      summary: draft.summary,
      customerConcern: draft.customerConcern,
      result: draft.result,
      customerResponse,
      actionTaken: draft.actionTaken,
      planMode: draft.planMode ?? "keep",
      nextAction: draft.planMode === "update" ? draft.nextAction : "",
      followUpAt: draft.planMode === "update" ? draft.followUpAt : "",
      currentStageId: draft.suggestedStageId,
      pendingFacts: draft.pendingFacts,
      organizedDraftMode: draft.mode,
      arsenalIds: form.getAll("arsenalIds")
    }) }).catch(() => null);
    const result = await response?.json().catch(() => null) as ManualFollowupResult & { error?: string; code?: string } | null;
    inFlight.current = false;
    setSaving(false);
    if (!response?.ok || !result?.record) {
      setMessage(result?.error || "跟进记录保存失败，请稍后重试。");
      if (result?.code === "FOLLOWUP_OWNER_CHANGED") await reload();
      return;
    }
    if (draftStorageKey === manualKey && manualKey) sessionStorage.removeItem(manualKey);
    else if (draftStorageKey) sessionStorage.setItem(draftStorageKey, JSON.stringify({ status: "saved" }));
    confirmationId.current = "";
    setSourceText(""); setDraft(null); setCustomerResponse(""); setEditingSource(false); setFormKey(value => value + 1);
    setMessage(draft.planMode === "cancel" ? "跟进记录已保存，原计划已取消。" :
      draft.planMode === "update" ? (result.record.followUpAt ? "跟进记录已保存，客户下一步已同步更新。" : "跟进记录已保存，下一次时间待补。") :
      "跟进记录已保存，现有计划保持不变。");
    await Promise.allSettled([reload(), onSaved?.(result)]);
  }

  if (loading) return <section className={styles.panel} aria-busy="true"><p className={styles.muted}>正在准备跟进记录…</p></section>;
  if (error || !data) return <section className={styles.panel}><p role="alert" className={`${styles.message} ${styles.error}`}>{error || "跟进表单不可用"}</p><button className="secondary-action" type="button" onClick={() => void reload()}>重试</button></section>;

  const { customer, options } = data;
  const hasConversationContext = Boolean(conversationContext.trim() && conversationSessionId);
  function beginManual() {
    activeOrganizeKey.current = "";
    setOrganizing(false);
    const key = draftStorageKey || manualKey;
    const next = manualDraft((sourceText || customerMessage).trim(), customer.currentStage?.id || "");
    confirmationId.current ||= crypto.randomUUID();
    setDraftStorageKey(key);
    storeDraft(key, sourceText, next, customerResponse);
    setDraft(next);
    setEditingSource(false);
    setMessage("已进入人工记录，可以直接填写并保存。原文单独保留。");
  }
  return <section className={styles.panel}>
    <div className={styles.heading}><div>{!compact && <p className={styles.muted}>先整理草稿 · 确认后才正式保存</p>}<h2>记录本次跟进</h2></div></div>
    {!draft ? hasConversationContext && !editingSource ? <div className={styles.form} aria-busy={organizing}>{!message && <p className={styles.muted}>正在准备跟进草稿…</p>}{organizing && <button className="secondary-action" type="button" onClick={beginManual}>直接人工记录</button>}</div> : <div className={styles.form}>
      <label>{compact ? "已发生的沟通内容" : "输入或粘贴本次沟通内容"}<textarea aria-label={compact ? "已发生的沟通内容" : "输入或粘贴本次沟通内容"} rows={compact ? 4 : 7} maxLength={4000} value={sourceText} onChange={event => setSourceText(event.target.value)} placeholder="只记录真实沟通，不将 AI 建议记为事实" /></label>
      <p className={styles.muted}>{compact ? "人工确认后才保存，不自动记录。" : "AI整理只生成可编辑草稿，不会新增正式跟进，也不会改变客户阶段。"}</p>
      <div className={styles.actions}><button className="primary-action" type="button" disabled={organizing || !sourceText.trim()} onClick={() => void organize()}>{organizing ? "正在整理…" : "AI整理"}</button><button className="secondary-action" type="button" disabled={!sourceText.trim()} onClick={beginManual}>直接人工记录</button></div>
    </div> : <form key={`${customerId}-${formKey}`} className={styles.form} onSubmit={event => void save(event)}>
      <p className={styles.muted}>本条跟进将写入：{customer.name} · 下次负责人：{customer.owner?.name || "待管理员分配"}{customer.owner?.enabled === false ? "（已停用，待交接）" : ""}</p>
      {customerMessage && <details><summary>核对客户原话</summary><p>{customerMessage}</p></details>}
      <label>本次沟通摘要<textarea required rows={compact ? 3 : 4} maxLength={1500} value={draft.summary} onChange={event => update("summary", event.target.value)} /></label>
      <div className={styles.grid}>
        {!compact && <label>客户当前关注点<textarea rows={3} maxLength={1500} value={draft.customerConcern} onChange={event => update("customerConcern", event.target.value)} /></label>}
        <label>本次实际结果<textarea required rows={3} maxLength={1500} value={draft.result} onChange={event => update("result", event.target.value)} placeholder="例如：已回复，客户尚未确认；不要粘贴未发送的 AI 建议" /></label>
        <label>实际动作<textarea required rows={3} maxLength={1500} value={draft.actionTaken} onChange={event => update("actionTaken", event.target.value)} placeholder="只填写确实发生的动作" /></label>
        <label>客户反馈<textarea required rows={3} maxLength={2000} value={customerResponse} onChange={event => { const feedback = event.target.value; setCustomerResponse(feedback); storeDraft(draftStorageKey, sourceText, draft, feedback); }} placeholder="如客户尚未反馈，请明确填写“未反馈”" /></label>
        {!compact && <label>建议客户阶段<select value={draft.suggestedStageId} onChange={event => update("suggestedStageId", event.target.value)}><option value="">保持当前阶段</option>{options.stages.map(stage => <option key={stage.id} value={stage.id} disabled={!stage.enabled && stage.id !== customer.currentStage?.id}>{stage.label}{stage.enabled ? "" : "（已停用）"}</option>)}</select></label>}
        <FollowupPlanFields mode={draft.planMode ?? "keep"} nextAction={draft.nextAction} followUpAt={draft.followUpAt}
          currentAction={customer.nextAction} currentTime={customer.nextFollowUpAt}
          onModeChange={value => update("planMode", value)} onActionChange={value => update("nextAction", value)} onTimeChange={value => update("followUpAt", value)} />
        {!compact && <label>待确认事实<textarea rows={3} maxLength={1500} value={draft.pendingFacts} onChange={event => update("pendingFacts", event.target.value)} /></label>}
      </div>
      {compact ? <details open={draft.mode === "ai" || Boolean(draft.customerConcern || draft.actionTaken || draft.pendingFacts) || draft.suggestedStageId !== (customer.currentStage?.id || "")}><summary>核对其他记录字段</summary>
        <label>客户当前关注点<textarea rows={2} maxLength={1500} value={draft.customerConcern} onChange={event => update("customerConcern", event.target.value)} /></label>
        <label>建议客户阶段<select value={draft.suggestedStageId} onChange={event => update("suggestedStageId", event.target.value)}><option value="">保持当前阶段</option>{options.stages.map(stage => <option key={stage.id} value={stage.id} disabled={!stage.enabled && stage.id !== customer.currentStage?.id}>{stage.label}{stage.enabled ? "" : "（已停用）"}</option>)}</select></label>
        <label>待确认事实<textarea rows={2} maxLength={1500} value={draft.pendingFacts} onChange={event => update("pendingFacts", event.target.value)} /></label>
        <CustomerWeaponSelector weapons={options.weapons} currentStageId={draft.suggestedStageId || customer.currentStage?.id || ""} />
      </details> : <CustomerWeaponSelector weapons={options.weapons} currentStageId={draft.suggestedStageId || customer.currentStage?.id || ""} />}
      <div className={styles.actions}><button className="primary-action" type="submit" disabled={saving || organizing || !draft.summary.trim() || !draft.result.trim() || !draft.actionTaken.trim() || !customerResponse.trim() || (draft.planMode === "update" && !draft.nextAction.trim())}>{saving ? "正在保存…" : "确认实际跟进并保存"}</button><button className="secondary-action" type="button" disabled={saving || organizing} onClick={() => void organize(sourceText, draftStorageKey)}>{organizing ? "正在整理…" : "重新整理"}</button><button className="secondary-action" type="button" disabled={saving || organizing} onClick={() => { setDraft(null); setEditingSource(true); setMessage(""); }}>返回修改原文</button></div>
    </form>}
    {message ? <p role={message.startsWith("跟进记录已") || message.startsWith("AI已") || message.startsWith("AI正在") || message.startsWith("本会话") ? "status" : "alert"} className={`${styles.message} ${message.includes("暂不可用") ? styles.error : ""}`}>{message}</p> : null}
  </section>;
}
