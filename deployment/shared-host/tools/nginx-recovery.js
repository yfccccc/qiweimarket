"use strict";

// Recovery consumes the existing pre-cutover evidence, never the damaged file.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { verifyNamed, verifyNamedSources, readExactFile, requireTopologyState } = require("./nginx-upstream-transform");
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const native = value => process.platform === "win32" ? value.replace(/^\/([a-z])\//i, (_, d) => `${d}:/`) : value;
const shellPath = value => process.platform === "win32" ? value.replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`).replace(/\\/g, "/") : value;
function value(name) {
  const result = process.env[name];
  if (!result) throw new Error(`${name} is required`);
  return result;
}
function exactPath(input, directory = false) {
  const text = native(input);
  if (!path.isAbsolute(text) || text.split(/[\\/]/).some(part => part === ".." || part === ".")) throw new Error("non-canonical recovery path");
  const resolved = path.resolve(text);
  const real = fs.realpathSync(resolved);
  if (real.toLowerCase() !== resolved.toLowerCase() || (process.platform !== "win32" && real !== resolved)) throw new Error("recovery symlink or path escape");
  const stat = fs.lstatSync(resolved);
  if (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1) throw new Error("unsafe recovery file type");
  return resolved;
}
function context() {
  const current = value("MARKETCLAW_ACTIVE_PORT"), candidate = value("MARKETCLAW_CANDIDATE_PORT"), rollback = value("MARKETCLAW_ROLLBACK_PORT"), dark = value("MARKETCLAW_OCCUPIED_DARK_PORT");
  requireTopologyState(current, candidate, rollback, dark, "post-rollback", rollback);
  return {
    current, candidate, rollback, dark,
    app: value("MARKETCLAW_ACTIVE_APP_CONTAINER"), caddy: value("MARKETCLAW_ACTIVE_CADDY_CONTAINER"),
    image: value("MARKETCLAW_ACTIVE_IMAGE_ID"), storage: value("MARKETCLAW_ACTIVE_STORAGE_VOLUME"),
    vhost: exactPath(value("MARKETCLAW_NGINX_VHOST_PATH")), upstream: exactPath(value("MARKETCLAW_NGINX_UPSTREAM_PATH")),
  };
}
function upstreamFor(port) { return `upstream marketclaw_active {\n    server 127.0.0.1:${port};\n    keepalive 32;\n}\n`; }
function root() { return exactPath(value("MARKETCLAW_NGINX_EVIDENCE_ROOT"), true); }
function snapshotDirectory(id) {
  if (!/^\d{8}T\d{6}Z-switch-candidate-[A-Za-z0-9]+$/.test(id)) throw new Error("uncontrolled snapshot identifier");
  return exactPath(path.join(root(), id), true);
}
function sources(ctx) {
  verifyNamedSources(ctx.vhost, ctx.upstream, value("MARKETCLAW_TOPOLOGY_VHOST_SHA256"), value("MARKETCLAW_MIGRATED_VHOST_SHA256"));
}
function metadata(ctx, id, bytes) {
  return { schema: 1, origin: "verified-pre-cutover", id, evidenceRoot: root(), context: ctx,
    vhostSha256: value("MARKETCLAW_TOPOLOGY_VHOST_SHA256"), upstreamSha256: hash(bytes) };
}
function seal(directory) {
  const ctx = context(), id = path.basename(directory), target = snapshotDirectory(id);
  if (exactPath(directory, true) !== target) throw new Error("snapshot source mismatch");
  verifyNamed(ctx.vhost, ctx.upstream, ctx.current, value("MARKETCLAW_TOPOLOGY_VHOST_SHA256"), value("MARKETCLAW_MIGRATED_VHOST_SHA256"), ctx.candidate, ctx.rollback, ctx.dark, "pre-cutover", ctx.current);
  const before = readExactFile(exactPath(path.join(target, "upstream.before")));
  if (before.toString() !== upstreamFor(ctx.rollback) || hash(readExactFile(exactPath(path.join(target, "vhost.before")))) !== value("MARKETCLAW_TOPOLOGY_VHOST_SHA256")) throw new Error("snapshot is not the verified rollback topology");
  const bytes = Buffer.from(JSON.stringify(metadata(ctx, id, before)) + "\n");
  fs.writeFileSync(path.join(target, "rollback-snapshot.json"), bytes, {flag: "wx", mode: 0o600});
  console.log(`rollbackSnapshot=VERIFIED id=${id} sha256=${hash(bytes)}`);
}
function trusted() {
  const ctx = context(); sources(ctx);
  const id = value("MARKETCLAW_ROLLBACK_SNAPSHOT_ID"), directory = snapshotDirectory(id);
  const digest = value("MARKETCLAW_ROLLBACK_SNAPSHOT_SHA256");
  if (!/^[0-9a-f]{64}$/.test(digest)) throw new Error("invalid independently pinned snapshot digest");
  const bytes = readExactFile(exactPath(path.join(directory, "rollback-snapshot.json")));
  if (hash(bytes) !== digest) throw new Error("trusted snapshot hash mismatch");
  const upstream = readExactFile(exactPath(path.join(directory, "upstream.before")));
  if (JSON.stringify(JSON.parse(bytes)) !== JSON.stringify(metadata(ctx, id, upstream))) throw new Error("trusted snapshot source or identity mismatch");
  if (hash(readExactFile(exactPath(path.join(directory, "vhost.before")))) !== value("MARKETCLAW_TOPOLOGY_VHOST_SHA256") || upstream.toString() !== upstreamFor(ctx.rollback)) throw new Error("trusted snapshot content mismatch");
  return { ctx, upstream, id };
}
function capture() {
  const ctx = context(); sources(ctx);
  const directory = fs.mkdtempSync(path.join(root(), "recovery-"));
  fs.chmodSync(directory, 0o700);
  fs.writeFileSync(path.join(directory, "upstream.failed"), readExactFile(ctx.upstream), {flag: "wx", mode: 0o600});
  fs.writeFileSync(path.join(directory, "failure.json"), JSON.stringify({phase: value("MARKETCLAW_DEPLOYMENT_PHASE"), reason: "TOPOLOGY_UPSTREAM_INVALID", originalGateExit: 42, originalGateError: "NAMED_RC11_V1 upstream identity mismatch", context: ctx}) + "\n", {flag: "wx", mode: 0o600});
  console.log(shellPath(directory));
}
function install(directory) {
  const audit = exactPath(directory, true);
  if (path.dirname(audit) !== root() || !/^recovery-[A-Za-z0-9]+$/.test(path.basename(audit))) throw new Error("uncontrolled recovery evidence path");
  const {ctx, upstream} = trusted(); // Revalidate immediately before replacement.
  const temporary = `${ctx.upstream}.recovery-${crypto.randomBytes(12).toString("hex")}`;
  fs.writeFileSync(temporary, upstream, {flag: "wx", mode: 0o600});
  // The caller runs mv for portable same-directory atomic replacement. The
  // prepared bytes remain inside the destination directory, never an input path.
  fs.writeFileSync(path.join(audit, "replacement.json"), JSON.stringify({temporary, digest: hash(upstream)}) + "\n", {flag: "wx", mode: 0o600});
  console.log(shellPath(temporary));
}
try {
  const [action, argument] = process.argv.slice(2);
  if (action === "seal") seal(argument);
  else if (action === "capture") capture();
  else if (action === "verify") { const {ctx, id} = trusted(); console.log(`recoveryTarget=VERIFIED snapshot=${id} target=127.0.0.1:${ctx.rollback}`); }
  else if (action === "prepare") install(argument);
  else throw new Error("unknown recovery operation");
} catch (error) {
  console.error(`recoverySource=FAIL reason=${error.message}`);
  process.exitCode = 1;
}
