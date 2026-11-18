"use client";
import { Suspense } from "react";
import { KnowledgeDocuments } from "@/components/admin/knowledge-documents";
import { PageHeading, useAdmin } from "@/components/admin/admin-shell";
export default function KnowledgePage() {
  const { data } = useAdmin();
  return <><PageHeading title="企业知识库" description="统一查看、维护和新增当前企业的正式知识。" />
    <p><a href="/knowledge/champion">销冠实战话术：候选、双审核与复盘</a> · <a href="/knowledge/champion?mode=training">销冠训练</a></p>
    {data.knowledgeMvpEnabled ? <Suspense fallback={<section className="admin-card" role="status">正在读取企业知识…</section>}><KnowledgeDocuments /></Suspense> : <section className="admin-card"><h2>企业知识库尚未启用</h2><p>当前企业暂时无法上传或查看知识资料。</p></section>}
  </>;
}
