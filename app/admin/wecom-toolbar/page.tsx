import { PageHeading } from "@/components/admin/admin-shell";
import { WecomToolbarConfiguration } from "@/components/admin/wecom-toolbar-configuration";
import { buildWecomToolbarConfiguration, currentAppOrigin } from "@/lib/wecom-toolbar-configuration";

export const dynamic = "force-dynamic";

export default function WecomToolbarConfigurationPage() {
  try {
    const items = buildWecomToolbarConfiguration(currentAppOrigin());
    return <>
      <PageHeading title="企微入口配置" description="查看配置状态、入口用途和操作步骤，再将四个页面添加到企业微信聊天工具栏。" />
      <WecomToolbarConfiguration items={items} />
    </>;
  } catch {
    return <>
      <PageHeading title="企微入口配置" description="查看配置状态、入口用途和操作步骤，再将四个页面添加到企业微信聊天工具栏。" />
      <section className="admin-card" role="alert">
        <h2>暂时无法生成配置</h2>
        <p>当前运行环境未提供有效的 APP_ORIGIN，请联系部署管理员检查应用地址配置。</p>
      </section>
    </>;
  }
}
