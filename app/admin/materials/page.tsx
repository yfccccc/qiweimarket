"use client";
import Link from "next/link";
import { PageHeading } from "@/components/admin/admin-shell";
import { ConfigState } from "@/components/admin/operation-config/operation-page";
import { useOperationConfig } from "@/components/admin/operation-config/use-operation-config";

export default function OperationConfigHome() {
  const { data, error, loading, reload } = useOperationConfig();
  const cards = data ? [
    { href: "/admin/materials/customers", title: "客户管理", description: "定义企业服务的客户类型与经营标签。", metrics: [`客户分类 ${data.summary.customerCategoryCount}`, `客户标签 ${data.summary.customerTagCount}`] },
    { href: "/admin/materials/stages", title: "销售流程", description: "配置从新客户到复购的经营阶段与推进规则。", metrics: [`经营阶段 ${data.summary.salesStageCount}`] },
    { href: "/admin/materials/rules", title: "沟通策略", description: "明确品牌表达、沟通风格和禁止事项。", metrics: [`规则数量 ${data.summary.communicationRuleCount}`] },
    { href: "/admin/materials/arsenal", title: "销售武器库", description: "维护销售可使用的产品、案例和推进资料。", metrics: [`资料数量 ${data.summary.salesAssetCount}`] }
  ] : [];
  return <>
    <PageHeading title="企业经营配置" description="配置企业自己的客户经营方式、销售流程和沟通策略，让AI销售助手根据企业业务逻辑生成更符合场景的建议。" />
    <ConfigState loading={loading} error={error} retry={() => void reload()} />
    {data ? <div className="operation-card-grid">{cards.map(card => <Link key={card.href} className="operation-module-card" href={card.href}>
      <div><h2>{card.title}</h2><span aria-hidden="true">→</span></div>
      <p>{card.description}</p>
      <ul aria-label={`${card.title}配置数量`}>{card.metrics.map(metric => <li key={metric}>{metric}</li>)}</ul>
    </Link>)}</div> : null}
  </>;
}
