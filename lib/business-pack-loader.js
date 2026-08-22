async function loadBusinessPack(prisma, payload) {
  return prisma.$transaction(async tx => {
    const enterprise = await tx.enterprise.findUniqueOrThrow({ where: { id: payload.enterpriseId } });
    const existingPack = await tx.businessPack.findUnique({
      where: { id: payload.businessPackId },
      select: { id: true, enterpriseId: true }
    });
    if (existingPack && existingPack.enterpriseId !== enterprise.id) {
      throw new Error(`BusinessPack ${payload.businessPackId} belongs to another enterprise`);
    }
    const pack = await tx.businessPack.upsert({
      where: { id: payload.businessPackId },
      update: { name: payload.name, enabled: true },
      create: { id: payload.businessPackId, enterpriseId: enterprise.id, name: payload.name }
    });
    if (pack.enterpriseId !== enterprise.id) throw new Error("BusinessPack enterprise boundary mismatch");

    for (const customer of payload.customers) {
      const existing = await tx.customer.findUnique({
        where: { id: customer.id },
        select: { enterpriseId: true, businessPackId: true }
      });
      if (existing && (existing.enterpriseId !== enterprise.id || existing.businessPackId !== pack.id)) {
        throw new Error(`Customer ${customer.id} belongs to another enterprise or BusinessPack`);
      }
      await tx.customer.upsert({
        where: { id: customer.id },
        update: { ...customer, enterpriseId: enterprise.id, businessPackId: pack.id },
        create: { ...customer, enterpriseId: enterprise.id, businessPackId: pack.id }
      });
    }

    for (const item of payload.documents) {
      const existing = await tx.arsenalItem.findUnique({
        where: { id: item.id },
        select: { enterpriseId: true, businessPackId: true }
      });
      if (existing && (existing.enterpriseId !== enterprise.id || existing.businessPackId !== pack.id)) {
        throw new Error(`ArsenalItem ${item.id} belongs to another enterprise or BusinessPack`);
      }
      await tx.arsenalItem.upsert({
        where: { id: item.id },
        update: { ...item, enterpriseId: enterprise.id, businessPackId: pack.id, status: "published" },
        create: { ...item, enterpriseId: enterprise.id, businessPackId: pack.id, status: "published" }
      });
    }

    for (const phrase of payload.replies) {
      const existing = await tx.replyPhrase.findUnique({
        where: { id: phrase.id },
        select: { enterpriseId: true, businessPackId: true }
      });
      if (existing && (existing.enterpriseId !== enterprise.id || existing.businessPackId !== pack.id)) {
        throw new Error(`ReplyPhrase ${phrase.id} belongs to another enterprise or BusinessPack`);
      }
      await tx.replyPhrase.upsert({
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
  });
}

module.exports = { loadBusinessPack };
