const fs = require("node:fs");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const authCode = process.env.WECOM_PROCESS_AUTH_CODE || "";
const counterFile = process.env.WECOM_PROCESS_COUNTER_FILE || "";
const mode = process.env.WECOM_PROCESS_MODE || "success";
if (!process.env.DATABASE_URL || !authCode || !counterFile) throw new Error("WECOM_PROCESS_FIXTURE_INVALID");

const prisma = new PrismaClient();
const provider = {
  clearWecomProviderCaches() {},
  getAuthInfo: async () => ({ agentId: process.env.WECOM_PROCESS_AGENT_ID || null }),
  exchangePermanentCode: async () => {
    fs.appendFileSync(counterFile, "exchange\n", "utf8");
    if (mode === "crash_after_exchange") process.exit(77);
    await new Promise(resolve => setTimeout(resolve, 150));
    return {
      corpId: process.env.WECOM_PROCESS_CORP_ID,
      corpName: process.env.WECOM_PROCESS_CORP_NAME,
      permanentCode: process.env.WECOM_PROCESS_PERMANENT_CODE,
      agentId: process.env.WECOM_PROCESS_AGENT_ID || null,
      authUserId: process.env.WECOM_PROCESS_AUTH_USER_ID || null,
      rawAuthInfo: {}
    };
  }
};

const service = loadTypescriptModule(path.join(root, "lib/wecom/authorization-service.ts"), {
  "@/lib/prisma": { prisma },
  "@/lib/wecom/provider-client": provider
});

(async () => {
  let lastError;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const authorization = await service.installAuthorization(authCode);
      process.stdout.write(JSON.stringify({ status: "PASS", authorizationStatus: authorization.authorizationStatus }));
      return;
    } catch (error) {
      lastError = error;
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : error instanceof Error ? error.message : "UNKNOWN";
      if (code !== "WECOM_AUTHORIZATION_IN_PROGRESS") throw error;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  }
  throw lastError || new Error("WECOM_PROCESS_RETRY_EXHAUSTED");
})().catch(error => {
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : error instanceof Error ? error.message : "UNKNOWN";
  process.stderr.write(JSON.stringify({ status: "FAIL", code }));
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
