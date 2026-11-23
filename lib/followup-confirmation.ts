import { createHash } from "node:crypto";
import { SalesFlowError } from "@/lib/sales/api-error";

export type FollowupPlanMode = "keep" | "update" | "cancel";

export function parseFollowupPlanMode(value: unknown): FollowupPlanMode | undefined {
  if (value === undefined || value === "keep" || value === "update" || value === "cancel") return value;
  throw new SalesFlowError("INVALID_INPUT", 400, "请选择如何处理下次跟进计划");
}

export function followupPlanChange(mode: FollowupPlanMode | undefined, nextAction: string, time: string) {
  if (!mode || mode === "keep") return {};
  if (mode === "cancel") return { nextAction: "", nextFollowUpAt: null };
  const nextFollowUpAt = time ? new Date(time) : null;
  if (!nextAction || (nextFollowUpAt && !Number.isFinite(+nextFollowUpAt))) {
    throw new SalesFlowError("INVALID_INPUT", 400, "更新计划时，请填写下一步动作，并核对跟进时间");
  }
  return { nextAction, nextFollowUpAt };
}

export function followupRequestDigest(input: object) {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

export function requireMatchingFollowupRetry(matches: boolean) {
  if (!matches) throw new SalesFlowError("FOLLOWUP_REQUEST_CONFLICT", 409, "原跟进记录已保存，本次修改未保存。请查看原记录。");
}
