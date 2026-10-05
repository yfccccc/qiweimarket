"use client";

import { useRef } from "react";
import styles from "./wecom-sales-workspace.module.css";

export type CurrentReply = {
  smartReplyId: string;
  messageId: string;
  reused: boolean;
  analysis: {
    intentLabel: string;
    judgment: string;
    recommendedReply: string;
    nextAction: string;
    risk: string;
  };
};

export function SmartReplyPanel({
  status,
  reply,
  result,
  errorCode,
  busy,
  onReplyChange,
  onRegenerate,
  onDiscard,
  onConfirmSend
}: {
  status: "loading" | "waiting" | "ready" | "blocked" | "error";
  reply: string;
  result: CurrentReply | null;
  errorCode: string;
  busy: boolean;
  onReplyChange: (value: string) => void;
  onRegenerate: () => void;
  onDiscard: () => void;
  onConfirmSend: () => void;
}) {
  const replyRef = useRef<HTMLTextAreaElement>(null);
  return <section className={`${styles.card} ${styles.smartReply}`} aria-labelledby="smart-reply-heading" aria-busy={status === "loading" || busy}>
    <div className={styles.sectionHeading}>
      <div><small>智能回复 · 当前企业微信会话</small><h2 id="smart-reply-heading">客户消息自动识别，确认后发送</h2></div>
      <span>人工确认发送</span>
    </div>

    {status === "loading" && <div className={styles.chatReadStatus} role="status"><strong>正在分析客户最新消息…</strong><span>系统正在读取当前客户的新消息，并结合客户档案与企业知识生成回复。</span></div>}
    {status === "waiting" && <div className={styles.chatReadStatus} role="status"><strong>等待当前客户的新消息</strong><span>无需粘贴；客户新消息到达后会自动分析。</span></div>}
    {status === "blocked" && <div className={styles.error} role="alert" data-error-code={errorCode}><strong>当前会话暂时无法自动读取</strong><span>{errorCode === "BLOCKED_DATAZONE_PERMISSION" ? "DataZone 权限尚未开通（48002）。" : "请从企业微信外部单聊工具栏打开，并确认当前客户身份可验证。"}</span></div>}
    {status === "error" && <div className={styles.error} role="alert" data-error-code={errorCode}><strong>智能回复暂时不可用</strong><span>已保留现有回复（如有），请稍后重试；系统不会自动发送。</span></div>}

    {result && <div className={styles.smartReplyResult}>
      <div className={styles.replyJudgment}>
        <small>客户意图 · {result.analysis.intentLabel}</small>
        <strong>{result.analysis.judgment}</strong>
        <span>{result.reused ? "客户没有新消息，沿用上一条已生成结果。" : "已结合当前客户上下文与企业可用知识。"}</span>
      </div>
      <div className={styles.replyPrimary}>
        <div className={styles.sectionHeading}><div><small>最推荐的一条</small><h3>推荐回复</h3></div><span>发送前请人工核对</span></div>
        <label className={styles.srOnly} htmlFor="reply-draft">可编辑的推荐回复</label>
        <textarea ref={replyRef} id="reply-draft" rows={6} maxLength={1000} value={reply} onChange={event => onReplyChange(event.target.value)} />
        <div className={styles.actions}>
          <button disabled={busy || !reply.trim()} onClick={onConfirmSend}>{busy ? "正在发送…" : "确认发送到当前会话"}</button>
          <button className={styles.secondary} type="button" disabled={busy} onClick={() => replyRef.current?.focus()}>修改</button>
          <button className={styles.secondary} type="button" disabled={busy} onClick={onRegenerate}>重新生成</button>
          <button className={styles.secondary} type="button" disabled={busy} onClick={onDiscard}>放弃</button>
        </div>
        <small>CONFIRM_REQUIRED=YES；AUTO_SEND=NO。只有点击确认后才调用企业微信发送接口。</small>
      </div>
      <details className={styles.replyGrounding}>
        <summary>查看判断依据与下一步</summary>
        <p><strong>下一步：</strong>{result.analysis.nextAction}</p>
        <p><strong>风险：</strong>{result.analysis.risk}</p>
      </details>
    </div>}
  </section>;
}
