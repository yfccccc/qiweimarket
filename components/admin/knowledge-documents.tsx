"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { KNOWLEDGE_CATEGORIES, knowledgeCategoryLabel, normalizeKnowledgeCategory } from "@/lib/knowledge/categories";
import { useKnowledgeAssets, type KnowledgeAsset } from "@/components/admin/use-knowledge-assets";

type EditorDraft = { name: string; category: string; lifecycle: string; content: string };

function typeLabel(type: string) {
  return type === "markdown" ? "Markdown" : "文字 / TXT";
}

export function KnowledgeDocuments() {
  const { data, loading, error, reload } = useKnowledgeAssets();
  const searchParams = useSearchParams();
  const requestedCategory = searchParams.get("category");
  const activeCategory = requestedCategory ? normalizeKnowledgeCategory(requestedCategory) : null;
  const items = activeCategory ? data.items.filter(item => normalizeKnowledgeCategory(item.category) === activeCategory) : data.items;
  const [busyId, setBusyId] = useState("");
  const [expandedId, setExpandedId] = useState("");
  const [editing, setEditing] = useState<KnowledgeAsset | null>(null);
  const [draft, setDraft] = useState<EditorDraft | null>(null);
  const [message, setMessage] = useState("");
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) return;
    titleRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape" && !busyId) { setEditing(null); setDraft(null); } };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [editing, busyId]);

  async function update(item: KnowledgeAsset, patch: { name?: string; category?: string; lifecycle?: string; content?: string }) {
    if (busyId) return false;
    setBusyId(item.id);
    setMessage("");
    try {
      const response = await fetch("/api/admin/knowledge", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id, ...patch }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "知识更新失败");
      setMessage("知识已更新。");
      await reload();
      return true;
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "知识更新失败");
      return false;
    } finally {
      setBusyId("");
    }
  }

  async function saveEditor() {
    if (!editing || !draft) return;
    const saved = await update(editing, draft);
    if (saved) { setEditing(null); setDraft(null); }
  }

  function openEditor(item: KnowledgeAsset) {
    setEditing(item);
    setDraft({ name: item.name, category: item.category, lifecycle: item.lifecycle, content: item.content });
    setMessage("");
  }

  async function remove(item: KnowledgeAsset) {
    if (busyId || !window.confirm(`确认删除“${item.name}”吗？记录会保留但不再显示或参与检索。`)) return;
    setBusyId(item.id);
    setMessage("");
    try {
      const response = await fetch("/api/admin/knowledge", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "知识删除失败");
      setMessage("知识已删除，底层记录仍保留。");
      await reload();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "知识删除失败");
    } finally {
      setBusyId("");
    }
  }

  if (loading) return <section className="admin-card" role="status">正在读取企业知识…</section>;
  if (error) return <section className="admin-card" role="alert"><h2>企业知识暂时无法读取</h2><p>{error}</p><button className="secondary" type="button" onClick={() => void reload()}>重新加载</button></section>;

  const activeCount = data.items.filter(item => item.status === "ACTIVE").length;
  const pendingCount = data.items.filter(item => item.status === "PENDING_CONFIRMATION").length;
  const disabledCount = data.items.filter(item => item.status === "DISABLED").length;

  return <>
    <section className="admin-knowledge-summary" aria-label="知识库概要">
      <article className="admin-card"><span>知识总量</span><strong>{data.items.length}</strong><small>当前未删除知识</small></article>
      <article className="admin-card"><span>已生效</span><strong>{activeCount}</strong><small>参与检索和引用</small></article>
      <article className="admin-card"><span>待确认</span><strong>{pendingCount}</strong><small>确认后方可生效</small></article>
      <article className="admin-card"><span>已停用</span><strong>{disabledCount}</strong><small>保留但不参与检索</small></article>
    </section>

    <section className="admin-card admin-knowledge-actions">
      <div><h2>知识维护</h2><p className="admin-muted">在同一页面查看、编辑、停用或恢复企业知识。</p></div>
      <div><Link className="admin-button-link primary" href="/admin/knowledge/new">+ 新增资料</Link></div>
    </section>

    <section className="admin-card">
      <div className="admin-section-heading"><div><h2>知识分类</h2><p className="admin-muted">按业务用途筛选当前知识。</p></div>{activeCategory ? <Link href="/admin/knowledge">查看全部</Link> : null}</div>
      <div className="admin-category-grid">{KNOWLEDGE_CATEGORIES.map(category => <Link key={category.value} href={`/admin/knowledge?category=${category.value}`} aria-current={activeCategory === category.value ? "page" : undefined}><strong>{category.label}</strong><span>{data.categoryCounts[category.value] || 0} 条</span></Link>)}</div>
    </section>

    <section className="admin-card">
      <div className="admin-section-heading admin-document-heading"><div><h2>{activeCategory ? knowledgeCategoryLabel(activeCategory) : "全部知识"}</h2><p className="admin-muted">状态：ACTIVE / PENDING_CONFIRMATION / DISABLED</p></div><span>{items.length} 条</span></div>
      {message ? <p className={`state-message ${message.includes("已") ? "success" : "error"}`} role="status">{message}</p> : null}
      {items.length ? <div className="admin-table-wrap"><table className="admin-document-table"><thead><tr><th>知识名称</th><th>分类</th><th>STATUS</th><th>UPDATED_AT</th><th>操作</th></tr></thead><tbody>{items.map(item => <tr key={item.id}><td><strong>{item.name}</strong>{expandedId === item.id ? <div className="admin-document-preview"><p>{item.content}</p><dl><div><dt>SOURCE</dt><dd>{item.source}</dd></div><div><dt>CONFIRMED_BY</dt><dd>{item.confirmedBy}</dd></div><div><dt>CONFIRMED_AT</dt><dd>{new Date(item.confirmedAt).toLocaleString("zh-CN")}</dd></div><div><dt>STATUS</dt><dd>{item.status}</dd></div></dl></div> : null}</td><td>{knowledgeCategoryLabel(item.category)}<small className="admin-document-type">{typeLabel(item.type)}</small></td><td><span className="admin-badge">{item.status}</span></td><td>{new Date(item.updatedAt).toLocaleString("zh-CN")}</td><td><div className="admin-row-actions"><button type="button" onClick={() => setExpandedId(expandedId === item.id ? "" : item.id)}>{expandedId === item.id ? "收起" : "查看"}</button><button type="button" disabled={busyId === item.id} onClick={() => openEditor(item)}>编辑</button><button type="button" disabled={busyId === item.id} onClick={() => void update(item, { lifecycle: item.lifecycle === "imported" ? "disabled" : "imported" })}>{item.lifecycle === "imported" ? "停用" : item.lifecycle === "pending_confirmation" ? "启用" : "恢复"}</button><button className="admin-danger-action" type="button" disabled={busyId === item.id} onClick={() => void remove(item)}>删除</button></div></td></tr>)}</tbody></table></div> : <div className="admin-empty-state"><h3>这个分类还没有知识</h3><p>点击“新增资料”手工录入或上传 TXT / Markdown。</p><Link className="admin-button-link primary" href="/admin/knowledge/new">+ 新增资料</Link></div>}
    </section>

    {editing && draft ? <div className="admin-editor-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !busyId) { setEditing(null); setDraft(null); } }}><section className="admin-knowledge-editor" role="dialog" aria-modal="true" aria-labelledby="knowledge-editor-title"><header><div><small>企业知识维护</small><h2 id="knowledge-editor-title">编辑知识</h2></div><button type="button" aria-label="关闭编辑窗口" disabled={Boolean(busyId)} onClick={() => { setEditing(null); setDraft(null); }}>关闭</button></header><div className="admin-knowledge-editor-body"><div className="admin-knowledge-editor-grid"><label>标题<input ref={titleRef} maxLength={160} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label><label>分类<select value={normalizeKnowledgeCategory(draft.category)} onChange={event => setDraft({ ...draft, category: event.target.value })}>{KNOWLEDGE_CATEGORIES.map(category => <option key={category.value} value={category.value}>{category.label}</option>)}</select></label><label>状态<select value={draft.lifecycle} onChange={event => setDraft({ ...draft, lifecycle: event.target.value })}><option value="imported">ACTIVE</option><option value="pending_confirmation">PENDING_CONFIRMATION</option><option value="disabled">DISABLED</option></select></label></div><label className="admin-knowledge-editor-content">正文<textarea value={draft.content} onChange={event => setDraft({ ...draft, content: event.target.value })} maxLength={262144} /></label><dl className="admin-knowledge-editor-metadata"><div><dt>SOURCE</dt><dd>{editing.source}</dd></div><div><dt>CONFIRMED_BY</dt><dd>{editing.confirmedBy}</dd></div><div><dt>CONFIRMED_AT</dt><dd>{new Date(editing.confirmedAt).toLocaleString("zh-CN")}</dd></div><div><dt>UPDATED_AT</dt><dd>{new Date(editing.updatedAt).toLocaleString("zh-CN")}</dd></div><div><dt>STATUS</dt><dd>{editing.status}</dd></div></dl></div><footer><button type="button" disabled={Boolean(busyId)} onClick={() => { setEditing(null); setDraft(null); }}>取消</button><button className="primary" type="button" disabled={Boolean(busyId) || !draft.name.trim() || !draft.content.trim()} onClick={() => void saveEditor()}>{busyId ? "正在保存…" : "保存"}</button></footer></section></div> : null}
  </>;
}
