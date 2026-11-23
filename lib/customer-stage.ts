import type { Prisma } from "@prisma/client";
import { WHOLE_WOOD_BUSINESS_PACK_V1 } from "@/lib/business-pack/whole-wood-v1";

export type CustomerStageOption = { id: string; value: string; label: string; enabled: boolean };
export const customerStageOrder = [{ sortOrder: "asc" }, { label: "asc" }, { id: "asc" }] satisfies Prisma.StageOptionOrderByWithRelationInput[];
export const customerStageSelect = { id: true, value: true, label: true, enabled: true } satisfies Prisma.StageOptionSelect;

const formerNames: Record<string, string[]> = {
  whole_wood_connect: ["建立连接"],
  whole_wood_discovery: ["需求洞察"],
  whole_wood_value: ["价值认同"],
  whole_wood_solution: ["方案交流"],
  whole_wood_trial: ["试单验证"],
  whole_wood_cooperation: ["深度合作"]
};

function aliases(stage: CustomerStageOption): string[] {
  const template = WHOLE_WOOD_BUSINESS_PACK_V1.stages.find(item => item.value === stage.value);
  return [stage.value, stage.label, ...(template ? [template.label] : []), ...(formerNames[stage.value] ?? [])];
}

function byValue(stages: CustomerStageOption[], value: string) {
  const byCode = stages.find(stage => stage.value === value);
  if (byCode) return byCode;
  const matches = stages.filter(stage => aliases(stage).includes(value));
  return matches.length === 1 ? matches[0] : null;
}

export function effectiveCustomerStage<T extends CustomerStageOption>(linked: T | null, legacy: string, stages: T[]): T | null {
  if (linked) return linked.enabled ? linked : null;
  const resolved = byValue(stages, legacy);
  return resolved?.enabled ? stages.find(stage => stage.id === resolved.id) ?? null : null;
}

export function customerStageLabel(stage: CustomerStageOption | null, legacy: string) {
  return stage?.enabled ? stage.label : legacy ? `阶段待核对（${legacy}）` : "阶段待核对";
}

export function customerStageFilter(filter: string, stages: CustomerStageOption[]): Prisma.CustomerWhereInput {
  const stage = stages.find(item => item.id === filter) ?? byValue(stages, filter);
  if (!stage?.enabled) return { currentStageId: null, stage: filter };
  const historicalValues = [...new Set(aliases(stage))].filter(value => byValue(stages, value)?.id === stage.id);
  return { OR: [
    { currentStageId: stage.id },
    { currentStageId: null, stage: { in: historicalValues } }
  ] };
}

// Superseded duplicate policy remains visible in knowledge management for review.
export function isLegacyStagePolicy(name: string) {
  const title = name.split(/[｜|]/).at(-1)?.replace(/\.(?:docx?|pdf|txt|md)$/i, "").replace(/[《》\s]/g, "");
  return title === "客户七阶段现行配置" || title === "客户七阶段现行配置与按阶段推进";
}
