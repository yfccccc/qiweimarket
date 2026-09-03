"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ArsenalEnvelope } from "@/lib/integration/arsenal-envelope-v1";
type Item = {id:string; title:string; status:string; sourceAssetId:string; version:number; checksum:string; expiresAt:string; envelope:ArsenalEnvelope|null};
const labels: Record<string,string> = {draft:"待人工审核",published:"可用于沟通",disabled:"已停用",withdrawn:"已撤回",expired:"已到期",superseded:"已有新版本"};
export function ContentSupplyArsenal() {
  const [items,setItems] = useState<Item[]>([]), [canReview,setCanReview] = useState(false), [loading,setLoading] = useState(true);
  const [error,setError] = useState(""), [notice,setNotice] = useState(""), [confirmed,setConfirmed] = useState<Record<string,boolean>>({});
  const [busy,setBusy] = useState(""), [copied,setCopied] = useState<{id:string;operationId:string}|null>(null);
  const running = useRef(false);
  const load = useCallback(async () => {
    try { const response = await fetch("/api/arsenal/content-supply",{cache:"no-store"}); if (!response.ok) throw new Error("来源资料暂时不可用，请刷新重试。");
      const data = await response.json(); setItems(data.items); setCanReview(data.canReview); setError("");
    } catch(error) { setError(error instanceof Error ? error.message : "读取失败"); } finally { setLoading(false); }
  },[]);
  useEffect(() => { void load(); const timer = setInterval(() => void load(),15000); return () => clearInterval(timer); },[load]);
  async function action(item:Item, action:string) {
    if (running.current) return;
    running.current = true; setBusy(item.id); setError(""); setNotice("");
    try {
      const response = await fetch("/api/arsenal/content-supply",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({id:item.id,action,confirmed:confirmed[item.id] === true,operationId:copied?.id === item.id ? copied.operationId : undefined})});
      const result = await response.json(); if (!response.ok) throw new Error("操作被拒绝，请刷新核对审核、授权或有效期。");
      if (action === "PREPARE_COPY") {
        await navigator.clipboard.writeText(result.body);
        setCopied({id:item.id,operationId:result.operationId});
        setNotice("已复制到本地剪贴板。请确认实际复制操作；没有向客户发送。");
      } else if (action === "CONFIRM_COPY") { setCopied(null); setNotice("已记录人工确认的复制使用；未发送任何消息。"); }
      else setNotice("已人工审核启用。场景推荐将在刷新后使用此版本。");
      await load();
    } catch(error) { setError(error instanceof Error ? error.message : "操作失败"); }
    finally { running.current=false;setBusy(""); }
  }
  return <section className="work-section supplied-arsenal" aria-labelledby="supplied-heading">
    <h2 id="supplied-heading">来源资产 · 审核与复制</h2>
    <p>资料由内容供给台批准。此处仍需人工审核；事实和证据不可改写，策划目标不是已实现的成果。不会自动发送。</p>
    <button type="button" className="secondary-action" onClick={() => void load()}>刷新来源状态</button>
    {loading ? <p role="status">正在核对来源…</p> : !items.length ? <p className="empty-hint">暂无来源资产。不会为当前客户编造匹配资料。</p> : null}
    {items.map(item => <article className="weapon-card" key={item.id} data-source-asset-id={item.sourceAssetId}>
      <h3>{item.title}</h3><p>{labels[item.status] || "不可用"} · 版本 {item.version}</p>
      <small>来源资产：{item.sourceAssetId} · 有效至 {new Date(item.expiresAt).toLocaleString("zh-CN")}</small>
      {item.envelope ? <details><summary>查看事实、证据与原批准内容</summary>
        <p>{item.envelope.factBoundary}</p><p className="supplied-body">{item.envelope.body}</p>
        <ul>{item.envelope.factReferences.map(f => <li key={f.factId}>{f.statement}<small> · {item.envelope!.evidenceReferences.find(e => e.evidenceId===f.factId)?.locator}</small></li>)}</ul>
        <small className="supplied-checksum">批准时间：{item.envelope.approvedAt} · SHA-256：{item.checksum}</small>
      </details> : <p>当前版本不可用于沟通；仅保留来源状态供追踪。</p>}
      {(item.status === "draft" && canReview) || item.status === "published" ? <div className="stack">
        <label><input type="checkbox" checked={Boolean(confirmed[item.id])} onChange={event => setConfirmed({...confirmed,[item.id]:event.target.checked})} /> 我已核对事实边界、使用场景和授权，不扩大承诺</label>
        <div className="weapon-actions">
          {item.status === "draft" ? <button type="button" className="primary-action" disabled={busy!=="" || !confirmed[item.id]} onClick={() => void action(item,"REVIEW")}>人工审核并启用</button> :
          <button type="button" className="primary-action" disabled={busy!=="" || !confirmed[item.id]} onClick={() => void action(item,"PREPARE_COPY")}>人工确认并复制</button>}
          {copied?.id === item.id ? <button type="button" className="secondary-action" disabled={busy!=="" || !confirmed[item.id]} onClick={() => void action(item,"CONFIRM_COPY")}>确认本次复制使用（未发送）</button> : null}
        </div>
      </div> : null}
    </article>)}
    {error ? <p role="alert" className="state-message error">{error}</p> : null}
    {notice ? <p role="status" className="state-message success">{notice}</p> : null}
  </section>;
}
