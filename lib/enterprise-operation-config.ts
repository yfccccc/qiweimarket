import { prisma } from "@/lib/prisma";

export const CUSTOMER_CATEGORY_TEMPLATES = [
  { name: "企业客户", description: "以企业采购、生产或项目合作为主要需求的客户", focusPoints: "业务规模\n采购需求\n交付周期\n长期合作空间" },
  { name: "经销商", description: "承担区域分销、渠道覆盖和终端服务的合作客户", focusPoints: "区域能力\n渠道覆盖\n供货稳定性\n利润空间" },
  { name: "设计师", description: "影响材料、产品或方案选择的专业设计人员", focusPoints: "设计适配\n材质表现\n案例参考\n落地支持" },
  { name: "工程客户", description: "围绕具体工程项目进行采购和交付的客户", focusPoints: "项目类型\n技术标准\n交付节点\n验收要求" },
  { name: "终端客户", description: "最终使用产品或服务的个人及家庭客户", focusPoints: "使用需求\n预算范围\n体验偏好\n服务保障" }
] as const;

export const CUSTOMER_TAG_TEMPLATES = ["高价值客户", "急单客户", "展会客户", "老客户", "潜在大客户"] as const;

export const SALES_STAGE_TEMPLATES = [
  { value: "new_customer", label: "新客户", description: "建立初步联系并判断是否值得继续跟进", goal: "确认客户身份、基本场景和初步需求", recommendedActions: "完成首次沟通\n记录客户背景\n确认下一次联系时间", aiRules: "先建立信任，不急于介绍全部产品。" },
  { value: "needs_confirmation", label: "需求确认", description: "把模糊意向转化为可判断的具体需求", goal: "了解项目类型、采购需求、预算和时间计划", recommendedActions: "追问使用场景\n确认关键参数\n补充客户决策信息", aiRules: "不要直接报价，先确认客户规模、需求、预算和交付时间。" },
  { value: "solution_discussion", label: "方案沟通", description: "围绕已确认需求形成可讨论的产品或服务方案", goal: "让客户理解方案价值并确认关键取舍", recommendedActions: "发送匹配案例\n推荐产品组合\n预约方案沟通", aiRules: "先解释方案与需求的对应关系，避免堆砌参数。" },
  { value: "quotation", label: "报价阶段", description: "在需求和方案基本确认后进入价格沟通", goal: "明确报价范围、条件和客户反馈", recommendedActions: "核对报价前提\n说明价值构成\n确认异议点", aiRules: "不得脱离已确认范围随意报价或承诺优惠。" },
  { value: "negotiation", label: "商务谈判", description: "围绕价格、交付和合作条件推进决策", goal: "识别关键分歧并形成可执行的成交条件", recommendedActions: "梳理异议\n确认决策人\n明确下一次推进节点", aiRules: "不要贬低竞争对手，不替企业承诺未经确认的条件。" },
  { value: "won", label: "成交", description: "合作条件确认并进入交付准备", goal: "确认订单、交付和双方责任边界", recommendedActions: "复核成交条件\n同步交付信息\n确认服务联系人", aiRules: "以准确、清晰为主，避免新增未经确认的承诺。" },
  { value: "repurchase", label: "复购", description: "基于既有合作寻找持续服务与再次成交机会", goal: "了解使用反馈并识别新的真实需求", recommendedActions: "回访使用情况\n总结合作价值\n确认新需求", aiRules: "先关心使用结果，再提出相关的下一步建议。" }
] as const;

export const SALES_RULE_TYPES = [
  { value: "brand_expression", label: "品牌表达" },
  { value: "communication_style", label: "沟通风格" },
  { value: "prohibited", label: "禁止事项" }
] as const;

export const SALES_ASSET_CATEGORIES = [
  { value: "product_weapon", label: "产品武器" },
  { value: "case_weapon", label: "案例武器" },
  { value: "objection_handling", label: "异议处理" },
  { value: "progress_action", label: "推进动作" }
] as const;

export async function readEnterpriseOperationConfig(enterpriseId: string) {
  const [customerCategories, customerTags, salesStages, communicationRules, salesAssets] = await Promise.all([
    prisma.customerCategory.findMany({ where: { enterpriseId }, orderBy: [{ enabled: "desc" }, { name: "asc" }] }),
    prisma.customerTag.findMany({ where: { enterpriseId }, orderBy: [{ enabled: "desc" }, { name: "asc" }] }),
    prisma.stageOption.findMany({ where: { enterpriseId }, orderBy: [{ sortOrder: "asc" }, { label: "asc" }] }),
    prisma.salesRule.findMany({ where: { enterpriseId }, orderBy: [{ priority: "asc" }, { createdAt: "asc" }] }),
    prisma.arsenalItem.findMany({
      where: { enterpriseId },
      orderBy: { title: "asc" },
      select: {
        id: true, title: true, category: true, description: true, status: true,
        relatedStageId: true, sourceAssetId: true
      }
    })
  ]);
  return {
    customerCategories,
    customerTags,
    salesStages,
    communicationRules,
    salesAssets: salesAssets.map(({ sourceAssetId, ...item }) => ({ ...item, sourceLocked: Boolean(sourceAssetId) })),
    summary: {
      customerCategoryCount: customerCategories.length,
      customerTagCount: customerTags.length,
      salesStageCount: salesStages.length,
      communicationRuleCount: communicationRules.length,
      salesAssetCount: salesAssets.length
    }
  };
}

// Reserved server-only read surface for future AI context composition. This release
// deliberately does not call it from the existing AI chain.
export async function readEnterpriseOperationContext(enterpriseId: string) {
  const [customerCategories, customerTags, salesStages, communicationRules, salesAssets] = await Promise.all([
    prisma.customerCategory.findMany({ where: { enterpriseId, enabled: true }, select: { name: true, description: true, focusPoints: true } }),
    prisma.customerTag.findMany({ where: { enterpriseId, enabled: true }, select: { name: true, description: true } }),
    prisma.stageOption.findMany({ where: { enterpriseId, enabled: true }, orderBy: { sortOrder: "asc" }, select: { id: true, label: true, description: true, goal: true, recommendedActions: true, aiRules: true } }),
    prisma.salesRule.findMany({ where: { enterpriseId, enabled: true }, orderBy: { priority: "asc" }, select: { ruleType: true, content: true, priority: true } }),
    prisma.arsenalItem.findMany({ where: { enterpriseId, status: "published" }, select: { id: true, title: true, category: true, description: true, relatedStageId: true } })
  ]);
  return { customerCategories, customerTags, salesStages, communicationRules, salesAssets };
}
