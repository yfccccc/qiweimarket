const assert = require("node:assert/strict");
const { test, beforeEach, afterEach } = require("node:test");
const crypto = require("node:crypto");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const adapter = loadTypescriptModule(path.join(root, "lib/wecom/callback-service-adapter.ts"));
const logger = loadTypescriptModule(path.join(root, "lib/wecom/callback-observability.ts"));
const command = loadTypescriptModule(path.join(root, "app/api/wecom/command/route.ts"), {
  "next/server": { NextResponse: Response },
  "@/lib/wecom/authorization-service": {},
  "@/lib/wecom/authorization-notifications": {}
});
const envNames = ["WECOM_CALLBACK_TOKEN", "WECOM_ENCODING_AES_KEY", "WECOM_SUITE_ID", "WECOM_CORP_ID", "WECOM_RECEIVE_ID"];
const suite = "synthetic-suite-identity";
const corp = "synthetic-provider-corp";
const message = "synthetic-private-echo\n精确原文";
const nonce = "synthetic-private-nonce";
let previous, token, key, aes, records, oldWarn, oldInfo;
const hash = value => crypto.createHash("sha256").update(value, "utf8").digest("hex");

beforeEach(() => {
  previous = Object.fromEntries(envNames.map(name => [name, process.env[name]]));
  token = crypto.randomBytes(24).toString("hex");
  key = crypto.randomBytes(32);
  aes = key.toString("base64").slice(0, -1);
  Object.assign(process.env, { WECOM_CALLBACK_TOKEN: token, WECOM_ENCODING_AES_KEY: aes, WECOM_SUITE_ID: suite, WECOM_CORP_ID: corp });
  delete process.env.WECOM_RECEIVE_ID;
  records = [];
  oldWarn = console.warn; oldInfo = console.info;
  console.warn = (...args) => records.push(args);
  console.info = (...args) => records.push(args);
});
afterEach(() => {
  console.warn = oldWarn; console.info = oldInfo;
  for (const name of envNames) {
    if (previous[name] === undefined) delete process.env[name];
    else process.env[name] = previous[name];
  }
});

function challenge(receiver, plaintext = message) {
  const bytes = Buffer.from(plaintext, "utf8");
  const size = Buffer.alloc(4); size.writeUInt32BE(bytes.length);
  const unpadded = Buffer.concat([crypto.randomBytes(16), size, bytes, Buffer.from(receiver, "utf8")]);
  const padding = 32 - unpadded.length % 32;
  const cipher = crypto.createCipheriv("aes-256-cbc", key, key.subarray(0, 16));
  cipher.setAutoPadding(false);
  const encrypted = Buffer.concat([cipher.update(Buffer.concat([unpadded, Buffer.alloc(padding, padding)])), cipher.final()]).toString("base64");
  return sign(encrypted);
}
function sign(encrypted) {
  const timestamp = "1700000000";
  const signature = crypto.createHash("sha1").update([token, timestamp, nonce, encrypted].sort().join(""), "utf8").digest("hex");
  return new URLSearchParams({ msg_signature: signature, timestamp, nonce, echostr: encrypted });
}
async function request(params) {
  return command.GET(new Request(`http://localhost/api/wecom/command?${params}`, {
    headers: { Cookie: "synthetic-private-cookie", Authorization: "Bearer synthetic-private-bearer" }
  }));
}
function noRaw(params, receiver) {
  const serialized = JSON.stringify(records);
  for (const value of [token, aes, message, nonce, suite, corp, receiver, params.get("echostr"), params.get("msg_signature"), "synthetic-private-cookie", "synthetic-private-bearer"]) {
    if (value) assert.equal(serialized.includes(value), false, "Raw callback material must not enter diagnostics");
  }
}
async function mismatch(receiver, matchCorp) {
  const params = challenge(receiver);
  const response = await request(params);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { status: "INVALID_RECEIVER" });
  assert.equal(records.length, 1);
  const record = records[0][1];
  assert.equal(record.actualReceiverSha256, hash(receiver));
  assert.equal(record.expectedSuiteSha256, hash(suite));
  assert.equal(record.providerCorpSha256, process.env.WECOM_CORP_ID ? hash(process.env.WECOM_CORP_ID) : null);
  assert.equal(record.receiverMatchSuite, false);
  assert.equal(record.receiverMatchCorp, matchCorp);
  assert.equal(record.correlationId, response.headers.get("x-correlation-id"));
  assert.match(record.correlationId, /^[a-f0-9-]{36}$/);
  assert.equal(record.route, "command"); assert.equal(record.phase, "receiver");
  assert.equal(record.method, "GET"); assert.equal(record.path, "/api/wecom/command");
  assert.equal(Number.isNaN(Date.parse(record.timestamp)), false);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(Object.keys(record).sort(), ["timestamp", "correlationId", "route", "path", "method", "phase", "status", "httpStatus", "elapsedMs", "actualReceiverSha256", "expectedSuiteSha256", "providerCorpSha256", "receiverMatchSuite", "receiverMatchCorp"].sort());
  noRaw(params, receiver);
}

