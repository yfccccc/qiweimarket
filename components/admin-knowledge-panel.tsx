"use client";

import { useEffect, useRef, useState } from "react";

type KnowledgeItem = {
  id: string;
  name: string;
  type: string;
  fileSizeBytes: number;
  createdAt: string;
};

export function AdminKnowledgePanel() {
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  async function load() {
    const response = await fetch("/api/admin/knowledge", { cache: "no-store" });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "企业知识资料读取失败");
    setItems(result.items || []);
  }

  useEffect(() => { void load().catch(error => setMessage(error instanceof Error ? error.message : "企业知识资料读取失败")); }, []);

  async function upload() {
    if (busy || !name.trim() || (!text.trim() && !file)) return;
    setBusy(true); setMessage("");
    try {
      const form = new FormData();
      form.set("name", name.trim());
      if (file) form.set("file", file);
      else form.set("text", text);
      const response = await fetch("/api/admin/knowledge", { method: "POST", body: form });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "企业知识资料上传失败");
      setName(""); setText(""); setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      await load();
      setMessage("企业资料已上传，可以用于智能回复。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "企业知识资料上传失败");
    } finally {
      setBusy(false);
    }
  }

  return <section className="card" data-testid="enterprise-knowledge-panel">
    <div className="section-heading"><small>03</small><h2>企业知识库</h2></div>
    <p>上传当前企业批准使用的文字资料。支持粘贴文字、UTF-8 编码的 TXT 或 Markdown，单份不超过 256KB。</p>
    <div className="knowledge-upload-form">
      <input value={name} onChange={event => setName(event.target.value)} maxLength={160} placeholder="资料名称，例如：原配精材工艺介绍" aria-label="企业资料名称" />
      <textarea value={text} onChange={event => { setText(event.target.value); if (event.target.value) { setFile(null); if (fileInput.current) fileInput.current.value = ""; } }} maxLength={262144} placeholder="粘贴企业资料内容" aria-label="企业资料内容" disabled={Boolean(file)} />
      <label><span>或上传文件</span><input ref={fileInput} type="file" accept=".txt,.md,text/plain,text/markdown" aria-label="上传 TXT 或 Markdown 企业资料" onChange={event => { const selected = event.target.files?.[0] || null; setFile(selected); if (selected) setText(""); }} /></label>
      <button className="primary" type="button" onClick={() => void upload()} disabled={busy || !name.trim() || (!text.trim() && !file)}>{busy ? "正在上传…" : "上传企业资料"}</button>
    </div>
    {message ? <p className={`state-message ${message.includes("已上传") ? "success" : "error"}`} role="status">{message}</p> : null}
    <div className="record-list" data-testid="enterprise-knowledge-list">
      {items.length ? items.map(item => <article key={item.id}><strong>{item.name}</strong><p>{item.type === "markdown" ? "Markdown" : "TXT"} · {(item.fileSizeBytes / 1024).toFixed(1)}KB</p><small>{new Date(item.createdAt).toLocaleString("zh-CN")}</small></article>) : <p className="empty-hint">暂无企业知识资料。</p>}
    </div>
  </section>;
}
