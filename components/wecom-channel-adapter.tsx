"use client";

import { useEffect, useRef, useState } from "react";

export type WeComChannelMode = "WECOM_CONTEXT_LOADING" | "WECOM_CUSTOMER_MATCHED" | "WECOM_CUSTOMER_UNMATCHED" | "MANUAL_CUSTOMER_SELECTION";

type Signature = { corpId: string; suiteId: string; agentId: string; timestamp: number; nonceStr: string; signature: string };

async function signature(url: string, type: "config" | "agent") {
  const response = await fetch("/api/wecom/js-sdk-signature", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url, type }) });
  if (!response.ok) throw new Error("WECOM_SIGNATURE_FAILED");
  return response.json() as Promise<Signature>;
}

export function WeComChannelAdapter({ onCustomer, onModeChange }: { onCustomer: (customerId: string) => void; onModeChange?: (mode: WeComChannelMode) => void }) {
  const [mode, setMode] = useState<WeComChannelMode>("WECOM_CONTEXT_LOADING");
  const [externalUserId, setExternalUserId] = useState("");
  const onCustomerRef = useRef(onCustomer);
  const onModeChangeRef = useRef(onModeChange);
  useEffect(() => { onCustomerRef.current = onCustomer; }, [onCustomer]);
  useEffect(() => { onModeChangeRef.current = onModeChange; }, [onModeChange]);

  useEffect(() => {
    let active = true;
    const update = (next: WeComChannelMode) => {
      if (!active) return;
      setMode(next);
      onModeChangeRef.current?.(next);
    };
    (async () => {
      try {
        const ww = await import("@wecom/jssdk");
        const initial = await signature(window.location.href.split("#")[0], "agent");
        ww.register({
          corpId: initial.corpId,
          suiteId: initial.suiteId,
          agentId: initial.agentId,
          jsApiList: ["getContext", "getCurExternalContact"],
          getConfigSignature: url => signature(url, "config"),
          getAgentConfigSignature: url => signature(url, "agent")
        });
        const context = await ww.getContext();
        if (!["contact_profile", "single_chat_tools", "single_kf_tools"].includes(context.entry)) {
          update("MANUAL_CUSTOMER_SELECTION");
          return;
        }
        const contact = await ww.getCurExternalContact();
        const currentExternalUserId = contact.userId || "";
        if (!currentExternalUserId) throw new Error("WECOM_EXTERNAL_CONTACT_MISSING");
        const response = await fetch("/api/channel/wecom-context", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ externalUserId: currentExternalUserId }) });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result) throw new Error("WECOM_CONTEXT_FAILED");
        if (!active) return;
        setExternalUserId(currentExternalUserId);
        if (result.customerId) {
          onCustomerRef.current(result.customerId);
          update("WECOM_CUSTOMER_MATCHED");
        } else update("WECOM_CUSTOMER_UNMATCHED");
      } catch {
        update("MANUAL_CUSTOMER_SELECTION");
      }
    })();
    return () => { active = false; };
  }, []);

  if (mode === "WECOM_CONTEXT_LOADING") return <div className="channel-banner" data-channel-mode={mode} role="status" aria-live="polite"><strong>正在识别当前企微客户…</strong><span>只读取当前客户标识，不读取聊天原文。</span></div>;
  if (mode === "WECOM_CUSTOMER_MATCHED") return <div className="channel-banner" data-channel-mode={mode} role="status" aria-live="polite"><strong>已进入当前客户</strong><span>客户原话仍需人工复制，回复由销售确认后人工发送。</span></div>;
  if (mode === "WECOM_CUSTOMER_UNMATCHED") return <div className="channel-banner" data-channel-mode={mode} role="status" aria-live="polite"><strong>当前企微客户尚未建档</strong><span>你可以新建客户，或在下方手动选择已有客户。</span><a className="secondary-action" href={`/customers/new?wecomExternalUserId=${encodeURIComponent(externalUserId)}`}>新建并关联当前客户</a></div>;
  return <div className="channel-banner" data-channel-mode={mode} role="status" aria-live="polite"><strong>请手动选择本次要跟进的客户</strong><span>当前入口没有可用的单聊客户上下文。</span><small>系统不会读取聊天原文，也不会自动发送消息。</small></div>;
}
