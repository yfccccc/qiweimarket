import { OfficeParser, type OfficeContentNode } from "officeparser";
import * as XLSX from "xlsx";
import { unzipSync } from "fflate";
import { readPdfText } from "@/lib/knowledge/pdf-text";
import { KnowledgeInputError, prepareKnowledgeSource, type PreparedKnowledgeSource } from "@/lib/knowledge/knowledge-mvp";

export const KNOWLEDGE_UPLOAD_MAXIMUM_BYTES = 10 * 1024 * 1024;
const MAX_EXPANDED_BYTES = 40 * 1024 * 1024;
const MAX_CELLS = 50000;
const formats = new Set(["txt", "md", "doc", "docx", "xls", "xlsx", "csv", "pdf", "ppt", "pptx"]);

function checkArchive(bytes: Uint8Array, required: string) {
  let size = 0, count = 0, found = false;
  unzipSync(bytes, { filter(entry) {
    size += entry.originalSize; count++;
    if (size > MAX_EXPANDED_BYTES || count > 2000) throw new KnowledgeInputError("文件解压后过大，请拆分后上传");
    if (entry.name === required) found = true;
    return false; // Inspect declared sizes only; do not expand unneeded assets.
  } });
  if (!found) throw new KnowledgeInputError("文件内容与扩展名不符或文件损坏，请重新另存后上传");
}

function spreadsheet(bytes: Uint8Array, extension: string) {
  if (extension === "xlsx") checkArchive(bytes, "xl/workbook.xml");
  const input = extension === "csv" ? new TextDecoder("utf-8", { fatal: true }).decode(bytes) : bytes;
  const book = XLSX.read(input, { type: extension === "csv" ? "string" : "array", raw: true, cellDates: false, cellFormula: true });
  if (!book.SheetNames.length || book.SheetNames.length > 50) throw new KnowledgeInputError("工作簿为空或超过50个工作表，请拆分后上传");
  let cells = 0;
  const lines: string[] = [];
  let outputBytes = 0;
  const append = (line: string) => {
    outputBytes += Buffer.byteLength(line) + 2;
    if (outputBytes > 256 * 1024) throw new KnowledgeInputError("提取后的文字超过256KB，请拆分文档后上传");
    lines.push(line);
  };
  for (const name of book.SheetNames) {
    const sheet = book.Sheets[name];
    append(`## 工作表：${name}`);
    if (!sheet["!ref"]) { append("（空工作表）"); continue; }
    const range = XLSX.utils.decode_range(sheet["!ref"]);
    cells += (range.e.r - range.s.r + 1) * (range.e.c - range.s.c + 1);
    if (cells > MAX_CELLS) throw new KnowledgeInputError("表格区域超过50000个单元格，请删除多余格式或拆分后上传");
    const value = (r: number, c: number) => {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })];
      if (cell?.f && cell.v === undefined) throw new KnowledgeInputError("表格存在没有计算结果的公式，请在Excel中重新计算并保存后上传");
      return cell ? XLSX.utils.format_cell(cell).replace(/\r?\n/g, " / ").trim() : "";
    };
    for (let r = range.s.r; r <= range.e.r; r++) {
      const row: string[] = [];
      for (let c = range.s.c; c <= range.e.c; c++) {
        const letter = XLSX.utils.encode_col(c);
        const heading = value(range.s.r, c);
        const raw = value(r, c);
        // Carry an explicitly named header unit into the row, keeping the original value.
        // This prevents a value like "4" under "运输天数" losing its unit in AI evidence.
        const unit = heading.match(/[（(](天|小时|个月|月|年|元|千克|kg|mm|cm|米|%)[）)]$/)?.[1]
          || (/天数$/.test(heading) ? "天" : /月数$/.test(heading) ? "个月" : "");
        const unitValue = r !== range.s.r && unit && /^-?\d+(?:\.\d+)?$/.test(raw) ? `（${raw}${unit}）` : "";
        row.push(`${letter}${r === range.s.r ? "" : `（首行：${heading || "空"}）`}：${raw || "[空]"}${unitValue}`);
      }
      append(`工作表「${name}」第${r + 1}行 | ${row.join(" | ")}`);
    }
    for (const merge of sheet["!merges"] || []) append(`工作表「${name}」合并区域：${XLSX.utils.encode_range(merge)}，值在左上角单元格。`);
  }
  if (!book.SheetNames.some(name => Object.keys(book.Sheets[name]).some(key => !key.startsWith("!") && book.Sheets[name][key]?.v !== undefined))) {
    throw new KnowledgeInputError("工作簿没有可提取的单元格内容");
  }
  return lines.join("\n\n");
}

function textOf(node: OfficeContentNode): string {
  if (node.type === "image") return "";
  return node.children?.length ? node.children.map(textOf).join(" ") : node.text || "";
}

function pdfLayout(text: string) {
  return text.split("\f").map((page, pageIndex) => {
    const lines = page.split("\n");
    const output = [`## PDF第${pageIndex + 1}页`];
    for (let i = 0; i < lines.length; i++) {
      const fields = lines[i].trim().split(/\s{2,}/);
      const positions = (line: string) => [...line.matchAll(/\S(?:.*?\S)?(?=\s{2,}|$)/g)].map(m => m.index);
      const anchors = positions(lines[i]);
      const rows = [fields];
      let next = i + 1;
      while (fields.length > 1 && next < lines.length) {
        const row = lines[next].trim().split(/\s{2,}/);
        const xs = positions(lines[next]);
        if (row.length !== fields.length || xs.some((x, c) => Math.abs(x - anchors[c]) > 2)) break;
        rows.push(row); next++;
      }
      if (rows.length >= 3) {
        const markdownRow = (row: string[]) => `| ${row.map(c => c.replace(/\|/g, "\\|")).join(" | ")} |`;
        output.push(markdownRow(rows[0]), `| ${fields.map(() => "---").join(" | ")} |`, ...rows.slice(1).map(markdownRow));
        i = next - 1;
      } else output.push(lines[i].trimEnd());
    }
    return output.join("\n");
  }).join("\n\n");
}

