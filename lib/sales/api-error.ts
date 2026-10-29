import { NextResponse } from "next/server";
import { AuthenticationRequiredError, AuthorizationRequiredError } from "@/lib/auth-mode";
import { WecomProviderError } from "@/lib/wecom/provider-client";

export class SalesFlowError extends Error {
  constructor(public readonly code: string, public readonly status: number, message: string) { super(message); }
}
export function salesError(error: unknown, operation?: "sdk_signature" | "customer_context" | "manual_customer_list") {
  const providerCode = error instanceof WecomProviderError && /^(WECOM_\d+|HTTP_\d{3}|[A-Z_]+)$/.test(error.code) ? error.code : undefined;
  const reply = (code: string, message: string, status: number) => {
    // Fixed operation and safe codes only: never log provider messages, URLs,
    // tokens, customer identifiers/content, cookies or request bodies.
    if (operation) console.warn(JSON.stringify({ event: "wecom_context_failure", at: new Date().toISOString(), operation, status, code, providerCode }));
    return NextResponse.json({ code, error: message, ...(providerCode ? { providerCode } : {}) }, { status, headers: { "Cache-Control": "no-store" } });
  };
  if (error instanceof AuthenticationRequiredError) return reply("AUTH_INVALID", "请重新登录", 401);
  if (error instanceof AuthorizationRequiredError) return reply("MEMBER_FORBIDDEN", "当前成员无访问权限", 403);
  if (error instanceof SalesFlowError) return reply(error.code, error.message, error.status);
  if (error instanceof WecomProviderError) {
    if (error.code === "AUTHORIZATION_INACTIVE") return reply("WECOM_AUTH_INVALID", "企业授权失效，请联系管理员", 403);
    if (error.code === "CONTACT_MEMBER_FORBIDDEN") return reply("CUSTOMER_FORBIDDEN", "当前成员不在该企微客户的可访问范围", 403);
    if (error.code === "AGENT_ID_MISSING") return reply("WECOM_APP_UNAVAILABLE", "企微应用信息不可用，请联系管理员核对授权", 503);
    const license = /^WECOM_701\d+$/.test(error.code);
    return reply(license ? "LICENSE_INVALID" : operation === "sdk_signature" ? "SDK_UNAVAILABLE" : "CUSTOMER_CONTEXT_FAILED", license ? "接口许可不可用，请联系管理员核对" : operation === "sdk_signature" ? "企微签名暂不可用，可手动选择客户" : "当前客户识别失败，请稍后重试或手动选择", 503);
  }
  return reply("NETWORK_ERROR", "服务暂时不可用，已有客户和跟进记录不会被修改", 503);
}
