"use client";
import Link from "next/link";
import { useState } from "react";
import type { CustomerDashboardData } from "@/lib/customer-dashboard";
import { METRICS, beijingTime } from "@/lib/customer-report-display";
import { ReportPagination, useReportData, useReportQuery } from "./report-controls";
import styles from "./reports.module.css";

export function CustomerDashboard({ sales = false }: { sales?: boolean }) {
  const state = useReportQuery(sales ? "/api/sales/customer-dashboard" : "/api/admin/customer-dashboard", "attention");
  const { data, error } = useReportData<CustomerDashboardData>(state.url, state.revision);
  const [options, setOptions] = useState<Pick<CustomerDashboardData, "members" | "stages"> | null>(null);
  if (data && options !== data) setOptions(data);
  const selected = state.query.get("status") || "attention";
  const allCustomersLabel = sales ? "我负责的全部客户" : "本企业全部客户";
  const profileUrl = (id: string) => `/wecom-sidebar/customer-sandbox?customerId=${encodeURIComponent(id)}&context=manual`;
  return <section className={`${styles.report} ${sales ? "" : styles.compact}`} aria-label={sales ? "我的客户待办" : "驾驶舱"}>
    <header className={styles.heading}><div><h1>{sales ? "我的客户待办" : "驾驶舱"}</h1><p>{sales ? "北京时间 · 这里仅统计当前由你负责的客户。企业共享客户可在销售工作区选择。" : "北京时间 · 本企业客户经营"}</p></div><div className={styles.actions}>{!sales && <><a href="#team-overview">团队经营 ↓</a><Link href="/admin/followup-records">跟进记录与导出 →</Link></>}<button type="button" onClick={state.refresh}>刷新数据</button></div></header>
    {sales ? <div className={styles.metrics}>{METRICS.map(([key, label]) => <button type="button" key={key} aria-pressed={selected === key} onClick={() => state.change({ status: key })}><span>{label}</span><strong>{data ? data.metrics[key] : "—"}</strong><small>查看客户 →</small></button>)}</div> : <div className={styles.metricGroups}>
      <div className={styles.coreMetrics} role="group" aria-label="核心经营指标">{METRICS.slice(0, 3).map(([key, label]) => <button type="button" key={key} data-tone={key} aria-pressed={selected === key} onClick={() => state.change({ status: key })}><span>{label}</span><strong>{data ? data.metrics[key] : "—"}</strong></button>)}</div>
      <div className={styles.riskMetrics} role="group" aria-label="经营风险指标">{METRICS.slice(3).map(([key, label]) => <button type="button" key={key} aria-pressed={selected === key} onClick={() => state.change({ status: key })}><span>{label}</span><strong>{data ? data.metrics[key] : "—"}</strong></button>)}</div>
    </div>}
    <div id={sales ? undefined : "customer-list"} className={styles.toolbar}><h2>{selected === "attention" ? "优先处理的客户" : selected === "all" ? allCustomersLabel : METRICS.find(([key]) => key === selected)?.[1]}</h2>
      {!sales && <div className={styles.actions}><Link href={{ pathname: "/admin/customers/assignment", query: {
        owner: state.query.get("owner") || (selected === "unassigned" ? "unassigned" : ""), stage: state.query.get("stage") || ""
      } }}>批量分配 / 批量交接</Link><Link href="/admin/customers/assignment?owner=unassigned">处理待分配客户 →</Link></div>}
      <button type="button" onClick={() => state.change({ status: "attention" })}>优先处理</button><button type="button" onClick={() => state.change({ status: "all" })}>{allCustomersLabel}</button></div>
    <details className={styles.filterPanel}><summary>筛选客户{["q", "owner", "stage", "from", "to"].some(key => state.query.get(key)) ? " · 已筛选" : ""}</summary><form className={styles.filters} key={state.query.toString()} onSubmit={event => {
      event.preventDefault(); const form = new FormData(event.currentTarget);
      state.change(Object.fromEntries(["q", "owner", "stage", "from", "to", "status"].map(key => [key, String(form.get(key) || "")])));
    }}>
      <label>客户名称<input name="q" defaultValue={state.query.get("q") || ""} maxLength={200} placeholder="搜索客户" /></label>
      {!sales && <label>当前负责人<select name="owner" defaultValue={state.query.get("owner") || ""}><option value="">全部负责人</option><option value="unassigned">未分配负责人</option>{options?.members.map(member => <option key={member.id} value={member.id}>{member.name}{member.enabled ? "" : "（已停用）"}</option>)}</select></label>}
      <label>客户阶段<select name="stage" defaultValue={state.query.get("stage") || ""}><option value="">全部阶段</option>{options?.stages.map(stage => <option key={stage.id} value={stage.id}>{stage.label}</option>)}</select></label>
      <label>计划开始日期<input name="from" type="date" defaultValue={state.query.get("from") || ""} /></label><label>计划结束日期<input name="to" type="date" defaultValue={state.query.get("to") || ""} /></label>
      <label>跟进状态<select name="status" defaultValue={selected}><option value="attention">优先处理</option><option value="all">全部</option>{METRICS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <div className={styles.actions}><button type="submit">查询</button><button type="button" onClick={() => state.change({ q: "", owner: "", stage: "", from: "", to: "", status: "attention" })}>重置</button></div>
    </form>
    <p className={styles.note}>指标按当前名称、负责人、阶段和计划日期筛选统计；同一客户在每项中只计一次，各项可有交集。仅正式跟进计入历史，超过7天按连续168小时判断。</p></details>
    {error ? <p role="alert">{error} <button onClick={state.refresh}>重试</button></p> : !data ? <p role="status">正在读取经营数据…</p> : <>
      {!sales && <ReportPagination {...data} onPage={page => state.change({ page: String(page) })} />}
      {!sales ? <div className={styles.customerList}>{data.customers.map(customer => <details key={customer.id} className={styles.customer}>
        <summary className={styles.rowSummary}>
          <span className={styles.customerTitle}><Link href={profileUrl(customer.id)}>{customer.name}</Link><span>{customer.stage || "阶段未填写"}</span><span className={styles.rowState} data-tone={customer.overdueDays > 0 ? "overdue" : customer.reason === "按计划持续经营" ? "normal" : "attention"}>{customer.reason}{customer.overdueDays > 0 && `（逾期 ${customer.overdueDays} 天）`}</span></span>
          <span className={styles.rowMeta}><span>负责人：{customer.owner || "未分配"}{customer.ownerEnabled === false ? "（已停用）" : ""}</span><span>下次：{beijingTime(customer.nextFollowUpAt) || "未安排"}</span></span>
          <span className={styles.rowPreview}>下一步：{customer.nextAction || "未填写 · 请明确下一步动作"}</span><span className={styles.disclosure}>完整详情</span>
        </summary>
        <div className={styles.detailsBody}><p className={styles.reason}>{customer.reason}</p>
          <dl><div><dt>当前负责人</dt><dd>{customer.owner || "未分配 · 请管理员指定"}{customer.ownerEnabled === false ? "（已停用）" : ""}</dd></div><div><dt>最近正式跟进</dt><dd>{beijingTime(customer.lastFollowUpAt) || "暂无正式记录"}</dd></div><div><dt>下次跟进</dt><dd>{beijingTime(customer.nextFollowUpAt) || "未安排"}</dd></div><div><dt>下一步经营动作</dt><dd>{customer.nextAction || "未填写 · 请明确下一步动作"}</dd></div></dl>
          <Link href={profileUrl(customer.id)}>打开客户档案与跟进 →</Link>
        </div>
      </details>)}</div> : (
<div className={styles.customerList}>{data.customers.map(customer => <article key={customer.id} className={styles.customer}>
        <div className={styles.customerTitle}><Link href={profileUrl(customer.id)}>{customer.name}</Link><span>{customer.stage || "阶段未填写"}</span>{customer.overdueDays > 0 && <strong className={styles.overdue}>逾期 {customer.overdueDays} 天</strong>}</div>
        <p className={styles.reason}>{customer.reason}</p>
        <dl><div><dt>当前负责人</dt><dd>{customer.owner || "未分配 · 请管理员指定"}{customer.ownerEnabled === false ? "（已停用）" : ""}</dd></div><div><dt>最近正式跟进</dt><dd>{beijingTime(customer.lastFollowUpAt) || "暂无正式记录"}</dd></div><div><dt>下次跟进</dt><dd>{beijingTime(customer.nextFollowUpAt) || "未安排"}</dd></div><div><dt>下一步经营动作</dt><dd>{customer.nextAction || "未填写 · 请明确下一步动作"}</dd></div></dl>
        <Link href={profileUrl(customer.id)}>打开客户档案与跟进 →</Link>
      </article>)}</div>
      )}
      {!data.customers.length && <div className={styles.empty}>{sales ? "当前筛选下没有你负责的客户。可查看我负责的全部客户，或请管理员分配客户。" : "当前筛选下没有本企业客户。可切换到本企业全部客户或调整筛选。"}</div>}
      {sales && <ReportPagination {...data} onPage={page => state.change({ page: String(page) })} />}
      {!sales && <section id="team-overview" className={styles.team} aria-labelledby="team-heading"><div className={styles.toolbar}><h2 id="team-heading">团队经营情况</h2><a href="#customer-list">返回客户列表 ↑</a></div><p className={styles.note}>用于发现经营遗漏，不作员工排名。统计范围与上方基础筛选一致；实际跟进按记录人统计客户去重数，历史缺失记录人ID不推断归属。点击人员查看其负责客户。</p><div className={styles.tableWrap}><table><thead><tr><th>负责人</th><th>负责客户</th><th>今日应跟进</th><th>已逾期</th><th>今日实际跟进客户</th><th>未安排计划</th></tr></thead><tbody>{data.team.map(person => <tr key={person.id}><th><button type="button" onClick={() => { state.change({ owner: person.id, status: "all" }); document.getElementById("customer-list")?.scrollIntoView({ block: "start" }); }}>{person.name}{person.enabled ? "" : "（已停用）"}</button></th><td>{person.total}</td><td>{person.due}</td><td>{person.overdue}</td><td>{person.completed}</td><td>{person.unplanned}</td></tr>)}</tbody></table></div></section>}
      <p className={styles.note}>数据截至 {beijingTime(data.generatedAt)}。保存正式跟进后返回此页或点击刷新即可更新。</p>
    </>}
    <p className={styles.note}>这里显示客户经营计划；企微会话待回复队列未接入本驾驶舱，不推断 DataZone 授权或消息状态。</p>
  </section>;
}
