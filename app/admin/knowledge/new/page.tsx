"use client";
import { Suspense } from "react";
import { AdminKnowledgePanel } from "@/components/admin-knowledge-panel";
import { PageHeading, useAdmin } from "@/components/admin/admin-shell";

export default function NewKnowledgePage() {
  const { data } = useAdmin();
  return <>
    <PageHeading title="新增资料" description="上传办公文档或粘贴文字，解析预览并确认后加入企业知识库。" />
    {data.knowledgeMvpEnabled ? <Suspense fallback={<section className="admin-card" role="status">正在准备上传表单…</section>}><AdminKnowledgePanel /></Suspense> : <section className="admin-card"><h2>企业知识库尚未启用</h2><p>当前企业暂时无法新增知识资料。</p></section>}
  </>;
}
