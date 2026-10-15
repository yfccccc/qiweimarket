// Real document bytes, real local HTTP route and PostgreSQL. Never targets production.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');
const { loadTypescriptModule } = require('./typescript-module-loader');
const origin = 'http://127.0.0.1:3219';
if (process.env.DATABASE_URL !== 'postgresql://knowledge_qa@127.0.0.1:55439/knowledge_office_qa') throw new Error('Isolated knowledge QA database required');
process.env.MARKETCLAW_KNOWLEDGE_V1_ENABLED = 'true';
const db = new PrismaClient();
const knowledge = loadTypescriptModule(path.resolve('lib/knowledge/knowledge-mvp.ts'));
const fixtures = path.resolve('docs/acceptance/office-import-fixtures');
const results = [];
const headers = { cookie: 'marketclaw_test_identity=test-admin' };
async function upload(file, action = 'preview', hash, extra = {}) {
  const form = new FormData();
  form.set('name', file); form.set('action', action);
  form.set('file', new File([fs.readFileSync(path.join(fixtures, file))], file));
  if (hash) form.set('confirmedHash', hash);
  for (const [k, v] of Object.entries(extra)) form.set(k, v);
  const response = await fetch(`${origin}/api/admin/knowledge`, { method: 'POST', headers, body: form });
  return { status: response.status, body: await response.json() };
}
async function check(name, fn) { await fn(); results.push({ name, status: 'PASS' }); console.log('PASS', name); }
(async () => {
  await db.knowledgeSource.deleteMany({where:{OR:[{enterpriseId:'enterprise-local',name:{in:['sample.docx','sample.xlsx','sample.xls','sample.pdf','sample.pptx','sample.csv','sample.txt','sample.md','chinese.pdf']}},{enterpriseId:'office-qa-other',name:'Private QA fact'}]}});
  if(!await db.knowledgeSource.findFirst({where:{enterpriseId:'enterprise-local',name:'Existing QA knowledge'}})) await knowledge.createKnowledgeSource(db,'enterprise-local',knowledge.prepareKnowledgeSource({name:'Existing QA knowledge',text:'验收前已有知识：原有记录不得覆盖。'}));
  const original = await db.knowledgeSource.findMany({ select: { id: true, contentHash: true } });
  await db.enterprise.upsert({ where: { id: 'office-qa-other' }, create: { id: 'office-qa-other', name: 'Isolated other QA tenant' }, update: {} });
  const other = await knowledge.createKnowledgeSource(db, 'office-qa-other', knowledge.prepareKnowledgeSource({ name: 'Private QA fact', text: '隔离标记：北辰Q9测试参数为9988。' }));
  const previews = {};
  for (const file of ['sample.docx','sample.xlsx','sample.pdf','sample.pptx','sample.csv','sample.txt','sample.md','sample.xls','chinese.pdf']) {
    await check(`preview:${file}:no-write`, async () => {
      const before = await db.knowledgeSource.count();
      const r = await upload(file); assert.equal(r.status, 200, JSON.stringify(r.body));
      previews[file] = r.body.preview;
      assert.equal(await db.knowledgeSource.count(), before);
    });
  }
  await check('DOCX heading/table', async () => { assert.match(previews['sample.docx'].text, /# 样本交期/); assert.match(previews['sample.docx'].text, /\| 测试橡木A \| 17个工作日 \|/); });
  await check('XLSX and XLS multiple sheets/headers/coordinates', async () => {
    for (const file of ['sample.xlsx','sample.xls']) {
      assert.match(previews[file].text, /工作表「测试报价」第2行.*1350/);
      assert.match(previews[file].text, /工作表「测试物流」第2行.*杭州.*首行：运输天数.*4/);
    }
  });
  await check('PDF actual text and aligned table', async () => { assert.match(previews['sample.pdf'].text, /warranty is 24 months/); assert.match(previews['sample.pdf'].text, /\| Test Oak A \| 24 \|/); });
  await check('PPTX slide text/table', async () => { assert.match(previews['sample.pptx'].text, /测试培训材料/); assert.match(previews['sample.pptx'].text, /\| 验收 \| 测试含水率12% \|/); });
  await check('confirmation required and changed hash rejected', async () => {
    const before = await db.knowledgeSource.count();
    assert.equal((await upload('sample.docx', '')).status, 400);
    assert.equal((await upload('sample.docx', 'confirm', 'wrong')).status, 400);
    assert.equal(await db.knowledgeSource.count(), before);
  });
  for (const file of ['sample.docx','sample.xlsx','sample.pdf','sample.pptx','sample.csv','sample.txt','sample.md','chinese.pdf']) {
    await check(`confirm:${file}:persisted`, async () => {
      const r = await upload(file, 'confirm', previews[file].contentHash); assert.equal(r.status, 201, JSON.stringify(r.body));
      const row = await db.knowledgeSource.findUnique({ where: { id: r.body.item.id } });
      assert.equal(row.enterpriseId, 'enterprise-local'); assert.equal(row.normalizedText, previews[file].text);
      assert.equal(row.lifecycle, 'imported');
    });
  }
  await check('duplicate content XLS rejected without overwriting XLSX', async () => { assert.equal((await upload('sample.xls','confirm',previews['sample.xls'].contentHash)).status, 409); });
  for (const [question, expected] of [['测试橡木A交期是多少？',/交期[\s\S]*17个工作日/],['杭州运输天数？',/运输天数.*4/],['Test Pine B warranty months?',/Warranty months[\s\S]*Test Pine B.*12/]]) {
    await check(`retrieval:${question}`, async () => { const rows = await knowledge.retrieveKnowledgeSources(db,'enterprise-local',question); assert.ok(rows.some(r => expected.test(r.excerpt)), JSON.stringify(rows)); });
  }
  for (const file of ['encrypted.pdf','image-only.pdf']) await check(`reject:${file}:no-write`, async () => {
    const before=await db.knowledgeSource.count(); const r=await upload(file); assert.equal(r.status,400); assert.match(r.body.error,/加密|扫描|文字/); assert.equal(await db.knowledgeSource.count(),before);
  });
  await check('forged tenant rejected; other tenant unchanged', async () => {
    assert.equal((await upload('sample.docx','preview',null,{enterpriseId:'office-qa-other'})).status,400);
    const before=await db.knowledgeSource.findUnique({where:{id:other.id}});
    const response=await fetch(`${origin}/api/admin/knowledge`,{method:'PATCH',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({id:other.id,content:'tampered'})});
    assert.equal(response.status,404); assert.deepEqual(await db.knowledgeSource.findUnique({where:{id:other.id}}),before);
    assert.ok((await knowledge.retrieveKnowledgeSources(db,'enterprise-local','北辰Q9测试参数')).every(c => c.sourceId !== other.id && !c.excerpt.includes('9988')));
  });
  await check('sales/default unauthenticated session cannot import', async () => {
    for(const cookie of ['', 'marketclaw_test_identity=test-sales']) { const form=new FormData();form.set('name','blocked');form.set('text','blocked');form.set('action','preview');const r=await fetch(`${origin}/api/admin/knowledge`,{method:'POST',headers:{cookie},body:form});assert.equal(r.status,403); }
  });
  await check('disabled and pending knowledge excluded; existing rows unchanged', async () => {
    const row=await db.knowledgeSource.findFirst({where:{enterpriseId:'enterprise-local',name:'sample.docx'}});
    for(const lifecycle of ['disabled','pending_confirmation']) { const r=await fetch(`${origin}/api/admin/knowledge`,{method:'PATCH',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({id:row.id,lifecycle})});assert.equal(r.status,200);assert.ok((await knowledge.retrieveKnowledgeSources(db,'enterprise-local','测试橡木A交期')).every(c=>c.sourceId!==row.id)); }
    await db.knowledgeSource.update({where:{id:row.id},data:{lifecycle:'imported'}});
    for(const old of original) assert.equal((await db.knowledgeSource.findUnique({where:{id:old.id}})).contentHash,old.contentHash);
  });
  const report={status:'PASS',scope:'Local HTTP + PostgreSQL + real document bytes, not production or AI model acceptance',results};
  fs.writeFileSync('docs/acceptance/office-import-http-results.json',JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
