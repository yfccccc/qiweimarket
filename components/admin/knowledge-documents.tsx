"use client";
import Link from "next/link";
import { useState } from "react";
import { KNOWLEDGE_CATEGORIES, knowledgeCategoryLabel, normalizeKnowledgeCategory } from "@/lib/knowledge/categories";
import { useKnowledgeAssets, type KnowledgeAsset } from "@/components/admin/use-knowledge-assets";

function typeLabel(type: string) {
  return type === "markdown" ? "Markdown" : "文字 / TXT";
}

export function KnowledgeDocuments() {
  const { data, loading, error, reload } = useKnowledgeAssets();
  const [busyId, setBusyId] = useState("");
  const [expandedId, setExpandedId] = useState("");
  const [editingId, setEditingId] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [message, setMessage] = useState("");

  async function update(item: KnowledgeAsset, patch: { category?: string; lifecycle?: string; content?: string }) {
    if (busyId) return;
    setBusyId(item.id); setMessage("");
    try {
      const response = await fetch("/api/admin/knowledge", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id, ...patch }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "资料更新失败");
      setMessage("资料已更新。");
      if (patch.content !== undefined) setEditingId("");
      await reload();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "资料更新失败"); }
    finally { setBusyId(""); }
  }

  async function remove(item: KnowledgeAsset) {
    if (busyId || !window.confirm(`确认移除“${item.name}”吗？原始记录会保留，但不再出现在知识库或参与检索。`)) return;
    setBusyId(item.id); setMessage("");
    try {
      const response = await fetch("/api/admin/knowledge", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "资料移除失败");
      setMessage("资料已移除，原始记录仍保留。"); await reload();
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "资料移除失败"); }
    finally { setBusyId(""); }
  }

  if (loading) return <section className="admin-card" role="status">正在读取资料来源…</section>;
  if (error) return <section className="admin-card" role="alert"><h2>资料暂时无法读取</h2><p>{error}</p><button className="secondary" type="button" onClick={() => void reload()}>重新加载</button></section>;

  return <section className="admin-card">
    <div className="admin-section-heading admin-document-heading"><div><h2>资料来源</h2><p className="admin-muted">管理进入知识库的原始文字、TXT 和 Markdown 资料。</p><p className="admin-muted"><small>状态口径：ACTIVE / PENDING_CONFIRMATION / DISABLED</small></p></div><Link className="admin-button-link primary" href="/admin/knowledge/new">上传资料</Link></div>
    {message ? <p className={`state-message ${message.includes("已") ? "success" : "error"}`} role="status">{message}</p> : null}
    {data.items.length ? <div className="admin-table-wrap"><table className="admin-document-table"><thead><tr><th>资料名称</th><th>类型</th><th>所属分类</th><th>STATUS</th><th>确认人</th><th>UPDATED_AT</th><th>操作</th></tr></thead><tbody>{data.items.map(item => <tr key={item.id}><td><strong>{item.name}</strong>{expandedId === item.id ? <div className="admin-document-preview">{editingId === item.id ? <label><span>知识正文</span><textarea aria-label={`${item.name}知识正文`} value={draftContent} onChange={event => setDraftContent(event.target.value)} /></label> : <p>{item.content}</p>}<dl><div><dt>SOURCE</dt><dd>{item.source}</dd></div><div><dt>CONFIRMED_BY</dt><dd>{item.confirmedBy}</dd></div><div><dt>CONFIRMED_AT</dt><dd>{new Date(item.confirmedAt).toLocaleString("zh-CN")}</dd></div><div><dt>UPDATED_AT</dt><dd>{new Date(item.updatedAt).toLocaleString("zh-CN")}</dd></div><div><dt>STATUS</dt><dd>{item.status}</dd></div></dl>{editingId === item.id ? <div className="admin-row-actions"><button className="primary" type="button" disabled={busyId === item.id || !draftContent.trim()} onClick={() => void update(item, { content: draftContent })}>保存</button><button className="secondary" type="button" disabled={busyId === item.id} onClick={() => { setEditingId(""); setDraftContent(""); }}>取消</button></div> : null}</div> : null}</td><td>{typeLabel(item.type)}</td><td><select aria-label={`${item.name}所属分类`} value={normalizeKnowledgeCategory(item.category)} disabled={busyId === item.id} onChange={event => void update(item, { category: event.target.value })}>{KNOWLEDGE_CATEGORIES.map(category => <option key={category.value} value={category.value}>{category.label}</option>)}</select></td><td><span className="admin-badge">{item.status}</span></td><td>{item.confirmedBy}</td><td>{new Date(item.updatedAt).toLocaleString("zh-CN")}</td><td><div className="admin-row-actions"><button className="secondary" type="button" onClick={() => setExpandedId(expandedId === item.id ? "" : item.id)}>{expandedId === item.id ? "收起" : "查看"}</button><button className="secondary" type="button" disabled={busyId === item.id} onClick={() => { setExpandedId(item.id); setEditingId(item.id); setDraftContent(item.content); }}>编辑</button><button className="secondary" type="button" disabled={busyId === item.id} onClick={() => void update(item, { lifecycle: item.lifecycle === "imported" ? "disabled" : "imported" })}>{item.lifecycle === "imported" ? "停用" : "恢复"}</button><button className="secondary admin-danger-action" type="button" disabled={busyId === item.id} onClick={() => void remove(item)}>删除</button></div></td></tr>)}</tbody></table></div> : <div className="admin-empty-state"><h3>还没有资料来源</h3><p>支持粘贴文字或上传 TXT / Markdown，单份不超过 256KB。</p><Link className="admin-button-link primary" href="/admin/knowledge/new">上传第一份资料</Link></div>}
    <p className="admin-muted"><small>“删除”为可恢复的软删除：记录保留，但不会继续参与检索和引用。</small></p>
  </section>;
}