export async function prepareKnowledgeDocument(input: { name?: string; text?: string; bytes?: Uint8Array; fileName?: string }): Promise<{ source: PreparedKnowledgeSource; warnings: string[] }> {
  if (!input.bytes) return { source: prepareKnowledgeSource(input), warnings: [] };
  if (input.text !== undefined) throw new KnowledgeInputError("请使用粘贴文字或上传文件其中一种方式");
  const extension = input.fileName?.split(".").pop()?.toLowerCase() || "";
  if (!formats.has(extension)) throw new KnowledgeInputError("支持 Word、Excel、PDF、PPT、TXT、Markdown 文件");
  if (input.bytes.length > KNOWLEDGE_UPLOAD_MAXIMUM_BYTES) throw new KnowledgeInputError("单个上传文件不能超过10MB");
  if (!input.bytes.length) throw new KnowledgeInputError("文件内容不能为空");
  if (extension === "doc" || extension === "ppt") throw new KnowledgeInputError(`旧版 .${extension} 无法可靠保留内容结构，请用Office或WPS另存为 .${extension}x 后上传；尚未导入任何知识`);
  if (extension === "txt" || extension === "md") return { source: prepareKnowledgeSource(input), warnings: [] };
  const warnings: string[] = [];
  let text: string;
  try {
    if (["xlsx", "xls", "csv"].includes(extension)) {
      const isOle = Buffer.from(input.bytes.subarray(0, 8)).equals(Buffer.from("d0cf11e0a1b11ae1", "hex"));
      if (extension === "xls" && !isOle) throw new KnowledgeInputError("不是可可靠解析的Excel二进制工作簿，请另存为XLSX后上传");
      if (extension === "xlsx" && isOle) throw new KnowledgeInputError("文件已加密，请解除密码保护并另存后上传");
      text = spreadsheet(input.bytes, extension);
      warnings.push("已保留工作表、单元格位置和首行内容；公式使用文件中已保存的计算结果，请核对表头及合并单元格。");
    } else if (extension === "pdf") {
      if (Buffer.from(input.bytes.subarray(0, 5)).toString() !== "%PDF-") throw new KnowledgeInputError("文件内容不是有效PDF");
      text = pdfLayout(await readPdfText(input.bytes));
      warnings.push("已提取PDF文字及连续对齐的表格；复杂多栏排版需人工核对，不提取图片中的文字。");
    } else {
      if (extension === "docx" || extension === "pptx") {
        if (Buffer.from(input.bytes.subarray(0, 8)).equals(Buffer.from("d0cf11e0a1b11ae1", "hex"))) throw new KnowledgeInputError("文件已加密，请解除密码保护并另存后上传");
        checkArchive(input.bytes, extension === "docx" ? "word/document.xml" : "ppt/presentation.xml");
      }
      const ast = await OfficeParser.parseOffice(Buffer.from(input.bytes), {
        fileType: extension as "docx" | "pptx", ocr: false, extractAttachments: false,
        includeRawContent: false, onWarning: () => {},
        decompressionLimits: { maxUncompressedBytes: MAX_EXPANDED_BYTES, maxZipEntries: 2000, maxTableCells: MAX_CELLS, maxXmlElements: 200000 },
        pdfParserConfig: { maxTimeMs: 15000, maxTextItems: 100000, separateProcess: true, processMemoryMb: 256 }
      });
      const fatal = ast.warnings.find(w => /FAILED|LIMIT_EXCEEDED|NOT_READ|TYPE_MISMATCH|ENCODING_SUSPECT|NO_TEXT|NOT_FOUND|DETECTION_FAILED/.test(w.code));
      if (fatal) throw new KnowledgeInputError(fatal.code === "PDF_NO_TEXT_EXTRACTED" ? "PDF没有可提取的文字，可能是扫描件；本入口不提供OCR，请上传文字版PDF或原文档" : "文件部分内容无法可靠解析，请转换格式后重试，尚未导入任何知识");
      if (!ast.content.some(n => /[\p{L}\p{N}]/u.test(textOf(n)))) throw new KnowledgeInputError("文件没有可提取的文字，可能是扫描件或纯图片；请上传文字版文档");
      const converted = await ast.to("md");
      if (converted.messages.some(m => m.type === "error" || /LIMIT_EXCEEDED|NOT_REPRESENTABLE/.test(m.code))) throw new KnowledgeInputError("文件结构无法完整转换，请另存为较简单的文档后上传");
      text = String(converted.value).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
      warnings.push("已提取文档文字及可识别表格；图片、图表和嵌入对象中的信息不作为知识，请核对预览。");
    }
  } catch (error) {
    if (error instanceof KnowledgeInputError) throw error;
    const message = error instanceof Error ? error.message : "";
    if (/password|encrypt|decrypt/i.test(message)) throw new KnowledgeInputError("文件已加密或受密码保护，请解除保护后上传");
    if (extension === "csv" && error instanceof TypeError) throw new KnowledgeInputError("CSV必须使用UTF-8编码，请另存为CSV UTF-8后上传");
    throw new KnowledgeInputError("文件损坏、格式不匹配或无法可靠解析，请重新另存后上传；尚未导入任何知识");
  }
  const source = prepareKnowledgeSource({ name: input.name || input.fileName?.replace(/\.[^.]+$/, ""), text });
  return { source: { ...source, type: extension as PreparedKnowledgeSource["type"], fileSizeBytes: input.bytes.length }, warnings };
}
