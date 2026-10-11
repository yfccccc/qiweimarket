const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const service = read("lib/sales/current-conversation-reply.ts");
const client = read("lib/sales/wecom-context-client.ts");
const panel = read("components/smart-reply-panel.tsx");
const route = read("app/api/sales/current-conversation-reply/route.ts");
const sendRoute = read("app/api/sales/current-conversation-reply/send/route.ts");
const schema = read("prisma/schema.prisma");
const adapter = read("integrations/wecom-datazone/src/core.py");

test("current customer is verified exactly before analysis", () => {
  assert.match(service, /enterpriseId: actor\.enterpriseId, customerId: customer\.id/);
  assert.match(service, /wecomExternalUserId: input\.externalUserId/);
  assert.match(service, /getVerifiedExternalContact\(binding\.corpId, binding\.wecomUserId, input\.externalUserId\)/);
});

test("price, objection and consideration intents are model output fields", () => {
  assert.match(read("integrations/wecom-datazone/config/model-prompt.md"), /intent_label.*judgment.*recommended_reply/s);
});

test("consecutive inbound messages are bounded and outbound messages are rejected", () => {
  assert.match(adapter, /EXTERNAL_CONTACT = 2/);
  assert.match(adapter, /sender\.get\("type"\) == EXTERNAL_CONTACT/);
  assert.match(adapter, /selected\[-MAX_CURRENT_MESSAGES:\]/);
});

test("same or older message reuses scoped cached result without another model task", () => {
  assert.match(service, /latest\.messageId === newest\.msgid/);
  assert.match(service, /publicAnalysis\(latest\.id, latest\.messageId, parseStored/);
});

test("customer switching cannot cross-read another customer's result", () => {
  assert.match(schema, /conversationScope\s+String\?/);
  assert.match(schema, /@@unique\(\[enterpriseId, customerId, conversationScope, messageId\], map: "WecomSmartReplyResult_scope_message_key"\)/);
  assert.match(service, /actor\.userId.*binding\.suiteId.*binding\.corpId.*binding\.wecomUserId.*input\.externalUserId/);
});

test("tenant and member permissions are server-side", () => {
  assert.match(service, /enterpriseId: actor\.enterpriseId, userId: actor\.userId/);
  assert.match(route, /requireApplicationIdentity/);
});

test("DataZone 48002 fails closed", () => {
  assert.match(read("lib/wecom/datazone-client.ts"), /48002.*BLOCKED_DATAZONE_PERMISSION/);
});

test("AI failure remains retryable and does not send", () => {
  assert.match(service, /safeDataZoneError/);
  assert.doesNotMatch(service, /sendChatMessage/);
});

test("reply is editable and duplicate regeneration is rejected", () => {
  assert.match(panel, /onReplyChange/);
  assert.match(service, /input\.regenerate.*REGENERATE_UNAVAILABLE/);
});

test("safe copy is the only WeCom reply action", () => {
  assert.match(panel, /复制回复/);
  assert.match(panel, /系统不会自动发送/);
  assert.match(panel, /mode === "wecom" \? onConfirmSend : onCopy/);
  assert.doesNotMatch(panel, /useEffect\([^)]*onConfirmSend\(\)/s);
});

test("native send capability is not registered and server send route is closed", () => {
  assert.doesNotMatch(client, /sendChatMessage/);
  assert.match(client, /jsApiList: \["getContext", "getCurExternalContact"\]/);
  assert.match(sendRoute, /SAFE_COPY_ONLY/);
});

test("analysis failure retains any visible reply and does not claim no message", () => {
  assert.match(panel, /已保留现有回复/);
  assert.match(panel, /尚未收到有效专区通知，不能判断为客户没有消息/);
});

test("manual paste is absent from the formal reply panel", () => {
  assert.doesNotMatch(panel, /placeholder=.*粘贴|onSourceChange|id="communication"/);
});

test("message plaintext and decrypted keys are not persisted", () => {
  assert.doesNotMatch(schema, /secretKey|messageText|replyText/);
  assert.match(schema, /replyHash\s+String/);
});

test("corp-specific configuration forbids global key and knowledge fallback", () => {
  const zoneClient = read("lib/wecom/datazone-client.ts");
  assert.match(zoneClient, /WECOM_DATAZONE_CORPS_JSON/);
  assert.doesNotMatch(zoneClient, /WECOM_DATAZONE_PRIVATE_KEYS_JSON|WECOM_DATAZONE_PRIVATE_KEY\?\./);
  assert.match(service, /configuration\.knowledgeBaseId/);
});
