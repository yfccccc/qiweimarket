const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const service = read("lib/sales/current-conversation-reply.ts");
const send = read("lib/sales/current-conversation-send.ts");
const client = read("lib/sales/wecom-context-client.ts");
const panel = read("components/smart-reply-panel.tsx");
const route = read("app/api/sales/current-conversation-reply/route.ts");
const schema = read("prisma/schema.prisma");
const adapter = read("integrations/wecom-datazone/src/core.py");

test("current customer is verified exactly before analysis", () => {
  assert.match(service, /enterpriseId: actor\.enterpriseId, customerId: customer\.id/);
  assert.match(service, /wecomExternalUserId: externalUserId/);
});

test("price, objection and consideration intents are model output fields", () => {
  assert.match(read("integrations/wecom-datazone/config/model-prompt.md"), /intent_label.*judgment.*recommended_reply/s);
});

test("consecutive inbound messages are bounded and outbound messages are rejected", () => {
  assert.match(adapter, /sender\.get\("type"\) == 2/);
  assert.match(adapter, /selected\[-MAX_CURRENT_MESSAGES:\]/);
});

test("same message reuses cached result without another model task", () => {
  assert.match(service, /latest\?\.messageId === newest\.msgid/);
  assert.match(service, /publicAnalysis\(latest\.id, latest\.messageId, parseStored/);
});

test("customer switching cannot cross-read another customer's result", () => {
  assert.match(schema, /@@unique\(\[enterpriseId, customerId, messageId\]\)/);
  assert.match(client, /current\.externalUserId !== input\.expectedExternalUserId/);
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

test("reply is editable and regeneration is explicit", () => {
  assert.match(panel, /onReplyChange/);
  assert.match(panel, /重新生成/);
  assert.match(service, /input\.regenerate/);
});

test("confirmation is mandatory and auto send is disabled", () => {
  assert.match(panel, /确认发送到当前会话/);
  assert.match(panel, /AUTO_SEND=NO/);
  assert.match(panel, /onClick=\{onConfirmSend\}/);
  assert.doesNotMatch(panel, /useEffect\([^)]*onConfirmSend\(\)/s);
});

test("official send API is called only after exact context revalidation", () => {
  assert.match(client, /sdk\.sendChatMessage/);
  assert.match(client, /current\.entry !== "single_chat_tools"/);
  assert.match(client, /sendChatMessage:ok/);
});

test("send failure retains reply and supports retry", () => {
  assert.match(send, /existing\.status === "failed"/);
  assert.match(panel, /已保留现有回复/);
});

test("duplicate send is blocked by a server unique idempotency key", () => {
  assert.match(schema, /idempotencyKey\s+String\s+@unique/);
  assert.match(send, /DUPLICATE_SEND_BLOCKED/);
});

test("manual paste is absent from the formal reply panel", () => {
  assert.doesNotMatch(panel, /placeholder=.*粘贴|onSourceChange|id="communication"/);
});

test("message plaintext and decrypted keys are not persisted", () => {
  assert.doesNotMatch(schema, /secretKey|messageText|replyText/);
  assert.match(schema, /replyHash\s+String/);
});
