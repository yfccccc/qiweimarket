"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ReportPagination, useReportData, useReportQuery } from "@/components/customer-reports/report-controls";
import type { BatchCustomerList, BatchCustomerPreview } from "@/lib/customer-batch-handover";
import styles from "./customer-batch-assignment.module.css";

const endpoint = "/api/admin/customer-assignments/batch";
const filterNames = ["owner", "source", "tag", "stage"] as const;
const sourceNames: Record<string, string> = {
  wecom: "企业微信", manual: "手动建档（未细分）", "manual:exhibition": "展会", "manual:phone": "电话",
  "manual:referral": "转介绍", "manual:existing": "老客户", "manual:other": "其他", missing: "未填写来源"
};
type Issue = { error: string; code?: string; customers?: { id: string; name?: string }[] };
type PreviewRow = BatchCustomerPreview["rows"][number];

async function post<T>(body: object): Promise<T> {
  const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw result;
  return result;
}

function CustomerFacts({ row }: { row: PreviewRow }) {
  const source = row.source || "missing";
  return <><strong>{row.name}</strong><small>{[row.currentStage?.label || row.stage, sourceNames[source] ?? source, ...row.tagAssignments.map(({ tag }) => tag.name)].filter(Boolean).join(" · ")}</small></>;
}

function ownerLabel(row: PreviewRow) {
  return row.owner ? `${row.owner.name}${row.owner.enabled ? "" : "（已停用）"}` : "未分配";
}

