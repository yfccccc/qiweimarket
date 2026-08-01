async function loadBusinessPack(prisma, payload) {
  const enterprise = await prisma.enterprise.findUniqueOrThrow({ where: { id: payload.enterpriseId } });
  const pack = await prisma.businessPack.upsert({
    where: { id: payload.businessPackId },
    update: { name: payload.name, enabled: true },
    create: { id: payload.businessPackId, enterpriseId: enterprise.id, name: payload.name }
  });

  for (const customer of payload.customers) {
    await prisma.customer.upsert({
      where: { id: customer.id },
      update: { ...customer, enterpriseId: enterprise.id, businessPackId: pack.id },
      create: { ...customer, enterpriseId: enterprise.id, businessPackId: pack.id }
    });
  }

  for (const item of payload.documents) {
    await prisma.arsenalItem.upsert({
      where: { id: item.id },
      update: { ...item, enterpriseId: enterprise.id, businessPackId: pack.id, status: "published" },
      create: { ...item, enterpriseId: enterprise.id, businessPackId: pack.id, status: "published" }
    });
  }

  for (const phrase of payload.replies) {
    await prisma.replyPhrase.upsert({
      where: { id: phrase.id },
      update: { ...phrase, enterpriseId: enterprise.id, businessPackId: pack.id, enabled: true },
      create: { ...phrase, enterpriseId: enterprise.id, businessPackId: pack.id, enabled: true }
    });
  }

  return {
    businessPackId: pack.id,
    customers: payload.customers.length,
    documents: payload.documents.length,
    replies: payload.replies.length
  };
}

module.exports = { loadBusinessPack };
