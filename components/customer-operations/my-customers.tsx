"use client";
import { useEffect, useState } from "react";
type Customer = { id: string; name: string; nextAction: string; nextFollowUpAt: string };
export function MyCustomers() {
  const [page, setPage] = useState(1), [revision, setRevision] = useState(0);
  const [data, setData] = useState<{ customers: Customer[]; hasMore: boolean } | null>(null), [error, setError] = useState("");
  useEffect(() => {
    const abort = new AbortController(); setData(null); setError("");
    fetch(`/api/customers?scope=mine&page=${page}`, { cache: "no-store", signal: abort.signal }).then(async response => {
      const result = await response.json(); if (!response.ok) throw Error(result.error); if (!abort.signal.aborted) setData(result);
    }).catch(error => { if (!abort.signal.aborted) setError(error.message); });
    return () => abort.abort();
  }, [page, revision]);
  useEffect(() => { const refresh = () => setRevision(value => value + 1); window.addEventListener("focus", refresh); return () => window.removeEventListener("focus", refresh); }, []);
  return <details><summary>我的客户 · 按当前负责人</summary><button className="secondary-action" onClick={() => setRevision(value => value + 1)}>刷新我的客户</button>
    {error ? <p role="alert">{error}</p> : !data ? <p role="status">正在加载…</p> : <>
      {data.customers.map(customer => <p key={customer.id}><a href={`/wecom-sidebar/customer-sandbox?customerId=${encodeURIComponent(customer.id)}&context=manual`}>{customer.name}</a> · {customer.nextAction || "下一步待安排"} · {customer.nextFollowUpAt ? `${new Date(customer.nextFollowUpAt).getTime() < Date.now() ? "已到期" : "待跟进"} ${new Date(customer.nextFollowUpAt).toLocaleString("zh-CN")}` : "时间待安排"}</p>)}
      {!data.customers.length && <p>暂无由你负责的客户。</p>}
      <button className="secondary-action" disabled={page === 1} onClick={() => setPage(page - 1)}>上一页客户</button><span>第 {page} 页</span><button className="secondary-action" disabled={!data.hasMore} onClick={() => setPage(page + 1)}>下一页客户</button>
    </>}
  </details>;
}
