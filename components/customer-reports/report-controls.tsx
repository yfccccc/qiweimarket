"use client";
import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import styles from "./reports.module.css";

export function useReportQuery(endpoint: string, initialStatus = "") {
  const [query, setQuery] = useState(() => new URLSearchParams(initialStatus ? { status: initialStatus } : {}));
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const sync = () => setQuery(new URLSearchParams(window.location.search));
    sync(); window.addEventListener("popstate", sync);
    const refresh = () => setRevision(value => value + 1);
    window.addEventListener("focus", refresh);
    return () => { window.removeEventListener("popstate", sync); window.removeEventListener("focus", refresh); };
  }, []);
  function change(values: Record<string, string>) {
    const next = new URLSearchParams(query);
    for (const [key, value] of Object.entries({ page: "1", ...values })) value ? next.set(key, value) : next.delete(key);
    window.history.replaceState(null, "", `${window.location.pathname}?${next}`); setQuery(next);
  }
  return { query, change, refresh: () => setRevision(value => value + 1), url: `${endpoint}?${query}`, revision };
}
export function useReportData<T>(url: string, revision: number) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController(); setData(null); setError("");
    fetch(url, { cache: "no-store", signal: controller.signal }).then(async response => {
      const body = await response.json(); if (!response.ok) throw Error(body.error || "查询失败，请重试");
      if (!controller.signal.aborted) setData(body);
    }).catch(error => { if (!controller.signal.aborted) setError(error.message || "网络异常，请重试"); });
    return () => controller.abort();
  }, [url, revision]);
  return { data, error };
}
export function ExportButton({ url }: { url: string }) {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  async function download() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) throw Error((await response.json()).error || "导出失败，请重试");
      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a"); link.href = objectUrl; link.download = "正式跟进记录.xlsx"; link.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setMessage("已生成全部筛选记录的 Excel，请查看浏览器下载。");
    } catch (error) { setMessage(error instanceof Error ? error.message : "导出失败，请重试"); }
    finally { setBusy(false); }
  }
  return <div className={styles.export}><button type="button" className="secondary-action" disabled={busy} onClick={() => void download()}>{busy ? "正在生成 Excel…" : "导出 Excel"}</button>{message && <p role="status">{message}</p>}</div>;
}
export function ReportPagination({ page, total, pageSize, onPage }: { page: number; total: number; pageSize: number; onPage: (page: number) => void }) {
  const pathname = usePathname();
  const enhanced = pathname === "/admin" || pathname === "/admin/followup-records";
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const [target, setTarget] = useState(String(page));
  const [error, setError] = useState("");
  const errorId = useId();
  const navigation = useRef<HTMLElement>(null);
  useEffect(() => { setTarget(String(page)); setError(""); }, [page, pages]);
  useEffect(() => {
    if (!enhanced) return;
    const box = navigation.current?.getBoundingClientRect();
    if (box && (box.top < 88 || box.bottom > window.innerHeight)) navigation.current?.scrollIntoView({ block: "start" });
  }, [page, enhanced]);
  function go(next: number) {
    setError("");
    if (next >= 1 && next <= pages && next !== page) onPage(next);
  }
  function jump() {
    const value = target.trim();
    if (!value) { setError("请输入页码。"); return; }
    if (!/^\d+$/.test(value)) { setError("请输入整数页码。"); return; }
    const next = Number(value);
    if (!Number.isSafeInteger(next) || next < 1 || next > pages) { setError(`请输入 1 至 ${pages} 之间的页码。`); return; }
    setTarget(String(next)); go(next);
  }
  if (!enhanced) return <div className={styles.pagination}><span role="status">共 {total} 条 · 第 {page} / {pages} 页</span><button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>上一页</button><button type="button" disabled={page * pageSize >= total} onClick={() => onPage(page + 1)}>下一页</button></div>;
  const adjacent = [page - 1, page, page + 1].filter(number => number >= 1 && number <= pages);
  return <nav ref={navigation} className={`${styles.pagination} ${styles.pageNavigator}`} aria-label="列表分页">
    <div className={styles.pageTotal} role="status">共 {total} 条<span className={styles.desktopPages}> · 第 {page} / {pages} 页</span></div>
    <form className={styles.pageControls} onSubmit={event => { event.preventDefault(); jump(); }} noValidate>
      <button className={styles.desktopPages} type="button" disabled={page <= 1} onClick={() => go(1)}>首页</button>
      <button type="button" disabled={page <= 1} onClick={() => go(page - 1)}>上一页</button>
      <div className={styles.pageNumbers}>{adjacent.map(number => <button key={number} type="button" aria-label={`第 ${number} 页`} aria-current={number === page ? "page" : undefined} onClick={() => go(number)}>{number}</button>)}</div>
      <div className={styles.mobilePage} aria-label={`第 ${page} 页，共 ${pages} 页`}>{page} / {pages}</div>
      <input className={styles.pageInput} aria-label="跳转页码" type="text" inputMode="numeric" autoComplete="off" value={target} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} disabled={total === 0} onChange={event => { setTarget(event.target.value); setError(""); }} />
      <button type="submit" disabled={total === 0}>跳转</button>
      <button type="button" disabled={page >= pages} onClick={() => go(page + 1)}>下一页</button>
      <button className={styles.desktopPages} type="button" disabled={page >= pages} onClick={() => go(pages)}>末页</button>
    </form>
    {error && <p id={errorId} className={styles.pageError} role="alert">{error}</p>}
  </nav>;
}
