export const REPORT_PAGE_SIZE = 10;
export const EXPORT_LIMIT = 5000;
export const DAY_MS = 86_400_000;
export const METRICS = [
  ["due", "今日应跟进"], ["overdue", "已逾期"], ["completed", "今日已正式跟进"],
  ["never", "从未正式跟进"], ["stale", "超过7天未正式跟进"], ["unplanned", "未安排下次跟进"], ["unassigned", "未分配负责人"]
] as const;
export type Metric = typeof METRICS[number][0];
export function beijingTime(value: string | Date | null | undefined) {
  if (!value) return "";
  const parsed = new Date(value);
  return Number.isFinite(+parsed) ? new Date(+parsed + 8 * 3_600_000).toISOString().slice(0, 19).replace("T", " ") : "";
}
