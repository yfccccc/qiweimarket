"use client";
import { AdminKnowledgePanel } from "@/components/admin-knowledge-panel";
import { PageHeading, useAdmin } from "@/components/admin/admin-shell";
export default function KnowledgePage() {
  const { data } = useAdmin();
  return <><PageHeading title="企业知识库" description="维护 AI 回答问题时使用的企业事实、产品、工艺、规则、案例和经验。" />
    {data.knowledgeMvpEnabled ? <AdminKnowledgePanel /> : <section className="admin-card"><h2>企业知识库尚未启用</h2><p>当前企业暂时无法上传或查看知识资料。</p></section>}
  </>;
}
