"use client";
type Signature = { corpId: string; suiteId: string; agentId: string; timestamp: number; nonceStr: string; signature: string };
async function signature(url: string, type: "agent" | "config"): Promise<Signature> {
  const response = await fetch("/api/wecom/js-sdk-signature", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url, type }), signal: AbortSignal.timeout(10000) });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.code || (response.status === 401 ? "AUTH_INVALID" : response.status === 403 ? "MEMBER_FORBIDDEN" : "CUSTOMER_CONTEXT_FAILED"));
  return result;
}
let sdkReady: Promise<typeof import("@wecom/jssdk")> | undefined;
async function bounded<T>(operation: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([operation, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("CUSTOMER_CONTEXT_FAILED")), 10000); })]); }
  finally { if (timer) clearTimeout(timer); }
}
export async function readCurrentExternalContact(): Promise<string | null> {
  if (!/wxwork/i.test(navigator.userAgent)) return null;
  if (!sdkReady) sdkReady = (async () => {
    const sdk = await import("@wecom/jssdk");
    const initial = await signature(location.href.split("#")[0], "agent");
    sdk.register({ corpId: initial.corpId, suiteId: initial.suiteId, agentId: initial.agentId,
      jsApiList: ["getContext", "getCurExternalContact"],
      getConfigSignature: url => signature(url, "config"), getAgentConfigSignature: url => signature(url, "agent") });
    return sdk;
  })().catch(error => { sdkReady = undefined; throw error; });
  const sdk = await bounded(sdkReady);
  const context = await bounded(sdk.getContext());
  // Customer service conversations have separate permissions and identity semantics.
  if (!["single_chat_tools", "contact_profile"].includes(context.entry)) return null;
  const contact = await bounded(sdk.getCurExternalContact());
  if (!contact.userId) throw new Error("CUSTOMER_CONTEXT_FAILED");
  return contact.userId;
}
