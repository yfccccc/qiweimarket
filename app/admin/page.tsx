"use client";
import Link from "next/link";
import { useAdmin } from "@/components/admin/admin-shell";
import { CustomerDashboard } from "@/components/customer-reports/customer-dashboard";
export default function AdminOverview() {
  const { data } = useAdmin();
  const admins = data.members.filter(member => member.role === "admin").length;
  return <>
    <CustomerDashboard />
    <section className="admin-management-map" aria-labelledby="management-map-title">
      <div className="admin-section-heading"><div><span className="admin-eyebrow">日常管理</span><h2 id="management-map-title">按工作目的进入</h2><p className="admin-muted">常用事项集中在两组入口，减少在后台中来回寻找。</p></div></div>
      <div className="admin-management-group">
        <div className="admin-management-group-title"><span>01</span><div><strong>企业经营</strong><small>定义客户经营方式和企业知识</small></div></div>
        <div className="admin-management-links"><Link href="/admin/materials"><div><strong>企业经营配置</strong><span>客户分类、标签、推进阶段、沟通策略与销售武器</span></div><b>进入</b></Link><Link href="/admin/knowledge"><div><strong>企业知识库</strong><span>{data.knowledgeMvpEnabled ? "管理产品、工艺、案例和企业规则" : "当前企业知识库尚未启用"}</span></div><b>进入</b></Link></div>
      </div>
      <div className="admin-management-group">
        <div className="admin-management-group-title"><span>02</span><div><strong>配置管理</strong><small>维护组织成员和系统连接</small></div></div>
        <div className="admin-management-links"><Link href="/admin/members"><div><strong>企业成员</strong><span>管理管理员和销售账号</span></div><b>进入</b></Link><Link href="/admin/wecom-toolbar"><div><strong>企微入口配置</strong><span>一个 MarketClaw 入口，内部四项功能</span></div><b>进入</b></Link><Link href="/admin/ai"><div><strong>AI 运营</strong><span>查看服务状态与调用情况</span></div><b>进入</b></Link></div>
      </div>
    </section>
    <section className="admin-quick-bar" aria-label="快捷操作"><span>快捷操作</span><Link href="/admin/knowledge/new">上传企业知识</Link><Link href="/admin/members#new-member">新增销售成员</Link><Link href="/">进入销售工作台</Link></section>
  </>;
}
