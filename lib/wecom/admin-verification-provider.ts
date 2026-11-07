import { getSuiteAccessToken, WecomProviderError } from "@/lib/wecom/provider-client";
import { configuredSuiteId } from "@/lib/wecom/configuration";

type Reply = Record<string, unknown>;
type Fetcher = typeof fetch;
const origin = "https://qyapi.weixin.qq.com";
function object(value: unknown): Reply {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Reply : {};
}
async function request(path: string, token: string, body: unknown, fetcher: Fetcher) {
  const url = new URL(path, origin);
  url.searchParams.set("suite_access_token", token);
  const response = await fetcher(url, { method: body === undefined ? "GET" : "POST", cache: "no-store",
    signal: AbortSignal.timeout(10_000), ...(body === undefined ? {} : {
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    }) });
  if (!response.ok) throw new WecomProviderError(`HTTP_${response.status}`);
  const reply = object(await response.json());
  if (reply.errcode !== undefined && reply.errcode !== 0) throw new WecomProviderError(
    Number.isSafeInteger(reply.errcode) ? `WECOM_${reply.errcode}` : "INVALID_RESPONSE");
  return reply;
}
function exactField(reply: Reply, lower: string, upper: string) {
  const a = reply[lower]; const b = reply[upper];
  if (a !== undefined && b !== undefined && a !== b) throw new WecomProviderError("IDENTITY_AMBIGUOUS");
  const value = a ?? b;
  if (typeof value !== "string" || !value || value.trim() !== value) throw new WecomProviderError("IDENTITY_INCOMPLETE");
  return value;
}
export function parseAdminOAuthIdentity(reply: Reply) {
  if (reply.OpenId || reply.openid) throw new WecomProviderError("IDENTITY_TYPE_UNSUPPORTED");
  return { corpId: exactField(reply, "corpid", "CorpId"), userId: exactField(reply, "userid", "UserId") };
}
export function parseInstalledAuthorization(reply: Reply, corpId: string, expectedAgentId?: string) {
  const corp = object(reply.auth_corp_info); const info = object(reply.auth_info);
  if (corp.corpid !== corpId || typeof corp.corp_name !== "string" || !corp.corp_name) throw new WecomProviderError("CORP_ID_MISMATCH");
  if (!Array.isArray(info.agent) || !info.agent.length) throw new WecomProviderError("AGENT_ID_MISSING");
  const agents = info.agent.map(object);
  const ids = agents.map(agent => String(agent.agentid ?? ""));
  if (ids.some(id => !/^[1-9]\d*$/.test(id)) || new Set(ids).size !== ids.length) throw new WecomProviderError("AGENT_ID_AMBIGUOUS");
  // No array-order inference. Initial discovery requires one unambiguous application;
  // confirmation must match the exact application shown to the administrator.
  const matches = expectedAgentId ? agents.filter(agent => String(agent.agentid) === expectedAgentId) : agents;
  if (matches.length !== 1) throw new WecomProviderError("AGENT_ID_AMBIGUOUS");
  const agent = matches[0];
  if (agent.auth_mode !== 0) throw new WecomProviderError("ADMIN_AUTHORIZATION_REQUIRED");
  return { corpId, corpName: corp.corp_name, agentId: String(agent.agentid), authMode: 0 as const };
}
export function assertApplicationAdministrator(reply: Reply, userId: string) {
  if (!Array.isArray(reply.admin)) throw new WecomProviderError("ADMIN_LIST_INVALID");
  const matches = reply.admin.map(object).filter(item => item.userid === userId);
  if (matches.length !== 1 || matches[0].auth_type !== 1) throw new WecomProviderError("APPLICATION_ADMIN_REQUIRED");
  // open_userid/name/position are not substitutes for an exact userid match.
}
export async function readAdministratorProof(input: {
  suiteId: string; corpId: string; permanentCode: string; code?: string; userId?: string; agentId?: string;
}, fetcher: Fetcher = fetch) {
  if (input.suiteId !== configuredSuiteId()) throw new WecomProviderError("SUITE_ID_MISMATCH");
  const bounded: Fetcher = (url, init) => fetcher(url, { ...init, signal: AbortSignal.timeout(10_000) });
  const token = await getSuiteAccessToken(bounded, { requireFreshTicket: true });
  let userId = input.userId;
  if (input.code) {
    const reply = await request(`/cgi-bin/service/auth/getuserinfo3rd?code=${encodeURIComponent(input.code)}`, token, undefined, bounded);
    const identity = parseAdminOAuthIdentity(reply);
    if (identity.corpId !== input.corpId) throw new WecomProviderError("CORP_ID_MISMATCH");
    userId = identity.userId;
  }
  if (!userId) throw new WecomProviderError("IDENTITY_INCOMPLETE");
  const grant = parseInstalledAuthorization(await request("/cgi-bin/service/get_auth_info", token,
    { auth_corpid: input.corpId, permanent_code: input.permanentCode }, bounded), input.corpId, input.agentId);
  // Existing suite-scoped official endpoint; no corporate permissions or grants are changed.
  assertApplicationAdministrator(await request("/cgi-bin/service/get_admin_list", token,
    { auth_corpid: input.corpId, agentid: Number(grant.agentId) }, bounded), userId);
  return { ...grant, userId, checkedAt: Date.now() };
}
