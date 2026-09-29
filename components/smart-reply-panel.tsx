"use client";

import { useRef } from "react";
import type { AdvisorAnalysis } from "@/lib/types";
import { SMART_REPLY_CAPABILITY } from "@/lib/smart-reply";
import styles from "./wecom-sales-workspace.module.css";

export type SmartReplyMeta = {
  autoChatReadStatus: typeof SMART_REPLY_CAPABILITY.autoChatReadStatus;
  wecomChatReadBlocker: string;
  manualFallbackStatus: typeof SMART_REPLY_CAPABILITY.manualFallbackStatus;
  sendMode: typeof SMART_REPLY_CAPABILITY.sendMode;
  autoSend: false;
  generationMode: "STANDARD" | "RULE_FALLBACK";
  intentLabel: string;
  judgment: string;
  customerContext: Record<string, string>;
  knowledgeSourceCount: number;
  weaponCount: number;
};

type Material = { id: string; title: string };

export function SmartReplyPanel({
  source,
  reply,
  analysis,
  meta,
  materials,
  busy,
  onSourceChange,
  onReplyChange,
  onGenerate,
  onCopy
}: {
  source: string;
  reply: string;
  analysis: AdvisorAnalysis | null;
  meta: SmartReplyMeta | null;
  materials: Material[];
  busy: boolean;
  onSourceChange: (value: string) => void;
  onReplyChange: (value: string) => void;
  onGenerate: () => void;
  onCopy: () => void;
}) {
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const capability = meta || SMART_REPLY_CAPABILITY;
  const contextValues = meta ? Object.values(meta.customerContext).filter(Boolean) : [];

  return <section className={`${styles.card} ${styles.smartReply}`} aria-labelledby="smart-reply-heading">
    <div className={styles.sectionHeading}>
      <div><small>智能回复 · 人工确认</small><h2 id="smart-reply-heading">客户现在说了什么，我现在该怎么回</h2></div>
      <span>{capability.sendMode === "COPY_ONLY" ? "复制发送" : capability.sendMode}</span>
    </div>

    <div className={styles.chatReadStatus} role="status" data-auto-chat-read-status={capability.autoChatReadStatus}>
      <strong>聊天自动读取暂不可用，当前为手动输入模式</strong>
      <span>{capability.wecomChatReadBlocker}</span>
    </div>

    <label htmlFor="communication">客户最新消息</label>
    <textarea
      id="communication"
      rows={5}
      maxLength={4000}
      value={source}
      onChange={event => onSourceChange(event.target.value)}
      placeholder="粘贴客户最新一句话、几句话或最近一段聊天"
    />
    <p className={styles.muted}>只处理本次粘贴内容；不会自动读取或归档完整聊天，也不会自动向客户发送。</p>
    {!analysis ? <button disabled={busy || !source.trim()} onClick={onGenerate}>{busy ? "正在生成…" : "生成推荐回复"}</button> : null}

    {analysis ? <div className={styles.smartReplyResult}>
      {meta?.generationMode === "RULE_FALLBACK" ? <p className={styles.notice} role="status">AI 暂时不可用，已保留客户消息并生成规则型安全回复。你可以继续修改、复制或重新生成。</p> : null}

      <div className={styles.replyJudgment}>
        <small>AI 判断 · {meta?.intentLabel || "继续沟通"}</small>
        <strong>{meta?.judgment || analysis.customerState}</strong>
        <span>已结合当前客户阶段与经营上下文{contextValues.length ? `（${contextValues.length} 项）` : ""}。</span>
      </div>

      <div className={styles.replyPrimary}>
        <div className={styles.sectionHeading}><div><small>最推荐的一条</small><h3>推荐回复</h3></div><span>发送前请人工核对</span></div>
        <label className={styles.srOnly} htmlFor="reply-draft">可编辑的推荐回复</label>
        <textarea ref={replyRef} id="reply-draft" rows={6} value={reply} onChange={event => onReplyChange(event.target.value)} />
        <div className={styles.actions}>
          <button disabled={!reply.trim()} onClick={onCopy}>复制回复</button>
          <button className={styles.secondary} type="button" onClick={() => replyRef.current?.focus()}>修改回复</button>
          <button className={styles.secondary} disabled={busy || !source.trim()} onClick={onGenerate}>{busy ? "正在重新生成…" : "重新生成"}</button>
        </div>
        <small>AUTO_SEND=NO；系统不会替你发送消息。</small>
      </div>

      <details className={styles.replyAlternatives}>
        <summary>查看 2 条备选表达</summary>
        <div>
          {[{ key: "short", label: "更简洁" }, { key: "detailed", label: "更完整" }].map(option => {
            const value = analysis.replies[option.key as "short" | "detailed"];
            return <article key={option.key}><h3>{option.label}</h3><p>{value}</p><button className={styles.secondary} type="button" onClick={() => onReplyChange(value)}>使用这条</button></article>;
          })}
        </div>
      </details>

      <details className={styles.replyGrounding}>
        <summary>本次回复依据</summary>
        <p>企业知识匹配：{meta?.knowledgeSourceCount || 0} 条；可用武器：{meta?.weaponCount ?? materials.length} 个。</p>
        {analysis.knowledgeCitations?.length ? <ul>{analysis.knowledgeCitations.map(citation => <li key={citation.sourceId}>{citation.name} · {citation.location}</li>)}</ul> : <p>未找到匹配知识时，仅使用客户上下文生成安全基础回复，不包含未经确认的参数、价格、交期或承诺。</p>}
        {materials.length ? <p>相关武器：{materials.map(item => item.title).join("、")}</p> : null}
      </details>
    </div> : <p className={styles.smartReplyEmpty}>粘贴客户最新消息后，系统会结合当前客户档案、最近跟进及企业可用知识生成一条可直接修改和复制的回复。</p>}
  </section>;
}
