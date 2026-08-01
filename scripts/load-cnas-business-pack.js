const { PrismaClient } = require("@prisma/client");
const cnasPayload = require("../lib/cnas/cnas-business-assets");
const { loadBusinessPack } = require("../lib/business-pack-loader");

const prisma = new PrismaClient();

async function main() {
  const result = await loadBusinessPack(prisma, cnasPayload);
  console.log(JSON.stringify(result));
}

main().finally(() => prisma.$disconnect());
