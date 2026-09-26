"use client";
import { useState, type FormEvent } from "react";
import { PageHeading, useAdmin, type Item } from "@/components/admin/admin-shell";
const groups = [["arsenal", "武器库资料", "arsenal"], ["phrase", "基础话术", "phrases"], ["stage", "客户阶段", "stages"], ["action", "下一步动作", "actions"]] as const;
function MaterialRow({ item, kind }: { item: Item; kind: string }) {
  const { reload } = useAdmin();
  const [title, setTitle] = useState(item.title || item.label || "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const enabled = kind === "arsenal" ? item.status === "published" : Boolean(item.enabled);
  async function update(nextEnabled = enabled) {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, id: item.id, title, enabled: nextEnabled }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "保存失败，请重试。");
      await reload(); setMessage("已保存。");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "保存失败，请重试。"); }
    finally { setBusy(false); }
  }
  return <div className="admin-material-item"><div className="admin-material-row">
    <input value={title} onChange={event => setTitle(event.target.value)} aria-label={(item.title || item.label || "资料") + "名称"} />
    <span className="admin-badge">{enabled ? "已启用" : "已停用"}</span>
    <button className="secondary" disabled={busy || !title.trim()} onClick={() => void update()}>保存</button>
    <button className="secondary" disabled={busy} onClick={() => void update(!enabled)}>{enabled ? "停用" : "启用"}</button>
  </div>{message ? <p role="status" className={"state-message " + (message === "已保存。" ? "success" : "error")}>{message}</p> : null}</div>;
}
export default function MaterialsPage() {
  const { data, reload } = useAdmin();
  const [kind, setKind] = useState<string>("arsenal");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const selected = groups.find(group => group[0] === kind)!;
  const items = data[selected[2]];
  async function add(event: FormEvent) {
    event.preventDefault();
    if (busy || !title.trim()) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, title, content: title, description: title, script: title }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "新增失败，请重试。");
      setTitle(""); await reload(); setMessage("内容已新增。");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "新增失败，请重试。"); }
    finally { setBusy(false); }
  }
  return <>
    <PageHeading title="销售配置" description="维护销售助手直接使用的武器库、基础话术、客户阶段和下一步动作。" />
    <div className="admin-material-tabs" role="group" aria-label="销售配置分类">{groups.map(([value, label, key]) => <button key={value} type="button" aria-pressed={kind === value} disabled={busy} onClick={() => { setKind(value); setTitle(""); setMessage(""); }}>{label}<span>{data[key].length}</span></button>)}</div>
    <section className="admin-card"><h2>{selected[1]}</h2>
      <form className="admin-material-create" onSubmit={add}><label>新增{selected[1]}<input value={title} onChange={event => setTitle(event.target.value)} placeholder="输入名称" required /></label><button className="primary" disabled={busy || !title.trim()}>{busy ? "正在新增…" : "新增"}</button></form>
      {message ? <p role="status" className={"state-message " + (message === "内容已新增。" ? "success" : "error")}>{message}</p> : null}
      <div className="admin-material-list">{items.length ? items.map(item => <MaterialRow key={item.id} item={item} kind={kind} />) : <p className="empty-hint">暂无内容，可在上方添加。</p>}</div>
    </section>
    <p className="admin-muted">这里保留销售助手运行配置；面向企业的销售资料请在“企业知识库 → 销售资料”分类维护。</p>
  </>;
}
