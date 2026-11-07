"use client";
import { useEffect, useRef, useState } from "react";
export function WecomAdminPhoneStart() {
  const started = useRef(false);
  const [message, setMessage] = useState("请使用平台负责人从目标企业生成的短期手机核验链接。无需在手机输入平台邮箱密码。");
  useEffect(() => {
    function begin() {
      if (started.current) return;
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const challenge = hash.get("challenge");
      if (!challenge) return;
      started.current = true;
      // Fragment never reaches HTTP access logs or Referer. Remove before OAuth.
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      if (hash.size !== 1 || !/^[a-f0-9]{96}\.[a-f0-9]{64}$/.test(challenge)) {
        setMessage("核验链接无效，请由平台负责人重新生成。"); return;
      }
      setMessage("正在进入企业微信只读身份核验…");
      void fetch("/api/wecom/admin-identity/mobile/start", { method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ challenge }),
        signal: AbortSignal.timeout(15000)
      }).then(async response => {
        if (!response.ok) throw new Error("NOT_STARTED");
        const { url } = await response.json();
        const destination = new URL(url);
        if (destination.origin !== "https://open.weixin.qq.com" || destination.pathname !== "/connect/oauth2/authorize") throw new Error("INVALID_DESTINATION");
        window.location.replace(destination.toString());
      }).catch(() => setMessage("未能开始核验：链接可能已使用、已过期或后台会话已失效。请联系平台负责人，不要重复授权或安装。"));
    }
    begin();
    window.addEventListener("hashchange", begin);
    return () => window.removeEventListener("hashchange", begin);
  }, []);
  return <p role="status" aria-live="polite">{message}</p>;
}
