"use client";

import { useEffect, useRef, useState } from "react";

type ChannelState = { mode: "WECOM_ACTIVE" | "WECOM_BROWSER_DEMO_MODE" | "WECOM_CONFIG_MISSING"; customerId: string; customerName: string; externalUserId?: string; chatId?: string };

declare global { interface Window { wx?: { invoke: (name: string) => Promise<Record<string, unknown>> } } }

export function WeComChannelAdapter({ onCustomer }: { onCustomer: (customerId: string) => void }) {
  const [state, setState] = useState<ChannelState>({ mode: "WECOM_BROWSER_DEMO_MODE", customerId: "", customerName: "等待选择客户" });
  const onCustomerRef = useRef(onCustomer);

  useEffect(() => {
    onCustomerRef.current = onCustomer;
  }, [onCustomer]);

  useEffect(() => {
    let active = true;
    async function inspect() {
      if (!window.wx?.invoke) { if (active) setState(previous => ({ ...previous, mode: "WECOM_BROWSER_DEMO_MODE" })); return; }
      try {
        const external = await window.wx.invoke("getCurExternalContact");
        const chat = await window.wx.invoke("getCurExternalChat");
        const externalUserId = String(external.userId || external.externalUserId || "");
        const chatId = String(chat.chatId || chat.chatid || "");
        const response = await fetch(`/api/channel/wecom-context?externalUserId=${encodeURIComponent(externalUserId)}&chatId=${encodeURIComponent(chatId)}`);
        const payload = await response.json();
        if (active) {
          setState({ mode: "WECOM_ACTIVE", customerId: payload.customerId || "", customerName: payload.customerName || "未匹配客户", externalUserId, chatId });
          if (payload.customerId) onCustomerRef.current(payload.customerId);
        }
      } catch { if (active) setState(previous => ({ ...previous, mode: "WECOM_CONFIG_MISSING" })); }
    }
    void inspect();
    return () => { active = false; };
  }, []);

  return <div className={`channel-banner ${state.mode.toLowerCase()}`} data-channel-mode={state.mode}>
    <strong>{state.mode === "WECOM_ACTIVE" ? "企业微信客户会话" : state.mode === "WECOM_CONFIG_MISSING" ? "企业微信配置未完成" : "普通浏览器模式"}</strong>
    <span>{state.customerId ? `已识别：${state.customerName}` : state.mode === "WECOM_BROWSER_DEMO_MODE" ? "请在页面内选择本次要推进的客户。" : "尚未匹配当前企微客户，可选择已有客户或添加当前客户。"}</span>
    {state.mode === "WECOM_ACTIVE" && !state.customerId && state.externalUserId ? <a href="/customers/new?source=wecom">添加当前企微客户</a> : null}
    {state.externalUserId ? <small>已读取企微客户上下文，不会自动发送消息</small> : null}
  </div>;
}
