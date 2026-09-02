import { PrismaClient } from "@prisma/client";
import { applyMarketClawPrismaConnectionPolicy } from "@/lib/prisma-connection-policy";

const globalForPrisma = globalThis as unknown as { __marketclawPrismaClient?: PrismaClient };
const configuredDatabaseUrl = process.env.DATABASE_URL
  ? applyMarketClawPrismaConnectionPolicy(process.env.DATABASE_URL)
  : undefined;

export const prisma = globalForPrisma.__marketclawPrismaClient ?? new PrismaClient(
  configuredDatabaseUrl ? { datasourceUrl: configuredDatabaseUrl } : undefined
);

globalForPrisma.__marketclawPrismaClient = prisma;
