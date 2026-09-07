"use client";

import { useEffect } from "react";

export type WeComChannelMode = "WECOM_BROWSER_DEMO_MODE";

export function WeComChannelAdapter({ onModeChange }: { onCustomer: (customerId: string) => void; onModeChange?: (mode: WeComChannelMode) => void }) {
  useEffect(() => {
    onModeChange?.("WECOM_BROWSER_DEMO_MODE");
  }, [onModeChange]);

  return <div className="channel-banner wecom_browser_demo_mode" data-channel-mode="WECOM_BROWSER_DEMO_MODE" role="status" aria-live="polite">
    <strong>请手动选择本次要跟进的客户</strong>
    <span>系统不会自动识别外部联系人，也不会读取完整聊天。</span>
    <small>生成内容仅为草稿，复制后由销售人工发送。</small>
  </div>;
}
