#!/usr/bin/env node
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const { promisify } = require("node:util");
const { PrismaClient } = require("@prisma/client");

const pbkdf2 = promisify(crypto.pbkdf2);
const rawDatabaseUrl = process.env.DATABASE_URL;
if (!rawDatabaseUrl) throw new Error("fixtureRunner=FAIL reason=missing-database-url");
const controlledDatabaseUrl = new URL(rawDatabaseUrl);
if (!['postgresql:', 'postgres:'].includes(controlledDatabaseUrl.protocol)) throw new Error("fixtureRunner=FAIL reason=database-protocol");
if ((process.env.MARKETCLAW_PRISMA_CONNECTION_LIMIT || "2") !== "2") throw new Error("fixtureRunner=FAIL reason=connection-limit-policy");
if ((process.env.MARKETCLAW_PRISMA_POOL_TIMEOUT_SECONDS || "10") !== "10") throw new Error("fixtureRunner=FAIL reason=pool-timeout-policy");
controlledDatabaseUrl.searchParams.set("connection_limit", "2");
controlledDatabaseUrl.searchParams.set("pool_timeout", "10");
const prisma = new PrismaClient({ datasourceUrl: controlledDatabaseUrl.toString() });

function fail(message) {
  throw new Error(`fixtureRunner=FAIL reason=${message}`);
}

function encode(value) {
  return Buffer.from(value).toString("base64url");
}

async function hashPassword(value) {
  if (typeof value !== "string" || value.length < 24 || value.length > 512) fail("invalid-password-contract");
  const salt = crypto.randomBytes(16);
  const derived = await pbkdf2(value, salt, 310000, 32, "sha256");
  return `pbkdf2-sha256$310000$${encode(salt)}$${encode(derived)}`;
}

function loadInstance(file) {
  const value = JSON.parse(fs.readFileSync(file, "utf8"));
  if (value?.schema_version !== 1 || value?.fixture_version !== "rc13-production-gate-v1") fail("instance-identity");
  if (value.synthetic !== true || value.external_send_enabled !== false) fail("instance-safety-boundary");
  if (!/^[A-Za-z0-9][A-Za-z0-9._+-]{7,80}$/.test(value.window_binding || "")) fail("instance-window-binding");
  if (!Array.isArray(value.tenants) || value.tenants.length !== 2) fail("instance-tenants");
  const text = JSON.stringify(value);
  if (/(?:authorization|cookie|token|password|secret|postgres(?:ql)?:\/\/)/i.test(text)) fail("instance-secret-class");
  for (const tenant of value.tenants) {
    for (const user of tenant.users) if (!/^[^@]+@example\.invalid$/.test(user.email)) fail("instance-email-domain");
  }
  return value;
}

function inventory(instance) {
  return {
    customerIds: instance.tenants.map(tenant => tenant.customer.id),
    emails: instance.tenants.flatMap(tenant => tenant.users.map(user => user.email)),
    enterpriseIds: instance.tenants.map(tenant => tenant.enterprise.id),
    packIds: instance.tenants.map(tenant => tenant.business_pack.id),
    userIds: instance.tenants.flatMap(tenant => tenant.users.map(user => user.id)),
  };
}

async function counts(instance) {
  const ids = inventory(instance);
  const [battleRecords, businessPacks, customers, enterprises, users] = await Promise.all([
    prisma.battleRecord.count({ where: { OR: [{ customerId: { in: ids.customerIds } }, { businessPackId: { in: ids.packIds } }] } }),
    prisma.businessPack.count({ where: { id: { in: ids.packIds } } }),
    prisma.customer.count({ where: { id: { in: ids.customerIds } } }),
    prisma.enterprise.count({ where: { id: { in: ids.enterpriseIds } } }),
    prisma.user.count({ where: { OR: [{ id: { in: ids.userIds } }, { email: { in: ids.emails } }] } }),
  ]);
  const tenantA = instance.tenants.find(tenant => tenant.key === "a");
  const foreignVisibleFromA = await prisma.customer.count({
    where: { enterpriseId: tenantA.enterprise.id, id: instance.tenants.find(tenant => tenant.key === "b").customer.id },
  });
  return {
    battleRecords,
    businessPacks,
    customers,
    enterprises,
    foreignVisibleFromA,
    recordsA: await prisma.battleRecord.count({ where: { customerId: tenantA.customer.id } }),
    syntheticRemaining: battleRecords + businessPacks + customers + enterprises + users,
    users,
  };
}

