export const MARKETCLAW_PRISMA_CONNECTION_LIMIT = 2;
export const MARKETCLAW_PRISMA_POOL_TIMEOUT_SECONDS = 10;

function requireFixedRuntimeValue(name: string, expected: number) {
  const configured = process.env[name]?.trim() || String(expected);
  if (configured !== String(expected)) throw new Error(`${name} must remain fixed at ${expected}`);
  return configured;
}

export function applyMarketClawPrismaConnectionPolicy(rawDatabaseUrl: string) {
  const url = new URL(rawDatabaseUrl);
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") throw new Error("DATABASE_URL must use PostgreSQL");
  url.searchParams.set("connection_limit", requireFixedRuntimeValue("MARKETCLAW_PRISMA_CONNECTION_LIMIT", MARKETCLAW_PRISMA_CONNECTION_LIMIT));
  url.searchParams.set("pool_timeout", requireFixedRuntimeValue("MARKETCLAW_PRISMA_POOL_TIMEOUT_SECONDS", MARKETCLAW_PRISMA_POOL_TIMEOUT_SECONDS));
  return url.toString();
}
