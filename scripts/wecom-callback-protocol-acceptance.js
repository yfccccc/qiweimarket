const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const adapterPath = path.join(root, "lib/wecom/callback-service-adapter.ts");
const adapterSource = fs.readFileSync(adapterPath, "utf8");
const commandRouteSource = fs.readFileSync(path.join(root, "app/api/wecom/command/route.ts"), "utf8");
const eventRouteSource = fs.readFileSync(path.join(root, "app/api/wecom/events/route.ts"), "utf8");
const { verifyWecomCallbackPost, verifyWecomCallbackUrl } = loadTypescriptModule(adapterPath);
const commandRoute = loadTypescriptModule(path.join(root, "app/api/wecom/command/route.ts"));

function alphanumeric(length) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let output = "";
  while (output.length < length) output += alphabet[crypto.randomInt(0, alphabet.length)];
  return output;
}

function encryptMessage(message, key, receiverId) {
  const messageBytes = Buffer.from(message, "utf8");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(messageBytes.length);
  let plain = Buffer.concat([crypto.randomBytes(16), length, messageBytes, Buffer.from(receiverId, "utf8")]);
  const padding = 32 - (plain.length % 32);
  plain = Buffer.concat([plain, Buffer.alloc(padding, padding)]);
  const cipher = crypto.createCipheriv("aes-256-cbc", key, key.subarray(0, 16));
  cipher.setAutoPadding(false);
  return Buffer.concat([cipher.update(plain), cipher.final()]).toString("base64");
}

function signature(token, timestamp, nonce, encrypted) {
  return crypto.createHash("sha1").update([token, timestamp, nonce, encrypted].sort().join(""), "utf8").digest("hex");
}

function postRequest({ token, encrypted, timestamp, nonce, signatureOverride, contentType = "application/xml", bodyOverride, contentLength, omitContentLength = false }) {
  const msgSignature = signatureOverride ?? signature(token, timestamp, nonce, encrypted);
  const url = new URL("https://market.zhengmu.cn/api/wecom/command");
  url.searchParams.set("msg_signature", msgSignature);
  url.searchParams.set("timestamp", timestamp);
  url.searchParams.set("nonce", nonce);
  const body = bodyOverride ?? `<xml><ToUserName><![CDATA[rc9-acceptance.invalid]]></ToUserName><Encrypt><![CDATA[${encrypted}]]></Encrypt></xml>`;
  const headers = { "content-type": contentType };
  if (!omitContentLength) headers["content-length"] = String(contentLength ?? Buffer.byteLength(body, "utf8"));
  return new Request(url, {
    method: "POST",
    headers,
    body
  });
}

const previous = {
  token: process.env.WECOM_CALLBACK_TOKEN,
  aes: process.env.WECOM_ENCODING_AES_KEY,
  corp: process.env.WECOM_CORP_ID,
  receive: process.env.WECOM_RECEIVE_ID
};

