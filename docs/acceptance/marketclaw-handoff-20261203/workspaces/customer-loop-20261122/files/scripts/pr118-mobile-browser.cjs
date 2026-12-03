// Real candidate browser/DB acceptance. Only native SDK and external contact transport are synthetic.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict'),{spawn}=require('child_process');
const ROOT=path.resolve(__dirname,'..'),BASE='http://127.0.0.1:34230',DB='postgresql://postgres@127.0.0.1:55464/pr118_acceptance_20261128?connection_limit=2';
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
if(process.env.PR118_MOBILE_SERVER==='1'){
 const native=global.fetch;global.fetch=async(input,init)=>{
  const u=new URL(typeof input==='string'||input instanceof URL?input:input.url);
  if(['127.0.0.1','localhost'].includes(u.hostname))return native(input,init);
  assert.equal(u.origin,'https://qyapi.weixin.qq.com','Non-fixture external network forbidden');
  const ok=x=>new Response(JSON.stringify({errcode:0,...x}),{headers:{'content-type':'application/json'}});
  if(u.pathname==='/cgi-bin/service/get_suite_token')return ok({suite_access_token:'synthetic-suite-token',expires_in:7200});
  if(u.pathname==='/cgi-bin/service/get_corp_token')return ok({access_token:'synthetic-corp-token',expires_in:7200});
  if(u.pathname==='/cgi-bin/externalcontact/get'){
   const id=u.searchParams.get('external_userid');assert.ok(['mobile-A','mobile-B','mobile-C'].includes(id));
   return ok({external_contact:{external_userid:id,name:id},follow_user:[{userid:'mobile-member'}]});
  }
  throw Error('Forbidden external operation: '+u.pathname);
 };
}else if(require.main===module){
 const {PrismaClient}=require('@prisma/client'),{chromium}=require('playwright'),{loadTypescriptModule}=require('./typescript-module-loader');
 const OUT=path.join(ROOT,'docs/acceptance/pr118-review-20261128/mobile',String(Date.now()));fs.mkdirSync(OUT,{recursive:true});
 const db=new PrismaClient({datasources:{db:{url:DB}}}),run=String(Date.now()),enterpriseId='mobile-'+run,userId='mobile-user-'+run,suiteId='mobile-suite-'+run,corpId='mobile-corp-'+run;
 const password=crypto.randomBytes(25).toString('base64url'),secret=crypto.randomBytes(40).toString('hex'),key=crypto.randomBytes(32);
 const secrets=[password,secret,key.toString('base64')],redact=s=>secrets.reduce((a,v)=>a.split(v).join('[REDACTED]'),String(s));
 const report={startedAt:new Date().toISOString(),scope:'Actual candidate production build, Edge, real isolated PostgreSQL and password authentication; synthetic SDK/contact transport and pre-seeded reply results; NOT real WeCom or model acceptance',checks:[],screenshots:[],api:[]};
 let browser,server,log,page,identity,step='setup';const cases=[];
 function encrypt(s){const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv),b=Buffer.concat([c.update(s),c.final()]);return ['v1',iv.toString('base64url'),b.toString('base64url'),c.getAuthTag().toString('base64url')].join('.');}
 function pass(name,details={}){report.checks.push({name,status:'PASS',...details});console.log('PASS '+name);}
 async function shot(name){await page.screenshot({path:path.join(OUT,name+'.png'),fullPage:true});report.screenshots.push(name+'.png');}
 async function main(){
  const credentials=loadTypescriptModule(path.join(ROOT,'lib/auth/production-credentials.ts'));
  await db.enterprise.create({data:{id:enterpriseId,name:'隔离手机验收企业'}});
  const passwordHash=await credentials.hashUserPassword(password),email='mobile-'+run+'@fixture.invalid';
  identity=await db.unifiedUser.create({data:{email,name:'合成销售',passwordHash,accountPurpose:'test'}});
  await db.user.create({data:{id:userId,identityId:identity.id,enterpriseId,email,name:'合成销售',role:'sales',passwordHash}});
  await db.wecomSuiteCredential.create({data:{suiteId,suiteTicketCiphertext:encrypt('synthetic-ticket'),ticketUpdatedAt:new Date()}});
  await db.wecomAuthorization.create({data:{suiteId,corpId,enterpriseId,agentId:'1000999',authorizationStatus:'active',authorizedAt:new Date(),permanentCodeCiphertext:encrypt('synthetic-permanent')}});
  await db.wecomEmployeeBinding.create({data:{suiteId,corpId,enterpriseId,userId,wecomUserId:'mobile-member'}});
  const project=await db.project.create({data:{enterpriseId,key:'knowledge-v1',name:'合成知识'}});
  for(const [i,brand] of ['青岚木作','赤湾涂料','故障客户'].entries()){
   const label=['A','B','C'][i],pack=await db.businessPack.create({data:{id:'mobile-pack-'+run+'-'+label,enterpriseId,name:brand+'资料包'}});
   const customer=await db.customer.create({data:{enterpriseId,businessPackId:pack.id,ownerUserId:userId,name:brand+'客户',contact:'内部合成联系人',stage:'new',coreNeed:brand+'产品选型',obstacle:'',stakeholderRead:'',lastCommunication:brand+'历史沟通：先核实样品。',risk:'',opportunity:'',nextAction:'核实样品',wecomExternalUserId:'mobile-'+label}});
   const texts=[`${brand}客户您好，已收到您的产品咨询，我们先确认当前需求及使用场景。`,`${brand}方案需要结合已核实的材料信息来比较，请先说明您最关注的产品特点。`,`${brand}下一步建议先核对样品与规格，您方便时我们逐项确认后再决定后续安排。`];
   const refs=[];for(let j=0;j<3;j++){const text=texts[j];const row=await db.knowledgeSource.create({data:{enterpriseId,projectId:project.id,name:brand+'依据'+j,type:'text',category:'other',fileSizeBytes:Buffer.byteLength(text),normalizedText:text,contentHash:hash(text),storageRef:'synthetic:mobile'}});refs.push({source_id:row.id,content_hash:row.contentHash});}
   cases.push({customer,brand,label,texts,refs});
  }
  const rows=await db.knowledgeSource.findMany({where:{enterpriseId},orderBy:{id:'asc'}});
  const revision=hash(JSON.stringify([enterpriseId,rows.map(r=>[r.id,r.name,r.contentHash,r.updatedAt.toISOString()])]));
  for(const c of cases){const conversationScope=hash(JSON.stringify(['three-strategy-v4',enterpriseId,userId,suiteId,corpId,'mobile-member',c.customer.wecomExternalUserId]));
   const analysis={knowledge_revision:revision,intent_label:c.brand+'咨询',judgment:c.brand+'需求待核实',next_action:'先核实样品',risk:'合成验收内容不得用于真实客户',reply_options:['稳妥回应','价值沟通','推进下一步'].map((level,j)=>({level,text:c.texts[j],status:'ready',source_refs:[c.refs[j]]}))};
   await db.wecomSmartReplyResult.create({data:{id:'mobile-result-'+run+'-'+c.label,enterpriseId,customerId:c.customer.id,conversationScope,messageId:'synthetic-message-'+c.label,messageSentAt:new Date(),status:c.label==='C'?'failed':'ready',analysisJson:JSON.stringify(analysis)}});
  }  const env={};for(const k of ['SystemRoot','WINDIR','PATH','TEMP','TMP','USERPROFILE','APPDATA','LOCALAPPDATA','COMSPEC','PATHEXT'])if(process.env[k])env[k]=process.env[k];
  Object.assign(env,{NODE_ENV:'production',AUTH_MODE:'required',DATABASE_URL:DB,MARKETCLAW_SESSION_SECRET:secret,PR118_MOBILE_SERVER:'1',NEXT_TELEMETRY_DISABLED:'1',MARKETCLAW_KNOWLEDGE_V1_ENABLED:'true',WECOM_APP_ORIGIN:BASE,WECOM_SUITE_ID:suiteId,WECOM_SUITE_SECRET:'synthetic-secret',WECOM_CREDENTIAL_ENCRYPTION_KEY:key.toString('base64'),WECOM_DATAZONE_PILOT_JSON:JSON.stringify({enterpriseId,userId,suiteId,corpId,agentId:'1000999',wecomUserId:'mobile-member'})});
  log=fs.openSync(path.join(OUT,'app.log'),'wx');server=spawn(process.execPath,['--require',__filename,path.join(ROOT,'node_modules/next/dist/bin/next'),'start','--hostname','127.0.0.1','--port','34230'],{cwd:ROOT,env,stdio:['ignore',log,log],windowsHide:true});
  for(let i=0;i<60;i++){if(server.exitCode!==null)throw Error('Candidate server exited');try{if((await fetch(BASE+'/login')).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
  browser=await chromium.launch({channel:'msedge',headless:true});report.browser=browser.version();
  for(const width of [390,430]){
   step=width+'-login';const ctx=await browser.newContext({viewport:{width,height:844},permissions:['clipboard-read','clipboard-write'],userAgent:'Mozilla/5.0 synthetic-mobile wxwork/4.1.32'});
   await ctx.route('**/*',r=>new URL(r.request().url()).origin===BASE?r.continue():r.abort());
   await ctx.route('**/api/wecom/js-sdk-signature',r=>r.fulfill({json:{suiteId,corpId,agentId:'1000999',timestamp:1700000000,nonceStr:'synthetic',signature:'synthetic'}}));
   await ctx.addInitScript(()=>{window.syntheticContact='mobile-A';window.WeixinJSBridge={invoke(name,params,cb){const r={err_msg:name+':ok',errMsg:name+':ok'};if(name==='getContext')r.entry='single_chat_tools';if(name==='getCurExternalContact')r.userId=window.syntheticContact;queueMicrotask(()=>cb(r));},on(){}};});
   page=await ctx.newPage();page.setDefaultTimeout(20000);
   page.on('response',async r=>{const u=new URL(r.url());if(u.pathname.startsWith('/api/sales/')){const b=await r.json().catch(()=>({}));report.api.push({at:new Date().toISOString(),width,path:u.pathname,http:r.status(),status:b.status,code:b.code,customerId:b.customerId||b.customer?.id});}});
   await page.goto(BASE+'/login');await page.waitForFunction(()=>Object.keys(document.querySelector('form')||{}).some(k=>k.startsWith('__reactProps')));
   await page.locator('input[name="email"]').fill(email);await page.locator('input[name="password"]').fill(password);
   const login=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/auth/login');await page.getByRole('button',{name:'登录',exact:true}).click();assert.equal((await login).status(),200);await page.waitForURL(u=>u.pathname!=='/login');
   pass(step);await page.goto(BASE+'/wecom-sidebar/reply?wecomOauth=1');
   for(const c of [cases[0],cases[1]]){
    step=width+'-customer-'+c.label;
    if(c.label==='B')await page.evaluate(()=>{window.syntheticContact='mobile-B';window.dispatchEvent(new Event('focus'));});
    await page.getByRole('region',{name:'当前客户'}).getByText(c.customer.name,{exact:true}).waitFor();
    const input=page.getByLabel('可编辑的推荐回复',{exact:true}),panel=page.getByRole('group',{name:'回复策略'});await panel.waitFor();
    await page.waitForFunction(expected=>document.querySelector('textarea#reply-draft')?.value===expected,c.texts[1]);
    const details=page.locator('details').filter({has:page.locator('summary').filter({hasText:'来源标记'})});
    if(!await details.getAttribute('open').then(x=>x!==null))await details.locator('summary').click();
    for(let j=0;j<3;j++){
     await panel.getByRole('button').nth(j).click();assert.equal(await input.inputValue(),c.texts[j]);
     await page.getByText('来源：'+c.refs[j].source_id,{exact:true}).waitFor();
     for(const other of cases.filter(x=>x!==c))assert.equal((await page.locator('body').innerText()).includes(other.brand),false,'Other customer text must not remain');
     await page.getByRole('button',{name:/复制/}).first().click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),c.texts[j]);
     const layout=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}));assert.ok(layout.document<=width,'No horizontal page overflow');
     await shot(width+'-'+c.label+'-tier-'+j);pass(step+'-tier-'+j,{clipboardExact:true,sourceId:c.refs[j].source_id,sourceHash:c.refs[j].content_hash,layout});
    }
    const history=await page.evaluate(async id=>{const r=await fetch('/api/sales/followups?customerId='+id);return {http:r.status,body:await r.json()};},c.customer.id);
    assert.equal(history.http,200);assert.equal(history.body.customer.id,c.customer.id);assert.equal(history.body.customer.coreNeed,c.customer.coreNeed);
    pass(step+'-context',{customerId:c.customer.id,coreNeed:c.customer.coreNeed,historyBoundary:'Synthetic local customer metadata, not archived WeCom messages'});
   }
   step=width+'-failed-customer-isolated';
   const failed=page.waitForResponse(async r=>new URL(r.url()).pathname==='/api/sales/current-conversation-reply'&&(await r.json().catch(()=>({}))).code==='DATAZONE_ANALYSIS_FAILED');
   await page.evaluate(()=>{window.syntheticContact='mobile-C';window.dispatchEvent(new Event('focus'));});await failed;
   assert.equal(await page.getByRole('group',{name:'回复策略'}).count(),0,'Failed customer must not retain previous result');await shot(width+'-failed-customer');
   await page.evaluate(()=>{window.syntheticContact='mobile-A';window.dispatchEvent(new Event('focus'));});
   await page.waitForFunction(expected=>document.querySelector('textarea#reply-draft')?.value===expected,cases[0].texts[1]);
   await page.getByRole('region',{name:'当前客户'}).getByText(cases[0].customer.name,{exact:true}).waitFor();await shot(width+'-recovered-A');pass(step,{failedRecordSeeded:true,otherCustomerRecovered:true});
   await ctx.close();
  }
  assert.equal(await db.wecomSmartReplyResult.count({where:{enterpriseId}}),3);assert.equal(await db.wecomSmartReplySendAttempt.count({where:{enterpriseId}}),0);
  report.status='PASS';report.database={replyRows:3,sendAttempts:0,knowledgeRevision:revision};
 }
 main().catch(async e=>{report.status='FAIL';report.failedStep=step;report.error={name:e.name,message:redact(e.message),stack:redact(e.stack)};process.exitCode=1;if(page&&!page.isClosed())await shot('FAIL-'+step).catch(()=>{});console.error('STOP '+step+' '+report.error.message);}).finally(async()=>{
  if(browser)await browser.close();if(server&&server.exitCode===null){const done=new Promise(r=>server.once('exit',r));server.kill();await done;}if(log!==undefined)fs.closeSync(log);
  if(identity){await db.unifiedUser.update({where:{id:identity.id},data:{enabled:false,authVersion:{increment:1}}});await db.user.update({where:{id:userId},data:{enabled:false}});}
  await db.$disconnect();report.finishedAt=new Date().toISOString();report.temporaryAccountRetired=true;
  fs.writeFileSync(path.join(OUT,'results.json'),redact(JSON.stringify(report,null,2)),{flag:'wx'});console.log('MOBILE_RESULT '+report.status+' '+OUT);
 });
}