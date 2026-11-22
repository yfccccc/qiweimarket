import { createHash } from "node:crypto";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { beijingTime, EXPORT_LIMIT, type ReportActor, type ReportFilters } from "@/lib/customer-report-contract";
import { readFollowupReport, type FollowupReportData } from "@/lib/followup-report";
import { SalesFlowError } from "@/lib/sales/api-error";

export const EXPORT_HEADERS = ["客户名称", "当前负责人", "当前客户阶段", "跟进时间（北京时间）", "跟进人员", "沟通原文", "沟通摘要", "实际结果", "实际动作", "下一步动作", "计划跟进时间（北京时间）", "待确认事项", "使用资料", "记录编号", "保存的回复（未证实已发送）"];
export function safeExcelText(value: unknown): string {
  const text = typeof value === "string" ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "") : "";
  if (text.length > 32766) throw new SalesFlowError("EXPORT_CELL_LIMIT", 422, "记录内容超过 Excel 单元格上限，无法完整导出；请缩小范围并单独查看该原始记录。");
  return /^[\s\uFEFF]*[=+@-]/.test(text) ? "'" + text : text;
}
export function buildFollowupWorkbook(records: FollowupReportData["records"]) {
  if (records.length > EXPORT_LIMIT) throw new SalesFlowError("EXPORT_LIMIT", 422, "导出数量超过上限，请缩小筛选范围");
  let bytes = 0;
  const rows = records.map(record => {
    const row = [record.customer.name, record.customer.owner?.name || "", record.customer.stageLabel ?? record.customer.currentStage?.label ?? record.customer.stage,
      beijingTime(record.createdAt), record.operator, record.originalCommunication, record.summary, record.result, record.actionTaken,
      record.nextAction, beijingTime(record.followUpAt), record.pendingFacts, record.usedWeapons.map(item => item.title).join("；"), record.id, record.finalReply].map(safeExcelText);
    bytes += Buffer.byteLength(row.join(""), "utf8");
    if (bytes > 16 * 1024 * 1024) throw new SalesFlowError("EXPORT_SIZE_LIMIT", 422, "导出正文超过 16MB，请缩小筛选范围或分批导出。");
    return row;
  });
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([EXPORT_HEADERS, ...rows]);
  sheet["!cols"] = EXPORT_HEADERS.map((_, index) => ({ wch: [5, 6, 7, 8, 9, 11, 14].includes(index) ? 40 : 24 }));
  sheet["!autofilter"] = { ref: `A1:O${rows.length + 1}` };
  XLSX.utils.book_append_sheet(workbook, sheet, "正式跟进记录");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ["导出说明"], ["所有时间为北京时间 UTC+8；负责人及阶段为导出时客户档案值，跟进人保留记录当时名称。"],
    ["仅包含正式记录；缺失历史字段留空。保存的回复不证明已经发送。"],
    ["为防止公式执行，公式样式文本前加单引号，所有内容以文本写入。"], ["记录数量", records.length]
  ]), "说明");
  return Buffer.from(XLSX.write(workbook, { type: "buffer", bookType: "xlsx", compression: true }));
}
export async function exportFollowupResponse(actor: ReportActor, filters: ReportFilters, customerId?: string) {
  const data = await readFollowupReport(actor, filters, customerId, true);
  const buffer = buildFollowupWorkbook(data.records);
  // Reuse existing durable audit storage; no customer text, query text or credentials.
  await prisma.accountAuditEvent.create({ data: { actorIdentityId: actor.identityId || null, enterpriseId: actor.enterpriseId,
    action: "FOLLOWUP_RECORDS_EXPORTED", outcome: "SUCCESS", metadata: { actorUserId: actor.userId, identitySource: actor.identitySource || "enterprise", impersonationId: actor.impersonationId || null,
      customerId: customerId || null, count: data.total, bytes: buffer.length, sha256: createHash("sha256").update(buffer).digest("hex"), from: filters.from, to: filters.to,
      filtersApplied: { customerName: Boolean(filters.q), owner: Boolean(filters.owner), operator: Boolean(filters.operator), stage: Boolean(filters.stage) } } } });
  // Fixed ASCII fallback and fixed encoded name; no user-controlled filename/path.
  const stamp = beijingTime(new Date()).slice(0, 10);
  return new Response(new Uint8Array(buffer), { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="followups-${stamp}.xlsx"; filename*=UTF-8''${encodeURIComponent(`正式跟进记录-${stamp}.xlsx`)}`,
    "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff"
  } });
}