(async () => {
  const token = alphanumeric(48);
  const encodingAesKey = alphanumeric(43);
  const key = Buffer.from(`${encodingAesKey}=`, "base64");
  const receiverId = "ww-rc9-synthetic-receiver";
  const timestamp = "1700000000";
  const nonce = "rc9-synthetic-nonce";
  const eventXml = `<xml><ToUserName><![CDATA[rc9-acceptance.invalid]]></ToUserName><CreateTime>${timestamp}</CreateTime><Event><![CDATA[change_external_contact]]></Event><ChangeType><![CDATA[rc9_acceptance_probe]]></ChangeType><EventID><![CDATA[rc9-idempotency-probe]]></EventID></xml>`;

  process.env.WECOM_CALLBACK_TOKEN = token;
  process.env.WECOM_ENCODING_AES_KEY = encodingAesKey;
  process.env.WECOM_CORP_ID = receiverId;
  delete process.env.WECOM_RECEIVE_ID;

  const encryptedEcho = encryptMessage("synthetic-verification-echo", key, receiverId);
  const validGet = new URLSearchParams({ msg_signature: signature(token, timestamp, nonce, encryptedEcho), timestamp, nonce, echostr: encryptedEcho });
  assert.deepEqual(verifyWecomCallbackUrl(validGet), { ok: true, echo: "synthetic-verification-echo" });

  const invalidGet = new URLSearchParams(validGet);
  invalidGet.set("msg_signature", "0".repeat(40));
  assert.deepEqual(verifyWecomCallbackUrl(invalidGet), { ok: false, status: "INVALID_SIGNATURE", httpStatus: 403 });

  const validGetUrl = new URL("https://market.zhengmu.cn/api/wecom/command");
  for (const [keyName, value] of validGet.entries()) validGetUrl.searchParams.set(keyName, value);
  const validGetResponse = await commandRoute.GET(new Request(validGetUrl));
  assert.equal(validGetResponse.status, 200);
  assert.equal(await validGetResponse.text(), "synthetic-verification-echo");
  const invalidGetUrl = new URL(validGetUrl);
  invalidGetUrl.searchParams.set("msg_signature", "0".repeat(40));
  const invalidGetResponse = await commandRoute.GET(new Request(invalidGetUrl));
  assert.equal(invalidGetResponse.status, 403);

  const encryptedPost = encryptMessage(eventXml, key, receiverId);
  const validPost = await verifyWecomCallbackPost(postRequest({ token, encrypted: encryptedPost, timestamp, nonce }));
  assert.equal(validPost.ok, true);
  assert.equal(validPost.httpStatus, 200);
  assert.equal(validPost.response, "success");
  assert.equal(validPost.businessWriteAuthorized, false);

  const invalidPost = await verifyWecomCallbackPost(postRequest({ token, encrypted: encryptedPost, timestamp, nonce, signatureOverride: "0".repeat(40) }));
  assert.deepEqual(invalidPost, { ok: false, status: "INVALID_SIGNATURE", httpStatus: 403 });
  assert.notEqual(validPost.httpStatus, invalidPost.httpStatus);

  const validRouteResponse = await commandRoute.POST(postRequest({ token, encrypted: encryptedPost, timestamp, nonce }));
  const invalidRouteResponse = await commandRoute.POST(postRequest({ token, encrypted: encryptedPost, timestamp, nonce, signatureOverride: "0".repeat(40) }));
  assert.equal(validRouteResponse.status, 200);
  assert.equal(await validRouteResponse.text(), "success");
  assert.equal(invalidRouteResponse.status, 403);

  const wrongAesKey = Buffer.from(`${alphanumeric(43)}=`, "base64");
  const wrongAesPayload = encryptMessage(eventXml, wrongAesKey, receiverId);
  const wrongAes = await verifyWecomCallbackPost(postRequest({ token, encrypted: wrongAesPayload, timestamp, nonce }));
  assert.equal(wrongAes.ok, false);
  assert.ok(wrongAes.httpStatus === 400 || wrongAes.httpStatus === 403);

  const wrongReceiverPayload = encryptMessage(eventXml, key, "ww-wrong-receiver");
  const wrongReceiver = await verifyWecomCallbackPost(postRequest({ token, encrypted: wrongReceiverPayload, timestamp, nonce }));
  assert.deepEqual(wrongReceiver, { ok: false, status: "INVALID_RECEIVER", httpStatus: 403 });

  const malformed = await verifyWecomCallbackPost(postRequest({ token, encrypted: encryptedPost, timestamp, nonce, bodyOverride: "<xml><Encrypt>malformed</xml>" }));
  assert.deepEqual(malformed, { ok: false, status: "INVALID_MESSAGE", httpStatus: 400 });

  const oversize = await verifyWecomCallbackPost(postRequest({ token, encrypted: encryptedPost, timestamp, nonce, contentLength: 65537 }));
  assert.deepEqual(oversize, { ok: false, status: "PAYLOAD_TOO_LARGE", httpStatus: 413 });

  const streamedOversize = await verifyWecomCallbackPost(postRequest({
    token,
    encrypted: encryptedPost,
    timestamp,
    nonce,
    bodyOverride: `<xml>${"A".repeat(65537)}</xml>`,
    omitContentLength: true
  }));
  assert.deepEqual(streamedOversize, { ok: false, status: "PAYLOAD_TOO_LARGE", httpStatus: 413 });

  const wrongContentType = await verifyWecomCallbackPost(postRequest({ token, encrypted: encryptedPost, timestamp, nonce, contentType: "application/json" }));
  assert.deepEqual(wrongContentType, { ok: false, status: "INVALID_CONTENT_TYPE", httpStatus: 415 });

  const wrongMethod = new Request("https://market.zhengmu.cn/api/wecom/command", { method: "PUT" });
  assert.deepEqual(await verifyWecomCallbackPost(wrongMethod), { ok: false, status: "METHOD_NOT_ALLOWED", httpStatus: 405 });

  const duplicateFirst = await verifyWecomCallbackPost(postRequest({ token, encrypted: encryptedPost, timestamp, nonce }));
  const duplicateRetry = await verifyWecomCallbackPost(postRequest({ token, encrypted: encryptedPost, timestamp, nonce }));
  assert.deepEqual(duplicateRetry, duplicateFirst);
  assert.equal(duplicateRetry.duplicateSafe, true);
  assert.equal(duplicateRetry.businessWriteAuthorized, false);

  assert.doesNotMatch(adapterSource, /@prisma|PrismaClient|battle-store|BattleRecord|console\.(?:log|info|warn|error)/);
  assert.match(commandRouteSource, /verifyWecomCallbackPost\(request\)/);
  assert.match(eventRouteSource, /verifyWecomCallbackPost\(request\)/);
  assert.doesNotMatch(adapterSource + commandRouteSource + eventRouteSource, new RegExp(token, "g"));
  assert.doesNotMatch(adapterSource + commandRouteSource + eventRouteSource, new RegExp(encodingAesKey, "g"));

  console.log(JSON.stringify({
    suite: "WECOM_CALLBACK_PROTOCOL_ACCEPTANCE",
    status: "PASS",
    tests: {
      validGetSignatureAndDecrypt: "PASS",
      invalidGetSignatureRejected: "PASS",
      getRouteIntegration: "PASS",
      validEncryptedPost: "PASS",
      invalidPostSignatureRejected: "PASS",
      postRouteIntegration: "PASS",
      validInvalidPostDiffer: "PASS",
      wrongAesRejected: "PASS",
      wrongReceiverRejected: "PASS",
      malformedBodyRejected: "PASS",
      oversizeBodyRejected: "PASS",
      streamedOversizeBodyRejected: "PASS",
      invalidContentTypeRejected: "PASS",
      invalidMethodRejected: "PASS",
      duplicateNoDoubleWrite: "PASS",
      syntheticBusinessWriteAuthorized: false,
      credentialAndLogRedaction: "PASS"
    },
    credentialValueOutput: false
  }));
})().finally(() => {
  if (previous.token === undefined) delete process.env.WECOM_CALLBACK_TOKEN; else process.env.WECOM_CALLBACK_TOKEN = previous.token;
  if (previous.aes === undefined) delete process.env.WECOM_ENCODING_AES_KEY; else process.env.WECOM_ENCODING_AES_KEY = previous.aes;
  if (previous.corp === undefined) delete process.env.WECOM_CORP_ID; else process.env.WECOM_CORP_ID = previous.corp;
  if (previous.receive === undefined) delete process.env.WECOM_RECEIVE_ID; else process.env.WECOM_RECEIVE_ID = previous.receive;
});
