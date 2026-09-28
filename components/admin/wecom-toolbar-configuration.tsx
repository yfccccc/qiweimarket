"use client";

import { useState } from "react";
import type { WecomToolbarConfigurationItem } from "@/lib/wecom-toolbar-configuration";

const ENTRY_DESCRIPTIONS: Record<string, string> = {
  "/wecom-sidebar/reply": "根据当前客户和沟通内容整理可人工确认的回复。",
  "/wecom-sidebar/advisor": "查看客户判断、推进策略和下一步动作。",
  "/wecom-sidebar/arsenal": "按客户阶段查找资料、案例、话术和解决方案。",
  "/wecom-sidebar/action-log": "记录正式跟进并查看客户推进历史。"
};

async function writeClipboard(value: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }

  const field = document.createElement("textarea");
  field.value = value;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.appendChild(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  if (!copied) throw new Error("CLIPBOARD_UNAVAILABLE");
}

export function WecomToolbarConfiguration({ items }: { items: WecomToolbarConfigurationItem[] }) {
  const [notice, setNotice] = useState("");

  async function copy(value: string, successMessage: string) {
    try {
      await writeClipboard(value);
      setNotice(successMessage);
    } catch {
      setNotice("复制失败，请选中文字后手动复制。");
    }
  }

  const allConfiguration = items.map(item => `${item.name} = ${item.url}`).join("\n");

  return <>
    <section className="admin-toolbar-status" aria-label="企微入口配置状态">
      <div><span>配置清单</span><strong>{items.length} 个入口已生成</strong><small>名称和地址可直接复制</small></div>
      <div><span>配置方式</span><strong>企业管理员手工配置</strong><small>本页不会自动写入企业微信</small></div>
      <div><span>授权边界</span><strong>保持现有授权</strong><small>本页不读取、不修改成员许可或应用授权</small></div>
    </section>

    <section className="admin-card admin-toolbar-summary" aria-labelledby="toolbar-config-title">
      <div><span className="admin-eyebrow">配置清单</span><h2 id="toolbar-config-title">聊天工具栏入口</h2><p>先确认每个入口的用途，再复制名称和地址到企业微信管理后台。</p></div>
      <button className="primary admin-copy-all" type="button" onClick={() => void copy(allConfiguration, `已复制全部 ${items.length} 项配置。`)}>复制全部配置</button>
    </section>

    <div className="admin-toolbar-list" role="list" aria-label="企业微信聊天工具栏页面配置">
      {items.map(item => <section className="admin-card admin-toolbar-item" role="listitem" key={item.path}>
        <div className="admin-toolbar-item-heading">
          <div><span className="admin-badge">可配置</span><strong>{item.name}</strong><p>{ENTRY_DESCRIPTIONS[item.path] || "MarketClaw 企业微信客户经营入口。"}</p></div>
          <button type="button" onClick={() => void copy(item.name, `已复制名称“${item.name}”。`)}>复制名称</button>
        </div>
        <div className="admin-toolbar-field admin-toolbar-url-field">
          <span>配置地址</span>
          <code>{item.url}</code>
          <button type="button" onClick={() => void copy(item.url, `已复制“${item.name}”的 URL。`)}>复制 URL</button>
        </div>
      </section>)}
    </div>

    <p className="admin-copy-notice" role="status" aria-live="polite">{notice}</p>

    <section className="admin-card admin-toolbar-instructions" aria-labelledby="toolbar-instructions-title">
      <span className="admin-eyebrow">操作说明</span><h2 id="toolbar-instructions-title">三步完成配置</h2>
      <ol>
        <li><strong>进入客户联系</strong><span>登录企业微信管理后台，打开“客户联系”。</span></li>
        <li><strong>打开配置应用页面</strong><span>进入“聊天工具栏管理”，选择“配置应用页面”。</span></li>
        <li><strong>填写四项并保存</strong><span>选择 MarketClaw，使用上方名称和 URL 逐项填写后保存。</span></li>
      </ol>
      <p className="admin-toolbar-path">企业微信后台 → 客户联系 → 聊天工具栏管理 → 配置应用页面 → 选择 MarketClaw</p>
    </section>

    <aside className="admin-toolbar-note" aria-label="MarketClaw 固有入口说明">
      <strong>MarketClaw 固有入口会保留</strong>
      <p>MarketClaw 第三方应用入口会继续保留；成员许可、应用授权及可见范围请以企业微信管理后台实际状态为准。</p>
    </aside>
  </>;
}