test("SuiteID match returns exact plaintext with no receiver diagnostic", async () => {
  const params = challenge(suite);
  const response = await request(params);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), message);
  assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.equal(records[0][1].actualReceiverSha256, undefined);
  noRaw(params, suite);
});
test("CorpID match remains 403 and is classified only by hashes", () => mismatch(corp, true));
test("Unknown receiver remains 403", () => mismatch("synthetic-unknown-receiver", false));
test("Empty decrypted receiver remains 403", () => mismatch("", false));
test("UTF-8 and whitespace are hashed exactly without normalization", () => mismatch(" 其他接收方-é-e\u0301\n", false));
test("Absent provider CorpID yields null hash and false match", async () => {
  delete process.env.WECOM_CORP_ID;
  await mismatch("synthetic-unknown-receiver", false);
});
for (const missing of [undefined, ""]) {
  test(`Missing SuiteID (${missing === undefined ? "unset" : "empty"}) cannot fall back to CorpID or RECEIVE_ID`, async () => {
    if (missing === undefined) delete process.env.WECOM_SUITE_ID;
    else process.env.WECOM_SUITE_ID = missing;
    process.env.WECOM_RECEIVE_ID = corp;
    const params = challenge(corp);
    const response = await request(params);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { status: "VERIFICATION_NOT_CONFIGURED" });
    assert.equal(records[0][1].phase, "configuration");
    assert.equal(records[0][1].actualReceiverSha256, undefined);
    noRaw(params, corp);
  });
}
test("Bad signature produces no receiver hash even for a CorpID ciphertext", async () => {
  const params = challenge(corp); params.set("msg_signature", "0".repeat(40));
  const response = await request(params);
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { status: "INVALID_SIGNATURE" });
  assert.equal(records[0][1].actualReceiverSha256, undefined);
  noRaw(params, corp);
});
test("Signed invalid ciphertext and missing parameters produce no receiver hash", async () => {
  for (const params of [sign("AAAA"), new URLSearchParams()]) {
    const response = await request(params);
    assert.equal(response.status, 400);
    assert.equal(records.at(-1)[1].actualReceiverSha256, undefined);
  }
});
test("Generic events verifier and POST do not acquire GET receiver diagnostics", async () => {
  const params = challenge(corp, "<xml><InfoType>suite_ticket</InfoType></xml>");
  assert.deepEqual(adapter.verifyWecomCallbackUrl(params), { ok: false, status: "INVALID_RECEIVER", httpStatus: 403 });
  const encrypted = params.get("echostr"); params.delete("echostr");
  const response = await adapter.verifyWecomCallbackPost(new Request(`http://localhost/api/wecom/command?${params}`, {
    method: "POST", headers: { "content-type": "application/xml" }, body: `<xml><Encrypt>${encrypted}</Encrypt></xml>`
  }));
  assert.deepEqual(response, { ok: false, status: "INVALID_RECEIVER", httpStatus: 403 });
  assert.equal(records.length, 0);
});
test("Logger projects only validated hash fields and rejects raw or wrong-phase context", () => {
  const params = challenge(corp);
  const diagnostic = adapter.verifyWecomCallbackUrl(params, { command: true }).receiverDiagnostic;
  const input = { status: "INVALID_RECEIVER", httpStatus: 403, elapsedMs: 0, receiverDiagnostic: { ...diagnostic, receiver: corp, echostr: params.get("echostr"), token, actualReceiverLength: corp.length, expectedSuiteLength: suite.length } };
  logger.logWecomCallbackVerificationFailure(input);
  assert.equal(records[0][1].actualReceiverSha256, hash(corp));
  assert.equal(records[0][1].actualReceiverLength, undefined);
  assert.equal(records[0][1].expectedSuiteLength, undefined);
  const unsafeObject = { toString: () => hash(corp), toJSON: () => corp };
  for (const change of [{ route: "events" }, { status: "INVALID_SIGNATURE" }, { httpStatus: 400 },
    { receiverDiagnostic: { ...diagnostic, actualReceiverSha256: corp } },
    { receiverDiagnostic: { ...diagnostic, actualReceiverSha256: unsafeObject } },
    { receiverDiagnostic: { ...diagnostic, expectedSuiteSha256: unsafeObject } },
    { receiverDiagnostic: { ...diagnostic, providerCorpSha256: unsafeObject } }]) {
    logger.logWecomCallbackVerificationFailure({ ...input, ...change });
    assert.equal(records.at(-1)[1].actualReceiverSha256, undefined);
  }
  noRaw(params, corp);
});
