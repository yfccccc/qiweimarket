"use strict";
const fs = require("node:fs");
const crypto = require("node:crypto");
const { NAMED_VHOST_SHA256, APPLICATION_AUTH_VHOST_SHA256, readExactFile } = require("./nginx-upstream-transform");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");

// One reviewed byte transformation, not a general Nginx editor. Includes,
// upstream, certificates and every other domain remain untouched.
function applicationAuthConfig(bytes) {
  if (hash(bytes) !== NAMED_VHOST_SHA256) throw new Error("historical vhost identity mismatch");
  const result = Buffer.from(bytes.toString("utf8").replace(
    '    auth_basic "Maxia Internal Test";\n    auth_basic_user_file /www/server/nginx/conf/.htpasswd_market_maxia;',
    "    auth_basic off;"));
  if (hash(result) !== APPLICATION_AUTH_VHOST_SHA256) throw new Error("application-auth vhost identity mismatch");
  return result;
}
if (require.main === module) {
  try {
    if (process.argv.length !== 4) throw new Error("requires original vhost and new output file");
    fs.writeFileSync(process.argv[3], applicationAuthConfig(readExactFile(process.argv[2])), {flag:"wx", mode:0o600});
    console.log(`applicationAuthConfig=PREPARED sha256=${APPLICATION_AUTH_VHOST_SHA256}`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { applicationAuthConfig };
