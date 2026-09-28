"use client";

import { useEffect, useRef, useState } from "react";
import type { CustomerActiveAdvice } from "./types";
import styles from "./customer-operations.module.css";

function storageKey(customerId: string, fingerprint: string) {
  return `marketclaw:customer-advice:${customerId}:${fingerprint}`;
}

function cachedAdvice(key: string, fingerprint: string) {
  try {
    const value = sessionStorage.getItem(key);
    if (!value) return null;
    const parsed = JSON.parse(value) as CustomerActiveAdvice;
    return parsed?.contextFingerprint === fingerprint ? parsed : null;
  } catch {
    return null;
  }
}

export function CustomerAiAdvice({ customerId, fingerprint, ruleAdvice }: {
  customerId: string;
  fingerprint: string;
  ruleAdvice: CustomerActiveAdvice;
}) {
  const [advice, setAdvice] = useState(ruleAdvice);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const requestedKey = useRef("");

  async function load(refresh = false) {
    const key = storageKey(customerId, fingerprint);
    if (!refresh) {
      const cached = cachedAdvice(key, fingerprint);
      if (cached) {
        setAdvice(cached);
        return;
      }
      if (requestedKey.current === key) return;
      requestedKey.current = key;
    }
    setLoading(true);
    setMessage("");
    const response = await fetch(`/api/customers/${encodeURIComponent(customerId)}/advice`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh }),
      signal: AbortSignal.timeout(25_000)
    }).catch(() => null);
    const result = await response?.json().catch(() => null) as CustomerActiveAdvice & { error?: string } | null;
    if (!response?.ok || !result?.contextFingerprint) {
      setAdvice(ruleAdvice);
      setMessage(result?.error || "AI 建议暂时不可用，已保留规则建议。");
      setLoading(false);
      return;
    }
    setAdvice(result);
    try { sessionStorage.setItem(key, JSON.stringify(result)); } catch { /* session cache is optional */ }
    setMessage(result.mode === "ai" ? "AI 建议已更新。" : "AI 暂时不可用，当前为规则建议。");
    setLoading(false);
  }

  useEffect(() => {
    setAdvice(ruleAdvice);
    setMessage("");
    setCopied(false);
    void load(false);
    // load is intentionally keyed only by the server-derived customer fingerprint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId, fingerprint]);

  async function copyWording() {
    try {
      await navigator.clipboard.writeText(advice.suggestedWording);
      setCopied(true);
      setMessage("建议说法已复制，请核对后自行发送。");
    } catch {
      setCopied(false);
      setMessage("复制失败，请手动选择文本。");
    }
  }

  return <section className={styles.adviceSection} aria-labelledby="customer-ai-advice-heading" aria-busy={loading}>
    <div className={styles.heading}>
      <div><p className={styles.muted}>主动建议 · 单次生成</p><h3 id="customer-ai-advice-heading">AI 建议</h3></div>
      <span className={`${styles.adviceMode} ${advice.mode === "ai" ? styles.adviceModeAi : ""}`}>{advice.mode === "ai" ? "AI 建议" : "当前为规则建议"}</span>
    </div>
    {advice.missingFields.length ? <p className={styles.contextNotice}>信息仍可补充：{advice.missingFields.join("、")}。当前建议已按现有阶段生成。</p> : null}
    <dl className={styles.adviceGrid}>
      <div><dt>当前判断</dt><dd>{advice.currentJudgment}</dd></div>
      <div><dt>优先动作</dt><dd>{advice.priorityAction}</dd></div>
      <div><dt>为什么</dt><dd>{advice.reason}</dd></div>
      <div><dt>下一步</dt><dd>{advice.nextAction}</dd></div>
    </dl>
    <div className={styles.wordingBox}><small>建议说法</small><p>{advice.suggestedWording}</p></div>
    <div className={styles.adviceWeapons}>
      <small>建议使用的武器</small>
      {advice.weapons.length ? <div>{advice.weapons.map(weapon => <a key={weapon.id} href={`#customer-weapon-${encodeURIComponent(weapon.id)}`}>查看武器：{weapon.title}</a>)}</div> : <p className={styles.muted}>当前企业暂无可关联武器，建议仍可直接使用。</p>}
    </div>
    <div className={styles.weaponActions}>
      <button className="secondary-action" type="button" onClick={() => void copyWording()}>{copied ? "已复制" : "复制建议说法"}</button>
      <button className="secondary-action" type="button" disabled={loading} onClick={() => void load(true)}>{loading ? "正在生成…" : "刷新建议"}</button>
    </div>
    <p className={styles.muted} role="status" aria-live="polite">{message || (loading ? "正在结合当前客户信息生成建议；规则建议仍可直接使用。" : "建议仅供销售判断，不会自动发送或修改客户。")}</p>
  </section>;
}
