"use client";
import { Suspense } from "react";
import { KnowledgeOverview } from "@/components/admin/knowledge-overview";
import { PageHeading, useAdmin } from "@/components/admin/admin-shell";
export default function KnowledgePage() {
  const { data } = useAdmin();
  return <><PageHeading title="企业知识库" description="统一管理产品、工艺、销售资料、案例、常见问题和企业规则。" />
    {data.knowledgeMvpEnabled ? <Suspense fallback={<section className="admin-card" role="status">正在读取企业知识…</section>}><KnowledgeOverview /></Suspense> : <section className="admin-card"><h2>企业知识库尚未启用</h2><p>当前企业暂时无法上传或查看知识资料。</p></section>}
  </>;
}
