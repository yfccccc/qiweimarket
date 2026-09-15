"use client";
import Link from "next/link";
import { PageHeading, useAdmin } from "@/components/admin/admin-shell";
export default function AdminOverview() {
  const { data } = useAdmin();
  const admins = data.members.filter(member => member.role === "admin").length;
  return <>
    <PageHeading title="企业概览" description="查看企业当前状态，快速进入日常管理。" />
    <div className="admin-overview-grid">
      <section className="admin-card admin-enterprise-card"><h2>企业信息</h2><strong className="admin-company-name">{data.enterprise.name}</strong></section>
      <section className="admin-card admin-ai-card"><div className="admin-ai-heading"><h2>AI 服务</h2><strong>{data.aiStatus ? data.aiStatus.healthy ? "正常" : "异常" : "未知"}</strong></div>{data.aiStatus ? <small>最近检查：{new Date(data.aiStatus.checkedAt).toLocaleString("zh-CN")}</small> : null}</section>
      <section className="admin-card"><h2>企业成员</h2><strong className="admin-stat">{data.members.length}<small> 人</small></strong><p>管理员 {admins} · 销售 {data.members.length - admins}</p><Link href="/admin/members">管理成员 →</Link></section>
      <section className="admin-card admin-knowledge-card"><h2>企业知识库</h2><strong className="admin-stat">{data.knowledgeSummary.count}<small> 份资料</small></strong><p>{data.knowledgeMvpEnabled ? "用于 AI 理解企业事实" : "企业知识库尚未启用"}</p><small>最近更新：{data.knowledgeSummary.updatedAt ? new Date(data.knowledgeSummary.updatedAt).toLocaleString("zh-CN") : "暂无上传记录"}</small><Link className="admin-knowledge-action" href="/admin/knowledge">管理知识库 →</Link></section>
    </div>
    <section className="admin-card admin-quick-section"><h2>快捷入口</h2><div className="admin-quick-links"><Link href="/admin/knowledge#knowledge-upload">上传企业知识 <span>→</span></Link><Link href="/admin/members#new-member">新增销售成员 <span>→</span></Link><Link href="/">进入销售助手 <span>→</span></Link></div></section>
  </>;
}
