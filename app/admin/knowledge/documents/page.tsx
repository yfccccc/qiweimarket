"use client";
import { KnowledgeDocuments } from "@/components/admin/knowledge-documents";
import { PageHeading, useAdmin } from "@/components/admin/admin-shell";

export default function KnowledgeDocumentsPage() {
  const { data } = useAdmin();
  return <>
    <PageHeading title="资料管理" description="查看和管理企业知识库的原始来源资料。" />
    {data.knowledgeMvpEnabled ? <KnowledgeDocuments /> : <section className="admin-card"><h2>企业知识库尚未启用</h2><p>当前企业暂时无法管理知识资料。</p></section>}
  </>;
}