async function setup(instance) {
  const before = await counts(instance);
  if (before.syntheticRemaining !== 0) fail("preexisting-synthetic-identity");
  const passwords = {
    admin: process.env.RC13_ACCEPTANCE_ADMIN_PASSWORD,
    other: process.env.RC13_ACCEPTANCE_OTHER_PASSWORD,
    sales: process.env.RC13_ACCEPTANCE_SALES_PASSWORD,
  };
  const passwordHashes = Object.fromEntries(await Promise.all(Object.entries(passwords).map(async ([slot, value]) => [slot, await hashPassword(value)])));
  await prisma.$transaction(async tx => {
    for (const tenant of instance.tenants) {
      await tx.enterprise.create({ data: { id: tenant.enterprise.id, name: tenant.enterprise.name } });
      await tx.businessPack.create({ data: {
        enabled: true,
        enterpriseId: tenant.enterprise.id,
        id: tenant.business_pack.id,
        name: tenant.business_pack.name,
      } });
      await tx.customer.create({ data: {
        businessPackId: tenant.business_pack.id,
        contact: tenant.customer.contact,
        coreNeed: "Synthetic acceptance only",
        enterpriseId: tenant.enterprise.id,
        id: tenant.customer.id,
        lastCommunication: "Synthetic acceptance only; do not send externally.",
        name: tenant.customer.name,
        nextAction: "Synthetic acceptance cleanup",
        obstacle: "Synthetic acceptance obstacle",
        opportunity: "Synthetic acceptance opportunity",
        risk: "Synthetic acceptance risk",
        stage: "synthetic-acceptance",
        stakeholderRead: "Synthetic acceptance stakeholder",
        wecomExternalUserId: null,
      } });
      for (const user of tenant.users) {
        await tx.user.create({ data: {
          email: user.email,
          enabled: true,
          enterpriseId: tenant.enterprise.id,
          id: user.id,
          name: user.name,
          passwordHash: passwordHashes[user.credential_slot],
          role: user.role,
        } });
      }
    }
  });
  const after = await counts(instance);
  if (after.enterprises !== 2 || after.businessPacks !== 2 || after.customers !== 2 || after.users !== 3 || after.battleRecords !== 0 || after.foreignVisibleFromA !== 0) fail("post-setup-counts");
  return { fixture: "READY", secretValuesPrinted: false, syntheticRemaining: after.syntheticRemaining };
}

async function cleanup(instance) {
  const ids = inventory(instance);
  await prisma.$transaction(async tx => {
    await tx.battleRecord.deleteMany({ where: { OR: [{ customerId: { in: ids.customerIds } }, { businessPackId: { in: ids.packIds } }] } });
    await tx.user.deleteMany({ where: { OR: [{ id: { in: ids.userIds } }, { email: { in: ids.emails } }] } });
    await tx.customer.deleteMany({ where: { id: { in: ids.customerIds } } });
    await tx.businessPack.deleteMany({ where: { id: { in: ids.packIds } } });
    await tx.enterprise.deleteMany({ where: { id: { in: ids.enterpriseIds } } });
  });
  const after = await counts(instance);
  if (after.syntheticRemaining !== 0) fail("cleanup-residue");
  return { fixture: "CLEAN", secretValuesPrinted: false, syntheticRemaining: 0 };
}

async function main() {
  const [command, instanceFile] = process.argv.slice(2);
  if (!command || !instanceFile || !["setup", "counts", "cleanup"].includes(command)) fail("usage");
  const instance = loadInstance(instanceFile);
  const result = command === "setup" ? await setup(instance) : command === "cleanup" ? await cleanup(instance) : await counts(instance);
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "fixtureRunner=FAIL reason=unknown");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
