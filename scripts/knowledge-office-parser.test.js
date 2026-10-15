const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const XLSX = require('xlsx');
const { zipSync, strToU8 } = require('fflate');
const {loadTypescriptModule} = require('./typescript-module-loader');
const {prepareKnowledgeDocument:parse} = loadTypescriptModule(path.resolve('lib/knowledge/document-import.ts'));
const fixture = name => fs.readFileSync(path.resolve('docs/acceptance/office-import-fixtures',name));
test('Chinese PDF CMap, text and no metadata as knowledge',async()=>{
 const r=await parse({fileName:'chinese.pdf',bytes:fixture('chinese.pdf')});assert.match(r.source.normalizedText,/质保期为24个月/);
 const d=await parse({fileName:'sample.docx',bytes:fixture('sample.docx')});assert.doesNotMatch(d.source.normalizedText,/python-docx|2013-12/);
});
test('scanned and encrypted PDFs fail, never return a prepared source',async()=>{
 for(const name of ['image-only.pdf','encrypted.pdf']) await assert.rejects(parse({fileName:name,bytes:fixture(name)}),/文字|扫描|加密/);
});
test('legacy DOC/PPT explicitly require conversion, not fake text extraction',async()=>{
 for(const ext of ['doc','ppt']) await assert.rejects(parse({fileName:`old.${ext}`,bytes:Buffer.from('d0cf11e0a1b11ae1','hex')}),new RegExp(`另存为 .${ext}x`));
});
test('empty, corrupt, renamed and password-protected OOXML reject',async()=>{
 for(const fileName of ['a.docx','a.xlsx','a.pdf','a.pptx','a.xls']) {
  await assert.rejects(parse({fileName,bytes:Buffer.alloc(0)}),/不能为空/);
  await assert.rejects(parse({fileName,bytes:Buffer.from('not a document')}),/格式|内容|解析|损坏|另存/);
 }
 await assert.rejects(parse({fileName:'renamed.docx',bytes:fixture('sample.xlsx')}),/扩展名/);
 await assert.rejects(parse({fileName:'encrypted.xlsx',bytes:Buffer.from('d0cf11e0a1b11ae1','hex')}),/加密/);
});
test('upload, decompression and extracted text limits reject without truncation',async()=>{
 await assert.rejects(parse({fileName:'large.pdf',bytes:Buffer.alloc(10*1024*1024+1)}),/10MB/);
 const zip=zipSync({'word/document.xml':strToU8('x'.repeat(41*1024*1024))});
 await assert.rejects(parse({fileName:'large.docx',bytes:zip}),/解压后过大/);
 await assert.rejects(parse({fileName:'large.txt',bytes:Buffer.alloc(256*1024+1,65)}),/256KB/);
});
test('CSV quoting and UTF8; invalid text bytes fail',async()=>{
 const r=await parse({fileName:'sample.csv',bytes:fixture('sample.csv')});assert.match(r.source.normalizedText,/仅样本,不承诺/);
 await assert.rejects(parse({fileName:'bad.csv',bytes:Buffer.from([0xc3,0x28])}),/UTF-8/);
 await assert.rejects(parse({fileName:'bad.txt',bytes:Buffer.from([0,1,2])}),/二进制/);
});
test('spreadsheet missing formula cache and excessive used range fail',async()=>{
 const w=XLSX.utils.book_new(); const s=XLSX.utils.aoa_to_sheet([['名称','价格'],['测试',12]]);
 s.B2={t:'n',f:'1+1'}; XLSX.utils.book_append_sheet(w,s,'数据');
 await assert.rejects(parse({fileName:'formula.xlsx',bytes:XLSX.write(w,{type:'buffer',bookType:'xlsx'})}),/公式/);
 s.B2={t:'n',v:12};s['!ref']='A1:Z20000';
 await assert.rejects(parse({fileName:'range.xlsx',bytes:XLSX.write(w,{type:'buffer',bookType:'xlsx'})}),/50000/);
});
