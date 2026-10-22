"use client";
import { FormEvent, useEffect, useState, useRef } from "react";
import styles from "./customer-operations.module.css";
type Member = { id: string; name: string; enabled?: boolean };
type Assignment = { owner: Member | null; createdBy: Member | null; assignmentVersion: number; canAssign: boolean; members: Member[]; total: number; events: { id: string; fromName: string; toName: string; actorName: string; createdAt: string; note: string }[] };
export function CustomerAssignment({ customerId }: { customerId: string }) {
  const [data, setData] = useState<Assignment | null>(null), [page, setPage] = useState(1), [revision, setRevision] = useState(0);
  const [message, setMessage] = useState(""), [saving, setSaving] = useState(false);
  const attempt = useRef<{ signature: string; id: string } | null>(null);
  useEffect(() => { setPage(1); attempt.current = null; setMessage(""); }, [customerId]);
  useEffect(() => {
    const abort = new AbortController(); setData(null);
    fetch(`/api/customers/${encodeURIComponent(customerId)}/assignment?page=${page}`, { cache: "no-store", signal: abort.signal })
      .then(async response => { const result = await response.json(); if (!response.ok) throw Error(result.error); if (!abort.signal.aborted) setData(result); })
      .catch(error => { if (!abort.signal.aborted) setMessage(error.message || "负责人加载失败"); });
    return () => abort.abort();
  }, [customerId, page, revision]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!data || saving) return;
    const form = new FormData(event.currentTarget);
    const input = { ownerUserId: form.get("ownerUserId"), expectedVersion: data.assignmentVersion, note: form.get("note") };
    const signature = JSON.stringify(input);
    if (attempt.current?.signature !== signature) attempt.current = { signature, id: crypto.randomUUID() };
    setSaving(true); setMessage("");
    const response = await fetch(`/api/customers/${encodeURIComponent(customerId)}/assignment`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...input, requestId: attempt.current.id }) }).catch(() => null);
    const result = await response?.json().catch(() => null);
    setSaving(false);
    if (!response?.ok) { setMessage(result?.error || "请求未确认，可重试；不会重复交接。"); return; }
    attempt.current = null; setMessage("负责人已确认，原计划时间及历史记录保留。"); setPage(1); setRevision(value => value + 1);
  }
  return <section className={styles.form} aria-label="客户负责人及交接">
    {data && <><p><strong>当前负责人：{data.owner?.name || "待分配"}{data.owner?.enabled === false ? "（已停用，待调整）" : ""}</strong> · 建档人：{data.createdBy?.name || "历史未记录"}</p>
      <p className={styles.muted}>企业内部共享查看保持不变。客户级下一步由当前负责人承接，个人草稿及协作事项不自动改派。新建客户由建档成员负责。</p>
      {data.canAssign && <details><summary>分配 / 调整负责人</summary><form className={styles.form} onSubmit={event => void save(event)}><fieldset className={styles.grid} disabled={saving}>
        <label>新负责人<select aria-label="新负责人" name="ownerUserId" required defaultValue={data.owner?.id || ""}><option value="">选择有效成员</option>{data.members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
        <label>交接说明（可选）<textarea name="note" maxLength={1000} /></label></fieldset><button className="primary-action" disabled={saving}>{saving ? "正在交接…" : "确认分配"}</button></form></details>}
      <details><summary>管理交接记录 · 共 {data.total} 条</summary>{data.events.map(event => <article key={event.id} className={styles.historyEntry}><p>{event.fromName} → {event.toName}</p><p>{event.actorName} · {new Date(event.createdAt).toLocaleString("zh-CN")}</p>{event.note && <p>{event.note}</p>}</article>)}
        <div className={styles.actions}><button className="secondary-action" disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页交接</button><span>第 {page} 页</span><button className="secondary-action" disabled={page * 10 >= data.total} onClick={() => setPage(page + 1)}>下一页交接</button></div>
      </details></>}
    <p role="status">{message || (!data ? "正在加载负责人…" : "")}</p><button className="secondary-action" disabled={saving} onClick={() => setRevision(value => value + 1)}>刷新负责人</button>
  </section>;
}
