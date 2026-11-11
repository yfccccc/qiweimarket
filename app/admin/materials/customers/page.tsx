import Link from "next/link";
import { CustomerConfig } from "@/components/admin/operation-config/customer-config";

export default function CustomerConfigPage() {
  return <>
    <section className="operation-template-bar" aria-label="客户名单管理">
      <div><strong>客户名单</strong><p>按负责人、来源、标签或阶段筛选客户，确认后批量交接。</p></div>
      <Link className="admin-button-link secondary" href="/admin/customers/assignment">批量分配 / 批量交接</Link>
    </section>
    <CustomerConfig />
  </>;
}
