"use client";

import { useState } from "react";
import type { WecomToolbarConfigurationItem } from "@/lib/wecom-toolbar-configuration";

type WecomConnectionStatus = {
  enterpriseName: string;
  connection: "local_not_connected" | "connected" | "authorization_required" | "permission_incomplete";
  memberCount: number | null;
  lastSyncAt: string | null;
};

const featureNames = ["智能回复", "参谋部", "武器库", "跟进记录"];

function connectionLabel(status: WecomConnectionStatus["connection"]) {
  if (status === "connected") return "已连接";
  if (status === "permission_incomplete") return "权限不完整";
  if (status === "authorization_required") return "待授权";
  return "本地验收未连接";
}

export function WecomConnectionOverview({ status }: { status: WecomConnectionStatus }) {
  const local = status.connection === "local_not_connected";
  const connected = status.connection === "connected";
  return <>
    {local ? <section className="admin-card admin-toolbar-note" aria-label="内部验收环境状态"><strong>当前为内部验收环境，未连接真实企业微信。</strong><p>正式企业完成企业微信授权后，连接状态和功能入口将自动同步。</p></section> : null}
    <section className="admin-toolbar-status" aria-label="企业微信连接状态">
      <div><span>连接状态</span><strong>{connectionLabel(status.connection)}</strong><small>{local ? "本地验收不要求真实企微" : "状态来自平台授权记录"}</small></div>
      <div><span>当前企业</span><strong>{status.enterpriseName}</strong><small>企业身份由当前登录会话确认</small></div>
      <div><span>授权成员</span><strong>{status.memberCount === null ? "当前环境不可验证" : `${status.memberCount} 人`}</strong><small>正式授权后自动同步可用成员</small></div>
      <div><span>会话上下文权限</span><strong>{connected ? "已开通" : local ? "当前环境不可验证" : "待开通"}</strong><small>权限状态由平台自动同步</small></div>
    </section>
    <section className="admin-card" aria-labelledby="wecom-feature-title"><span className="admin-eyebrow">功能入口</span><h2 id="wecom-feature-title">客户经营功能</h2>
      <div className="admin-toolbar-list" role="list">{featureNames.map(name => <div className="admin-toolbar-item" role="listitem" key={name}><strong>{name}</strong><span className="admin-badge">{connected ? "已启用" : "待授权"}</span></div>)}</div>
    </section>
    <section className="admin-card"><span className="admin-eyebrow">同步状态</span><h2>企业授权后自动同步</h2><p>平台会自动同步企业身份、可用成员、应用权限和功能入口状态。企业管理员只需确认哪些成员可以使用，无需填写技术参数。</p><p className="admin-muted">最近同步时间：{status.lastSyncAt ? new Date(status.lastSyncAt).toLocaleString("zh-CN") : "暂无真实同步记录"}</p></section>
    <section className="admin-card"><h2>正式连接流程</h2><ol><li>企业管理员发起企业微信授权。</li><li>平台校验企业身份、应用权限和成员范围。</li><li>连接状态与四个功能入口自动更新。</li></ol><p className="admin-muted">如状态异常，请联系平台支持处理；企业管理员无需配置密钥、回调或服务地址。</p></section>
  </>;
}

async function writeClipboard(value: string) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(value);
  const field = document.createElement("textarea"); field.value = value; field.setAttribute("readonly", ""); field.style.position = "fixed"; field.style.opacity = "0"; document.body.appendChild(field); field.select();
  const copied = document.execCommand("copy"); field.remove(); if (!copied) throw new Error("CLIPBOARD_UNAVAILABLE");
}

// Platform administrators retain the existing read-only configuration helper.
// It is intentionally not used by the enterprise connection page above.
export function WecomToolbarConfiguration({ items }: { items: WecomToolbarConfigurationItem[] }) {
  const [notice, setNotice] = useState("");
  async function copy(value: string, message: string) { try { await writeClipboard(value); setNotice(message); } catch { setNotice("复制失败，请手动选择文字复制。"); } }
  const all = items.map(item => `${item.name} = ${item.url}`).join("\n");
  return <>
    <section className="admin-toolbar-status" aria-label="企微入口配置状态"><div><span>配置清单</span><strong>{items.length} 个入口已生成</strong></div><div><span>配置方式</span><strong>平台管理员手工配置</strong></div><div><span>授权边界</span><strong>保持现有授权</strong></div></section>
    <section className="admin-card"><h2>聊天工具栏入口</h2><button className="primary" type="button" onClick={() => void copy(all, `已复制全部 ${items.length} 项配置。`)}>复制全部配置</button></section>
    <div className="admin-toolbar-list" role="list">{items.map(item => <section className="admin-card admin-toolbar-item" role="listitem" key={item.path}><strong>{item.name}</strong><code>{item.url}</code><div className="member-actions"><button type="button" onClick={() => void copy(item.name, `已复制名称“${item.name}”。`)}>复制名称</button><button type="button" onClick={() => void copy(item.url, `已复制“${item.name}”的 URL。`)}>复制 URL</button></div></section>)}</div>
    <p role="status">{notice}</p><aside className="admin-toolbar-note"><strong>MarketClaw 固有入口会保留</strong><p>本页不会自动修改企业微信授权。</p></aside>
  </>;
}
