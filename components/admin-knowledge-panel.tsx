"use client";
import { useEffect, useRef, useState } from "react";
type KnowledgeItem = { id: string; name: string; type: string; fileSizeBytes: number; createdAt: string; lifecycle: string };
export function AdminKnowledgePanel() {
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  async function load() {
    setLoading(true); setLoadError("");
    try {
      const response = await fetch("/api/admin/knowledge", { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "企业知识库资料读取失败");
      setItems(result.items || []);
    } catch (error) { setLoadError(error instanceof Error ? error.message : "企业知识库资料读取失败"); throw error; }
    finally { setLoading(false); }
  }
  useEffect(() => { void load().catch(() => {}); }, []);
  async function upload() {
    if (busy || !name.trim() || (!text.trim() && !file)) return;
    setBusy(true); setMessage("");
    try {
      const form = new FormData();
      form.set("name", name.trim());
      if (file) form.set("file", file); else form.set("text", text);
      const response = await fetch("/api/admin/knowledge", { method: "POST", body: form });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "企业知识库资料上传失败");
      setName(""); setText(""); setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      setMessage("企业资料已上传，可以用于智能回复。");
      await load().catch(() => {});
    } catch (error) { setMessage(error instanceof Error ? error.message : "企业知识库资料上传失败"); }
    finally { setBusy(false); }
  }
  return <section className="admin-card" data-testid="enterprise-knowledge-panel">
    <h2 id="knowledge-upload">上传企业资料</h2>
    <p className="admin-muted">支持粘贴文字或上传 TXT / Markdown；UTF-8 编码，单份不超过 256KB。</p>
    <div className="knowledge-upload-form">
      <label>资料名称<input value={name} onChange={event => setName(event.target.value)} maxLength={160} placeholder="例如：原配精材工艺介绍" aria-label="企业资料名称" /></label>
      <label>粘贴文字<textarea value={text} onChange={event => { setText(event.target.value); if (event.target.value) { setFile(null); if (fileInput.current) fileInput.current.value = ""; } }} maxLength={262144} placeholder="粘贴企业资料内容" aria-label="企业资料内容" disabled={Boolean(file)} /></label>
      <label><span>或上传文件</span><input ref={fileInput} type="file" accept=".txt,.md,text/plain,text/markdown" aria-label="上传 TXT 或 Markdown 企业资料" onChange={event => { const selected = event.target.files?.[0] || null; setFile(selected); if (selected) setText(""); }} /></label>
      {file ? <button className="secondary" type="button" onClick={() => { setFile(null); if (fileInput.current) fileInput.current.value = ""; }}>取消文件选择，改用文字</button> : null}
      <button className="primary" type="button" onClick={() => void upload()} disabled={busy || !name.trim() || (!text.trim() && !file)}>{busy ? "正在上传…" : "上传企业资料"}</button>
    </div>
    {message ? <p className={"state-message " + (message.includes("已上传") ? "success" : "error")} role="status">{message}</p> : null}
    <section className="admin-knowledge-list" data-testid="enterprise-knowledge-list">
      <h2>已上传资料</h2>
      {loading ? <p role="status">正在读取资料…</p> : loadError ? <div role="alert"><p>{loadError}</p><button className="secondary" onClick={() => void load().catch(() => {})}>重新加载资料</button></div> :
        items.length ? <div className="admin-table-wrap"><table><thead><tr><th>资料名称</th><th>来源类型</th><th>大小</th><th>上传时间</th><th>状态</th></tr></thead><tbody>{items.map(item => <tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.type === "markdown" ? "MD" : "文本 / TXT"}</td><td>{(item.fileSizeBytes / 1024).toFixed(1)} KB</td><td>{new Date(item.createdAt).toLocaleString("zh-CN")}</td><td><span className="admin-badge">{item.lifecycle === "imported" ? "已导入" : item.lifecycle}</span></td></tr>)}</tbody></table></div> : <p className="empty-hint">暂无企业知识库资料，请上传第一份资料。</p>}
      <p className="admin-muted"><small>展示最近 50 份资料。文本与 TXT 按现有记录合并显示；删除与版本管理将在后续版本提供。</small></p>
    </section>
  </section>;
}
