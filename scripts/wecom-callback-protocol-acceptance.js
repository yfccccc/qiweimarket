const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const { verifyWecomCallbackUrl } = loadTypescriptModule(path.join(root, "lib/wecom/callback-service-adapter.ts"));

function encryptEcho(message, key) {
  const messageBytes = Buffer.from(message, "utf8");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(messageBytes.length);
  let plain = Buffer.concat([crypto.randomBytes(16), length, messageBytes, Buffer.from("synthetic-receive-id", "utf8")]);
  const padding = 32 - (plain.length % 32);
  plain = Buffer.concat([plain, Buffer.alloc(padding, padding)]);
  const cipher = crypto.createCipheriv("aes-256-cbc", key, key.subarray(0, 16));
  cipher.setAutoPadding(false);
  return Buffer.concat([cipher.update(plain), cipher.final()]).toString("base64");
}

function signature(token, timestamp, nonce, encryptedEcho) {
  return crypto.createHash("sha1").update([token, timestamp, nonce, encryptedEcho].sort().join(""), "utf8").digest("hex");
}

const previousToken = process.env.WECOM_CALLBACK_TOKEN;
const previousEncodingAesKey = process.env.WECOM_ENCODING_AES_KEY;

try {
  const token = crypto.randomBytes(24).toString("hex");
  const key = crypto.randomBytes(32);
  process.env.WECOM_CALLBACK_TOKEN = token;
  process.env.WECOM_ENCODING_AES_KEY = key.toString("base64").replace(/=$/, "");

  const expectedEcho = "synthetic-verification-echo";
  const timestamp = "1700000000";
  const nonce = "synthetic-nonce";
  const encryptedEcho = encryptEcho(expectedEcho, key);
  const validParams = new URLSearchParams({
    msg_signature: signature(token, timestamp, nonce, encryptedEcho),
    timestamp,
    nonce,
    echostr: encryptedEcho
  });

  const valid = verifyWecomCallbackUrl(validParams);
  assert.equal(valid.ok, true);
  assert.equal(valid.echo, expectedEcho);

  const invalidSignature = new URLSearchParams(validParams);
  invalidSignature.set("msg_signature", "0".repeat(40));
  assert.deepEqual(verifyWecomCallbackUrl(invalidSignature), {
    ok: false,
    status: "INVALID_SIGNATURE",
    httpStatus: 403
  });

  assert.deepEqual(verifyWecomCallbackUrl(new URLSearchParams()), {
    ok: false,
    status: "MISSING_PARAMETERS",
    httpStatus: 400
  });

  const malformedEcho = "not-valid-ciphertext";
  const malformed = new URLSearchParams({
    msg_signature: signature(token, timestamp, nonce, malformedEcho),
    timestamp,
    nonce,
    echostr: malformedEcho
  });
  assert.deepEqual(verifyWecomCallbackUrl(malformed), {
    ok: false,
    status: "INVALID_ECHO",
    httpStatus: 400
  });

  console.log(JSON.stringify({
    suite: "WECOM_CALLBACK_PROTOCOL_ACCEPTANCE",
    status: "PASS",
    tests: {
      validSignature: "PASS",
      invalidSignature: "PASS",
      decrypt: "PASS",
      malformedRequest: "PASS"
    },
    credentialValueOutput: false
  }));
} finally {
  if (previousToken === undefined) delete process.env.WECOM_CALLBACK_TOKEN;
  else process.env.WECOM_CALLBACK_TOKEN = previousToken;
  if (previousEncodingAesKey === undefined) delete process.env.WECOM_ENCODING_AES_KEY;
  else process.env.WECOM_ENCODING_AES_KEY = previousEncodingAesKey;
}
