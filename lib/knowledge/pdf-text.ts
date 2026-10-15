import { Worker } from "node:worker_threads";
import path from "node:path";
import { KnowledgeInputError } from "@/lib/knowledge/knowledge-mvp";

// Keep PDF.js outside the web request heap and supply its local CMaps explicitly.
// No network, rendering, OCR or document JavaScript is used.
const reader = String.raw`
const { parentPort, workerData } = require('node:worker_threads');
const { pathToFileURL } = require('node:url');
console.log = console.warn = console.error = () => {};
(async () => {
  const pdfjs = await import(pathToFileURL(workerData.module).href);
  const task = pdfjs.getDocument({data:new Uint8Array(workerData.bytes),verbosity:0,isEvalSupported:false,
    cMapUrl:workerData.assets+'/cmaps/',cMapPacked:true,standardFontDataUrl:workerData.assets+'/standard_fonts/',
    useWorkerFetch:false,disableFontFace:true,maxImageSize:1,stopAtErrors:true});
  try {
    const doc = await task.promise;
    if(doc.numPages>200) throw new Error('PAGE_LIMIT');
    const pages=[]; let count=0, size=0;
    for(let p=1;p<=doc.numPages;p++) {
      const page=await doc.getPage(p);
      const content=await page.getTextContent();
      const items=content.items.filter(i=>typeof i.str==='string' && i.str.trim());
      count+=items.length;
      if(count>100000) throw new Error('TEXT_LIMIT');
      if(!items.length) throw new Error('NO_TEXT_PAGE');
      const rows=[];
      for(const item of items.sort((a,b)=>b.transform[5]-a.transform[5] || a.transform[4]-b.transform[4])) {
        if(Math.abs(item.transform[1])>0.01 || Math.abs(item.transform[2])>0.01) throw new Error('ROTATED_TEXT');
        let row=rows.find(r=>Math.abs(r.y-item.transform[5])<2);
        if(!row) { row={y:item.transform[5],items:[]}; rows.push(row); }
        row.items.push(item);
      }
      const text=rows.map(row=>{
        let line='',right=0;
        for(const item of row.items.sort((a,b)=>a.transform[4]-b.transform[4])) {
          const gap=item.transform[4]-right;
          if(line && gap>3) line+=' '.repeat(Math.min(120,Math.max(gap>12?2:1,Math.round(gap/6))));
          line+=item.str;right=item.transform[4]+item.width;
        }
        return line;
      }).join('\n');
      if((text.match(/\uFFFD/g)||[]).length>Math.max(1,text.length*0.02)) throw new Error('FONT_ENCODING');
      size+=Buffer.byteLength(text);if(size>256*1024)throw new Error('TEXT_LIMIT');
      pages.push(text);page.cleanup();
    }
    parentPort.postMessage({text:pages.join('\f')});
  } finally { await task.destroy(); }
})().catch(e=>parentPort.postMessage({error:e.name==='PasswordException'?'ENCRYPTED':e.message}));
`;

export function readPdfText(bytes: Uint8Array): Promise<string> {
  // npm installs this direct dependency here; the existing image retains node_modules.
  const assets = path.join(process.cwd(), "node_modules", "pdfjs-dist");
  return new Promise((accept, reject) => {
    const worker = new Worker(reader, { eval: true, workerData: { bytes, module: path.join(assets, "legacy/build/pdf.mjs"), assets }, resourceLimits: { maxOldGenerationSizeMb: 256 } });
    let settled = false;
    const finish = (error?: string, text?: string) => {
      if (settled) return;
      settled = true; clearTimeout(timer); void worker.terminate();
      if (error) reject(new KnowledgeInputError(error)); else accept(text!);
    };
    const timer = setTimeout(() => finish("PDF解析超时，请拆分文件后上传"), 20000);
    worker.on("message", result => {
      if (typeof result.text === "string") return finish(undefined, result.text);
      const messages: Record<string, string> = {
        ENCRYPTED: "PDF已加密，请解除密码保护后上传",
        NO_TEXT_PAGE: "PDF含有无可提取文字的页面，可能是扫描件或空白页；请提供完整文字版，本入口不提供OCR",
        PAGE_LIMIT: "PDF超过200页，请拆分后上传",
        TEXT_LIMIT: "PDF提取内容超过256KB或内容过多，请拆分后上传",
        FONT_ENCODING: "PDF字体编码无法可靠识别，请重新导出文字版PDF",
        ROTATED_TEXT: "PDF含有无法可靠排序的旋转文字，请重新导出正常阅读方向的PDF"
      };
      finish(messages[result.error] || "PDF损坏或无法可靠解析，请重新导出文字版PDF");
    });
    worker.on("error", () => finish("PDF解析失败或超出内存限制，请拆分后上传"));
    worker.on("exit", () => { if (!settled) finish("PDF解析未完成，请重新导出后上传"); });
  });
}
