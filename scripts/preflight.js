const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");

const root = path.resolve(__dirname, "..");

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envPath = path.join(root, ".env");
  const definitions = fs.readFileSync(envPath, "utf8").split(/\r?\n/).filter(line => /^\s*DATABASE_URL\s*=/.test(line) && !/^\s*#/.test(line));
  if (definitions.length !== 1) throw new Error(`DATABASE_URL definition count must be 1, received ${definitions.length}`);
  let value = definitions[0].slice(definitions[0].indexOf("=") + 1).trim();
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
  if (!value) throw new Error("DATABASE_URL is empty");
  process.env.DATABASE_URL = value;
  return value;
}

function listener(host, port) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    socket.setTimeout(3000);
    socket.once("connect", () => { socket.destroy(); resolve(true); });
    socket.once("timeout", () => { socket.destroy(); reject(new Error(`PostgreSQL listener timeout at ${host}:${port}`)); });
    socket.once("error", reject);
  });
}

async function main() {
  const parsed = new URL(loadDatabaseUrl());
  const scheme = parsed.protocol.replace(/:$/, "");
  if (scheme !== "postgresql" && scheme !== "postgres") throw new Error(`unsupported database scheme: ${scheme}`);
  const host = parsed.hostname;
  const port = Number(parsed.port || 5432);
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  const user = decodeURIComponent(parsed.username);
  await listener(host, port);
  const prisma = new PrismaClient();
  try {
    const [identity] = await prisma.$queryRaw`SELECT current_database() AS database, current_user AS "user", current_setting('server_version') AS version, current_setting('port') AS port`;
    const pack = await prisma.businessPack.findFirst({ where: { id: "bp-cnas-sample", enterpriseId: "enterprise-local", enabled: true }, select: { id: true } });
    const assets = await prisma.arsenalItem.count({ where: { businessPackId: "bp-cnas-sample", status: "published" } });
    if (!pack || assets < 8) throw new Error("CNAS BusinessPack or expected assets are unavailable");
    const difySource = fs.readFileSync(path.join(root, "lib", "ai", "dify-adapter.ts"), "utf8");
    const difyEnabled = !/DIFY_ADAPTER_ENABLED\s*=\s*false/.test(difySource);
    if (difyEnabled) throw new Error("Dify adapter must remain disabled");
    console.log(JSON.stringify({ status: "PASS", node: process.version, scheme, host, port, database, user, listener: true, connectedDatabase: identity.database, connectedUser: identity.user, postgresVersion: identity.version, connectedPort: Number(identity.port), businessPackAvailable: true, cnasAssetCount: assets, difyEnabled: false, fullConnectionStringExposed: false, secretExposed: false }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(() => {
  // Never forward driver/parser error text: it can contain connection material.
  console.error("preflight=FAIL details=REDACTED");
  process.exitCode = 1;
});