export function CustomerBatchAssignment() {
  const query = useReportQuery(endpoint);
  const { data, error } = useReportData<BatchCustomerList>(query.url, query.revision);
  const [checked, setChecked] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const [recipient, setRecipient] = useState("");
  const [preview, setPreview] = useState<BatchCustomerPreview | null>(null);
  const [issue, setIssue] = useState<Issue | null>(null);
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const filters = Object.fromEntries(filterNames.map(name => [name, query.query.get(name) ?? ""]));
  const filterKey = JSON.stringify(filters);
  const count = all ? data?.total ?? 0 : checked.length;

  useEffect(() => { setChecked([]); setAll(false); }, [filterKey]);
  useEffect(() => { if (preview) previewHeading.current?.focus(); }, [preview]);

  function setFilter(name: string, value: string) {
    setIssue(null);
    setSuccess("");
    query.change({ [name]: value });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setIssue(null);
    setSuccess("");
    setBusy(true);
    try {
      if (!preview) {
        setPreview(await post<BatchCustomerPreview>({ action: "preview", ownerUserId: recipient,
          selection: all ? { filters } : { customerIds: checked } }));
        return;
      }
      const result = await post<{ count: number; unchanged: number }>({ action: "commit", token: preview.token });
      setSuccess(`已完成 ${result.count} 位客户的分配${result.unchanged ? `，${result.unchanged} 位保持原负责人` : ""}。`);
      setChecked([]);
      setAll(false);
      setPreview(null);
      query.change({ page: "1" });
      query.refresh();
      heading.current?.focus();
    } catch (error) {
      setIssue(error && typeof error === "object" && "error" in error ? error as Issue : { error: "服务暂不可用，请重试。" });
    } finally {
      setBusy(false);
    }
  }

  function returnToList() {
    const refresh = issue?.code === "ASSIGNMENT_CONFLICT" || issue?.code === "INVALID_OWNER" || issue?.code === "PREVIEW_EXPIRED";
    setIssue(null);
    setPreview(null);
    if (refresh) query.refresh();
    heading.current?.focus();
  }

  return <section className={styles.page} aria-labelledby="assignment-title">
    <header className={styles.heading}>
      <div><h1 id="assignment-title" ref={heading} tabIndex={-1}>批量分配 / 批量交接</h1><p>筛选或勾选客户，选择接收负责人，核对预览后确认。</p></div>
      <Link href="/admin#customer-list">返回客户名单</Link>
    </header>
    {success && <p role="status" className={styles.success}>{success}</p>}
    {error && !preview && <p role="alert">{error} <button type="button" onClick={query.refresh}>重试</button></p>}
    {issue && <div role="alert" className={styles.error}>
      <p>{issue.error}</p>
      {Boolean(issue.customers?.length) && <ul>{issue.customers?.map(customer => <li key={customer.id}>
        {customer.name || preview?.rows.find(row => row.id === customer.id)?.name || `客户 ${customer.id}`}
      </li>)}</ul>}
    </div>}
    {preview ? <form className={styles.panel} onSubmit={submit}>
      <h2 ref={previewHeading} tabIndex={-1}>交接预览</h2>
      <p>接收负责人：<strong>{preview.owner.name}</strong> · 将分配 {preview.count} 位客户{preview.unchanged ? `，${preview.unchanged} 位保持原负责人` : ""}。</p>
      <ul className={styles.rows} aria-label="交接预览名单">{preview.rows.map(row => <li key={row.id} className={styles.previewRow}>
        <div><CustomerFacts row={row} /></div>
        <span>{ownerLabel(row)}{row.ownerUserId === preview.owner.id ? " · 保持不变" : ` → ${preview.owner.name}`}</span>
      </li>)}</ul>
      <div className={styles.controls}>
        <button type="button" className="secondary" onClick={returnToList} disabled={busy}>返回修改</button>
        <button className="primary" disabled={busy || preview.count === 0 || ["ASSIGNMENT_CONFLICT", "PREVIEW_EXPIRED", "INVALID_OWNER"].includes(issue?.code ?? "")}>
          {busy ? "正在提交…" : `确认分配 ${preview.count} 位客户`}
        </button>
      </div>
    </form> : <>
      {!data && !error && <p role="status">正在读取客户名单…</p>}
      {data && <form className={styles.panel} onSubmit={submit}>
        <fieldset disabled={busy}>
          <legend>筛选客户</legend>
          <div className={styles.filters}>
            <label>当前负责人<select value={filters.owner} onChange={event => setFilter("owner", event.target.value)}>
              <option value="">全部负责人</option><option value="unassigned">未分配负责人</option>
              {data.owners.map(member => <option key={member.id} value={member.id}>{member.name}{member.enabled ? "" : "（已停用）"}</option>)}
            </select></label>
            <label>客户来源<select value={filters.source} onChange={event => setFilter("source", event.target.value)}>
              <option value="">全部来源</option>{data.sources.map(source => <option key={source} value={source}>{sourceNames[source] ?? source}</option>)}
            </select></label>
            <label>客户标签<select value={filters.tag} onChange={event => setFilter("tag", event.target.value)}>
              <option value="">全部标签</option>{data.tags.map(tag => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
            </select></label>
            <label>客户阶段<select value={filters.stage} onChange={event => setFilter("stage", event.target.value)}>
              <option value="">全部阶段</option>{data.stages.map(stage => <option key={stage.id} value={stage.id}>{stage.name}</option>)}
            </select></label>
          </div>
          <div className={styles.controls}>
            <button type="button" className="secondary" onClick={() => setFilter("owner", filters.owner === "unassigned" ? "" : "unassigned")}>
              {filters.owner === "unassigned" ? "取消仅看未分配" : "仅看未分配"}
            </button>
            <button type="button" className="secondary" disabled={!data.total || all || data.total > data.maxCustomers} onClick={() => { setChecked([]); setAll(true); }}>全选当前筛选结果</button>
            <button type="button" className="secondary" disabled={!all && !checked.length} onClick={() => { setChecked([]); setAll(false); }}>清空选择</button>
          </div>
          <p role="status">已选 {count} 位客户{all && data.total > data.pageSize ? "（含其他页）" : ""}。{data.total > data.maxCustomers ? ` 单批最多 ${data.maxCustomers} 位，可缩小范围或手动勾选。` : ""}</p>
          <div className={styles.pageNav}><ReportPagination {...data} onPage={page => query.change({ page: String(page) })} /></div>
          {data.rows.length ? <ul className={styles.rows} aria-label="可分配客户">
            {data.rows.map(row => <li key={row.id}><label className={styles.selectRow}>
              <input type="checkbox" checked={all || checked.includes(row.id)} disabled={all} onChange={event => {
                const selected = event.target.checked;
                setChecked(current => selected ? [...current, row.id] : current.filter(id => id !== row.id));
              }} />
              <span><CustomerFacts row={row} /></span><span>{ownerLabel(row)}</span>
            </label></li>)}
          </ul> : <p>当前筛选下没有客户。</p>}
          <div className={styles.transfer}>
            <label>接收负责人<select value={recipient} onChange={event => setRecipient(event.target.value)} required>
              <option value="">请选择负责人</option>{data.recipients.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
            </select></label>
            <div className={styles.controls}>
              {filters.owner === "unassigned" && data.recipients.some(member => member.id === data.actorId) &&
                <button type="button" className="secondary" onClick={() => setRecipient(data.actorId)}>认领给我</button>}
              <button className="primary" disabled={!count || count > data.maxCustomers || !data.recipients.some(member => member.id === recipient)}>
                {busy ? "正在生成预览…" : "预览交接"}
              </button>
            </div>
          </div>
        </fieldset>
      </form>}
    </>}
  </section>;
}
