"use client";

import { useMemo, useState } from "react";
import {
  ENTERPRISE_SOURCE_LABELS,
  ENTERPRISE_SOURCE_TYPES,
  ENTERPRISE_STATUS_LABELS,
  ENTERPRISE_TYPE_LABELS,
  ENTERPRISE_TYPES,
  type EnterpriseSourceType,
  type EnterpriseType
} from "@/lib/platform/enterprise-lifecycle-contract";
import type { EnterpriseLifecycleRequest, EnterpriseSummary } from "@/components/platform/enterprise-types";

type Filter = "active" | "trial" | "disabled" | "archived";
const FILTERS: Array<[Filter, string]> = [["active", "正常企业"], ["trial", "试用企业"], ["disabled", "停用企业"], ["archived", "归档企业"]];

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}

function remainingLabel(days: number) {
  if (days < 0) return `已到期 ${Math.abs(days)} 天`;
  if (days === 0) return "今天到期";
  return `${days} 天`;
}

export function EnterpriseLifecycleTable({
  enterprises,
  pendingId,
  onEnter,
  onAction
}: {
  enterprises: EnterpriseSummary[];
  pendingId: string;
  onEnter: (enterprise: EnterpriseSummary) => Promise<void>;
  onAction: (request: EnterpriseLifecycleRequest) => Promise<boolean>;
}) {
  const [filter, setFilter] = useState<Filter>("active");
  const [expandedId, setExpandedId] = useState("");
  const [editId, setEditId] = useState("");
  const [deleteId, setDeleteId] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const filtered = useMemo(() => enterprises.filter(enterprise => {
    if (filter === "trial") return enterprise.enterpriseType === "trial" && enterprise.enterpriseStatus === "active";
    if (filter === "active") return enterprise.enterpriseType !== "trial" && enterprise.enterpriseStatus === "active";
    return enterprise.enterpriseStatus === filter;
  }), [enterprises, filter]);

  async function confirmAction(enterprise: EnterpriseSummary, action: "disable" | "restore" | "archive") {
    const prompt = action === "disable"
      ? `停用“${enterprise.name}”后，企业成员将立即无法登录或使用业务功能。数据和配置会保留。确认继续？`
      : action === "archive"
        ? `归档“${enterprise.name}”后，它将退出默认列表并停止日常使用。确认继续？`
        : `恢复“${enterprise.name}”为正常状态并恢复企业访问？`;
    if (!window.confirm(prompt)) return;
    await onAction({ enterpriseId: enterprise.id, action });
  }

  async function saveProfile(enterprise: EnterpriseSummary, form: HTMLFormElement) {
    const values = new FormData(form);
    const saved = await onAction({
      enterpriseId: enterprise.id,
      action: "update_profile",
      enterpriseType: String(values.get("enterpriseType")) as EnterpriseType,
      sourceType: String(values.get("sourceType")) as EnterpriseSourceType,
      serviceDurationDays: Number(values.get("serviceDurationDays"))
    });
    if (saved) setEditId("");
  }

  async function requestDeletion(enterprise: EnterpriseSummary) {
    if (deleteConfirmation !== enterprise.name) return;
    const saved = await onAction({ enterpriseId: enterprise.id, action: "request_delete" });
    if (saved) { setDeleteId(""); setDeleteConfirmation(""); }
  }

  return <section className="admin-card platform-enterprise-list">
    <div className="platform-section-heading">
      <div><h2>企业列表 <small>{filtered.length} 家</small></h2><p>归档企业仅在归档筛选中显示；到期日期为运营信息，本版本不会自动停用或计费。</p></div>
      <div className="platform-filters" aria-label="企业列表筛选">{FILTERS.map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}<span>{enterprises.filter(enterprise => value === "trial" ? enterprise.enterpriseType === "trial" && enterprise.enterpriseStatus === "active" : value === "active" ? enterprise.enterpriseType !== "trial" && enterprise.enterpriseStatus === "active" : enterprise.enterpriseStatus === value).length}</span></button>)}</div>
    </div>
    <div className="admin-table-wrap"><table><thead><tr><th>企业名称</th><th>企业类型</th><th>状态</th><th>BusinessPack</th><th>开通日期</th><th>到期日期</th><th>剩余天数</th><th>最后活跃</th><th>操作</th></tr></thead>
      {filtered.map(enterprise => {
        const expanded = expandedId === enterprise.id;
        return <tbody key={enterprise.id} className="platform-enterprise-row-group">
          <tr><td><strong>{enterprise.name}</strong><small className="admin-user-id">{enterprise.memberCount} 位成员 · {enterprise.activeAdministratorCount} 位有效管理员</small></td><td>{ENTERPRISE_TYPE_LABELS[enterprise.enterpriseType]}</td><td><span className={`platform-status platform-status-${enterprise.enterpriseStatus}`}>{ENTERPRISE_STATUS_LABELS[enterprise.enterpriseStatus]}</span>{enterprise.deletionRequestedAt ? <small className="platform-delete-pending">删除待确认</small> : null}</td><td>{enterprise.businessPackName ?? "未配置"}</td><td>{formatDate(enterprise.activatedAt)}</td><td>{formatDate(enterprise.expireAt)}</td><td className={enterprise.remainingDays < 0 ? "platform-expired" : undefined}>{remainingLabel(enterprise.remainingDays)}</td><td>{formatDate(enterprise.lastActiveAt)}</td><td><div className="platform-primary-actions"><button type="button" className="admin-enter-enterprise" disabled={Boolean(pendingId) || enterprise.enterpriseStatus !== "active"} onClick={() => void onEnter(enterprise)}>{pendingId === enterprise.id ? "正在进入…" : "进入企业"}</button><button type="button" aria-expanded={expanded} aria-controls={`enterprise-actions-${enterprise.id}`} onClick={() => { setExpandedId(expanded ? "" : enterprise.id); setEditId(""); setDeleteId(""); }}>{expanded ? "收起" : "更多操作"}</button></div></td></tr>
          {expanded ? <tr><td colSpan={9}><div id={`enterprise-actions-${enterprise.id}`} className="platform-lifecycle-panel">
            <div className="platform-lifecycle-actions">
              <button type="button" onClick={() => setEditId(editId === enterprise.id ? "" : enterprise.id)}>编辑运营信息</button>
              {enterprise.enterpriseStatus === "active" ? <button type="button" onClick={() => void confirmAction(enterprise, "disable")}>停用企业</button> : <button type="button" onClick={() => void confirmAction(enterprise, "restore")}>恢复企业</button>}
              {enterprise.enterpriseStatus !== "archived" ? <button type="button" onClick={() => void confirmAction(enterprise, "archive")}>归档企业</button> : null}
              {enterprise.enterpriseStatus === "archived" && !enterprise.deletionRequestedAt ? <button type="button" className="admin-danger-action" onClick={() => { setDeleteId(enterprise.id); setDeleteConfirmation(""); }}>删除保护入口</button> : null}
            </div>
            {editId === enterprise.id ? <form className="platform-lifecycle-editor" onSubmit={event => { event.preventDefault(); void saveProfile(enterprise, event.currentTarget); }}>
              <label>企业类型<select name="enterpriseType" defaultValue={enterprise.enterpriseType}>{ENTERPRISE_TYPES.map(value => <option key={value} value={value}>{ENTERPRISE_TYPE_LABELS[value]}</option>)}</select></label>
              <label>企业来源<select name="sourceType" defaultValue={enterprise.sourceType}>{ENTERPRISE_SOURCE_TYPES.map(value => <option key={value} value={value}>{ENTERPRISE_SOURCE_LABELS[value]}</option>)}</select></label>
              <label>服务期限（天）<input name="serviceDurationDays" type="number" min="1" max="3650" defaultValue={enterprise.serviceDurationDays} required /></label>
              <div><small>到期日期始终按“开通日期 + 服务期限”重新计算。</small><button className="primary" disabled={pendingId === enterprise.id}>{pendingId === enterprise.id ? "保存中…" : "保存运营信息"}</button></div>
            </form> : null}
            {deleteId === enterprise.id ? <div className="platform-delete-confirm" role="alertdialog" aria-labelledby={`delete-title-${enterprise.id}`}>
              <strong id={`delete-title-${enterprise.id}`}>二次确认：仅进入删除待确认状态</strong>
              <p>本版本不会删除数据库、知识库、配置或历史记录。请输入企业全名 <b>{enterprise.name}</b> 以确认。</p>
              <label>企业全名<input value={deleteConfirmation} onChange={event => setDeleteConfirmation(event.target.value)} autoFocus /></label>
              <div><button type="button" onClick={() => { setDeleteId(""); setDeleteConfirmation(""); }}>取消</button><button type="button" className="admin-danger-action" disabled={deleteConfirmation !== enterprise.name || pendingId === enterprise.id} onClick={() => void requestDeletion(enterprise)}>确认进入删除待确认</button></div>
            </div> : null}
          </div></td></tr> : null}
        </tbody>;
      })}
    </table></div>
    {!filtered.length ? <div className="admin-empty-state" role="status"><h3>当前筛选没有企业</h3><p>可切换其他状态筛选查看保留的企业记录。</p></div> : null}
  </section>;
}
