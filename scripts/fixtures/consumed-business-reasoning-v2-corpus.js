const groups = [
  ["COMMITMENT_EXPOSURE", "HIGH", false, [
    "我刚才跟客户说这个要求我们百分之百保证，还拿个人信誉作了担保。",
    "后来客户问能不能保证，我说百分之百保证，还说愿意拿个人名誉担保。"
  ]],
  ["QUALITY_RECURRENCE", "HIGH", false, [
    "客户不再合作，一个原因是返工了几次，另一个是运输中磕碰划伤特别多。",
    "这批反复返磨，破损问题也连续发生，客户因此暂停合作。"
  ]],
  ["SERVICE_FRICTION", "HIGH", false, [
    "规格当时都说清楚了客户也认可，但他说后续下单给我们太不省心。",
    "客户接受这个标准，却表示以后再下单要看我们服务是不是还这么麻烦。"
  ]],
  ["PRICE_CONVERSION_GATE", "HIGH", false, [
    "客户确实有单子要报价，不成交就是嫌价格高；价格能接受的话成交概率很高。",
    "这是实单机会，目前唯一明确阻碍是报价接受不了，认可价格就会推进订单。"
  ]],
  ["MARGIN_VIABILITY", "HIGH", false, [
    "报价单还没定，关键是这个价格能不能给经销方留下需要的利润空间。",
    "合作方说报价必须覆盖他的毛利，不然价格表做出来也没法卖。"
  ]],
  ["DEADLINE_BUFFER", "HIGH", false, [
    "项目月底必须交付，客户很着急，但前置报价已经拖了两天。",
    "工期年底要交，规格确认延期三天，现在剩余时间很紧。"
  ]],
  ["PROCUREMENT_FIT", "HIGH", false, [
    "这类客户一直采购成品，我们现在不具备成品供给条件，而且价格也高。",
    "对方只接受成品采购，当前方案的供给形态不匹配，报价也超出范围。"
  ]],
  ["PROCESS_BOTTLENECK", "HIGH", false, [
    "我们报完价，代理再报给终端，然后等终端确认，整个流程更长而且成功率降低。",
    "现在报价后还要转给客户再等回复，中间环节增加，成交效率明显下降。"
  ]],
  ["SEGMENT_ECONOMICS", "HIGH", false, [
    "小工厂的终端售价几乎等于我们的出厂价，这类客户没有空间合作。",
    "客户群体要达到一定规模；小的工厂拿到这个价格根本没法再销售。"
  ]],
  ["SERVICE_ECONOMICS", "HIGH", false, [
    "零售小单虽然只有几万元，后续几个月都很麻烦，服务时间跟大单差不多。",
    "一次性小单金额不高，但持续占用服务精力，和更大订单的投入没有区别。"
  ]],
  ["PROOF_CHAIN", "HIGH", false, [
    "对方想要完整生产过程的照片，每天记录，最后整理成一套PPT。",
    "客户不是要一张产品图，而是要连续过程记录和完整证据链。"
  ]],
  ["REFERRAL_ECONOMICS", "MEDIUM", false, [
    "客户有需求我原来就推荐过去，后来发现终端价格承受不了，推了也没用。",
    "转介绍前得看他能卖多高，承受不了这个价格就不再往供应方推荐。"
  ]],
  ["DECISION_AUTHORITY", "HIGH", false, [
    "这种采购最终都是老板拍板，普通联系人只能先了解。",
    "这个品类由负责人做主，方案最后要他决定。"
  ]],
  ["CHANNEL_MIX", "MEDIUM", false, [
    "现在线索有展会来的，也有客户推荐的，还有销售自己跑的。",
    "获客来源包括线上、转介绍和主动开发，但还没比较各自效果。"
  ]],
  ["ATTENDANCE_FORECAST", "HIGH", false, [
    "每场活动能邀请来的客户，到场把握都不是很大。",
    "名单虽然不少，但这些邀请来的人到场把握都不是很大。"
  ]],
  ["CONVERSION_FUNNEL", "HIGH", false, [
    "累计接触了不少客户，大都了解产品，但不下单的人仍然占多数。",
    "有人聊完说有单再找，也有人索取报价表，最终成交占比仍然很小。"
  ]],
  ["PRICE_GAP", "HIGH", false, [
    "我们的报价比别人家高很多，客户说正常讲价也讲不到这个差距。",
    "客户拿了别家的参照价格过来，我方价格偏高，已经超出一般议价空间。"
  ]],
  ["DELIVERY_COMMITMENT", "HIGH", false, [
    "客户要求我们保证交期，但材料还没确认，产能也没确认。",
    "销售准备承诺交付日期，可是订单还没排产，供应仍不确定。"
  ]],
  ["PRODUCTION_LOSS", "HIGH", false, [
    "最近几个生产批次反工和报废增加，关键工序的良率下降。",
    "这条产线反复停机，返工损失已经明显影响生产成本。"
  ]],
  ["CUSTOMER_VALUE", "HIGH", false, [
    "这个重要老客户合作多年、订单稳定，但这次认为报价高并要求降价。",
    "核心客户有持续订单和复购，现在价格高的问题需要兼顾长期利润。"
  ]],
  ["MATERIAL_UTILIZATION", "HIGH", false, [
    "特殊板材规格导致裁切浪费，边角料很多，材料利用率明显降低。",
    "这一批排版不合理，出材率下降，材料浪费正在增加。"
  ]],
  ["STANDARDIZATION_CUSTOMIZATION", "HIGH", false, [
    "非标定制都是小批量，频繁切换规格让生产效率很低。",
    "特殊规格越来越零散，应该判断哪些标准化，定制成本已经很高。"
  ]],
  ["FOLLOWUP_OPPORTUNITY_COST", "MEDIUM", false, [
    "销售已经跟进很多次，对方一直没回复，也没有明确需求。",
    "这个线索反复跟进仍没有时间点，客户只说再考虑。"
  ]],
  ["ORG_CHANGE", "NONE", true, [
    "我暂时没有继续争取，因为对方公司正在重组。",
    "客户在组织调整，负责人还没定，所以我们先没有主动推进。",
    "对方正改组采购部门，目前找不到稳定的承接人。",
    "这家客户最近换负责人，权责关系还在调整。",
    "需求没有被否定，只是组织重组期间没人能做决定。",
    "他们正在改组，原来的决策链暂时失效。",
    "客户内部组织调整尚未结束，现在强推也找不准对象。"
  ]],
  ["CONDITIONAL_RETENTION", "NONE", true, [
    "他不下单的话也没说明原因，只说正常给他用，他觉得挺好用。",
    "客户觉得产品好用，但是否继续下单、什么时候下都没有说。",
    "对方说用着不错，不过不下给我们的具体条件并不清楚。",
    "他不下单，也没说原因，只说正常给他用，他觉得好用。",
    "他说正常使用没问题，却没有给出下一单的需求或时间。",
    "目前只知道他觉得好用，不能确定这是否意味着会下单。",
    "客户没有下单，但保留了正向评价，后续条件完全未知。"
  ]]
];

let sequence = 0;
module.exports = groups.flatMap(([expectedMechanism, expectedPriority, expectNoAction, inputs]) =>
  inputs.map(input => ({
    id: `BRV2-${String(++sequence).padStart(2, "0")}`,
    classification: "CONSUMED_BUSINESS_REASONING_STRUCTURAL",
    zeroShotEligible: false,
    fresh: false,
    input,
    expectedMechanism,
    expectedPriority,
    expectNoAction,
    conditional: expectedMechanism === "ORG_CHANGE" || expectedMechanism === "CONDITIONAL_RETENTION"
  }))
);
