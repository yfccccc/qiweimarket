"use strict";
const assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { createFixture } = require("./nginx-named-topology.test");
const { applicationAuthConfig } = require("../tools/nginx-application-auth");
const { verifyNamed, NAMED_VHOST_SHA256: oldHash, APPLICATION_AUTH_VHOST_SHA256: newHash } = require("../tools/nginx-upstream-transform");
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "marketclaw-application-auth-"));
try {
  const f = createFixture(temporary), original = Buffer.from(f.named), revised = applicationAuthConfig(original);
  assert.equal(revised.toString().replace(/(?<=\n)    auth_basic off;(?=\n)/, '    auth_basic "Maxia Internal Test";\n    auth_basic_user_file /www/server/nginx/conf/.htpasswd_market_maxia;'), f.named);
  assert.throws(() => applicationAuthConfig(Buffer.concat([original, Buffer.from("\n")])), /identity mismatch/);
  assert.throws(() => applicationAuthConfig(revised), /identity mismatch/);
  const verify = (hash, migrated = hash, phase = "predeploy", port = "3212") => verifyNamed(f.vhost, f.upstream, "3212", hash, migrated, "3213", "3212", "3210", phase, port);
  verify(oldHash);
  fs.writeFileSync(f.vhost, revised);
  assert.throws(() => verify(oldHash), /contract mismatch/);
  assert.throws(() => verify(newHash, oldHash), /identity mismatch/);
  assert.throws(() => verify("0".repeat(64)), /identity mismatch/);
  for (const [phase, port] of Object.entries({predeploy:"3212", "candidate-started":"3212", "pre-cutover":"3212", "post-cutover":"3213", acceptance:"3213", rollback:"3213", "post-rollback":"3212"})) {
    fs.writeFileSync(f.upstream, `upstream marketclaw_active {\n    server 127.0.0.1:${port};\n    keepalive 32;\n}\n`);
    assert.match(verify(newHash, newHash, phase, port), /profile=APPLICATION_AUTH_V1/);
  }
  fs.appendFileSync(f.vhost, "\nlocation /extra { return 200; }\n");
  assert.throws(() => verify(newHash), /contract mismatch/);
  fs.writeFileSync(f.vhost, revised);
  fs.appendFileSync(path.join(temporary,"includes/marketclaw-preprod-cnas-63883d14.conf"), "\n");
  assert.throws(() => verify(newHash), /include contract mismatch/);
  console.log("applicationAuthConfig=PASS exactTwoLineChange=true phases=7 unknownHashMixedProfileExtraRouteChangedInclude=REJECTED");
} finally { fs.rmSync(temporary, {recursive:true, force:true}); }
