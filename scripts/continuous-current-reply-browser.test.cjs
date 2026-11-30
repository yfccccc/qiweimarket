// Actual React workspace + reply panel in an isolated headless browser.
// Native SDK and HTTP responses are synthetic; every external request is blocked.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const ROOT=path.resolve(__dirname,'..');
const OUT=process.env.MARKETCLAW_TEST_EVIDENCE_DIR || path.join(ROOT,'docs/acceptance/on-demand-conversation-20261130');fs.mkdirSync(OUT,{recursive:true});
const req=createRequire(path.join(ROOT,'package.json'));
const ts=req('typescript'),{chromium}=req('playwright');
const modules={};
function add(name,file){modules[name]=ts.transpileModule(fs.readFileSync(path.join(ROOT,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;}
add('workspace','components/wecom-sales-workspace.tsx');
add('@/components/smart-reply-panel','components/smart-reply-panel.tsx');
add('@/lib/sales/conversation','lib/sales/conversation.ts');
add('@/lib/browser-clipboard','lib/browser-clipboard.ts');
for(const [name,file] of Object.entries({'react':'react/cjs/react.production.js','react/jsx-runtime':'react/cjs/react-jsx-runtime.production.js','react-dom':'react-dom/cjs/react-dom.production.js','react-dom/client':'react-dom/cjs/react-dom-client.production.js','scheduler':'scheduler/cjs/scheduler.production.js'}))modules[name]=fs.readFileSync(path.join(ROOT,'node_modules',file),'utf8');
modules['@/lib/sales/wecom-context-client']=`exports.readCurrentExternalContact=async()=>window.fixture.external;exports.readCurrentWecomContext=async()=>({entry:'single_chat_tools',externalUserId:window.fixture.external});`;
modules['@/lib/arsenal-recommendation']='exports.SALES_SCENES=[];';
for(const [name,key] of Object.entries({'./customer-operations/customer-profile-card':'CustomerProfileCard','./customer-operations/customer-history':'CustomerHistory','@/components/customer-operations/customer-manual-followup-form':'CustomerManualFollowupForm','@/components/customer-operations/followup-plan-fields':'FollowupPlanFields'}))modules[name]=`exports.${key}=()=>null;`;
const boot=`window.process={env:{NODE_ENV:'production'}};const modules=${JSON.stringify(modules)},cache={};function require(name){if(name.endsWith('.module.css'))return {};if(cache[name])return cache[name].exports;if(!modules[name])throw Error('UNEXPECTED_MODULE:'+name);const m={exports:{}};cache[name]=m;new Function('require','module','exports',modules[name])(require,m,m.exports);return m.exports;}window.appRoot=require('react-dom/client').createRoot(document.getElementById('root'));window.appRoot.render(require('react').createElement(require('workspace').WecomSalesWorkspace,{initialTab:'reply',enterpriseName:'SYNTHETIC_TENANT',memberId:'sales-fixture'}));`;
const fixtureScript=`
window.fixture={external:'A',latest:{A:1,B:1},active:0,maxActive:0,calls:[],aborted:0,delay:0,failures:0,errorCode:null,analyzing:0,generated:[],sent:0,observations:0,ignoreAbort:false,processingVersion:0};
window.visibility='visible';Object.defineProperty(document,'visibilityState',{get:()=>window.visibility});
window.setVisibility=value=>{window.visibility=value;document.dispatchEvent(new Event('visibilitychange'));};
window.fetch=async(url,init={})=>{
 const body=init.body?JSON.parse(init.body):{};
 if(url==='/api/sales/context')return new Response(JSON.stringify({status:'MATCHED',externalUserId:body.externalUserId,customerId:'customer-'+body.externalUserId,customerName:'Test '+body.externalUserId}));
 if(url.startsWith('/api/sales/followups'))return new Response(JSON.stringify({pending:[],confirmed:[],customer:{id:'customer-'+fixture.external,name:'Test '+fixture.external}}));
 if(url!=='/api/sales/current-conversation-reply'){fixture.sent++;throw Error('UNEXPECTED_HTTP');}
 const f=fixture,ext=body.externalUserId,n=body.observeOnly?f.latest[ext]:(f.processingVersion||f.latest[ext]),id=ext+'-'+n;
 if(body.observeOnly){f.observations++;return new Response(JSON.stringify({status:'OBSERVED',workKey:f.processingVersion?'analysis:'+ext+'-'+f.processingVersion:(n?id:''),pending:Boolean(f.processingVersion)||f.analyzing>0}));}
 f.calls.push({ext,id,at:Date.now()});f.active++;f.maxActive=Math.max(f.maxActive,f.active);
 try{
  if(f.delay){const delay=f.delay;f.delay=0;await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{init.signal?.removeEventListener('abort',abort);resolve();},delay);const abort=()=>{clearTimeout(timer);f.aborted++;reject(new DOMException('Cancelled','AbortError'));};if(init.signal?.aborted)abort();else if(!f.ignoreAbort)init.signal?.addEventListener('abort',abort,{once:true});});}
  if(f.failures>0){f.failures--;throw new TypeError('synthetic offline');}
  if(f.errorCode)return new Response(JSON.stringify({code:f.errorCode}),{status:503});
  if(!n)return new Response(JSON.stringify({status:'WAITING_FOR_CUSTOMER_MESSAGE'}));
  if(f.analyzing>0){f.analyzing--;return new Response(JSON.stringify({status:'ANALYZING'}));}
  f.processingVersion=0;
  if(!f.generated.includes(id))f.generated.push(id);
  const tiers={short:'稳妥回应 '+id+'：先确认您的实际需要，再核对适用条件。',standard:'价值沟通 '+id+'：结合已授权资料说明特点，并针对用途比较。',detailed:'推进下一步 '+id+'：请确认下一步需要核对的具体条件。'};
  return new Response(JSON.stringify({status:'READY',messageId:id,smartReplyId:id,analysisSessionId:id,replyContract:'three-strategy-v4',customerReply:tiers,optionStatus:{short:'ready',standard:'ready',detailed:'ready'},optionCitations:{short:[{source_id:'source-short',content_hash:'a'.repeat(64)}],standard:[{source_id:'source-standard',content_hash:'b'.repeat(64)}],detailed:[{source_id:'source-detailed',content_hash:'c'.repeat(64)}]},analysis:{summary:'Synthetic '+id,judgment:'合成判断',nextAction:'人工确认',risk:'核对来源'},autoSend:false}));
 }finally{f.active--;}
};`;
const results=[];let browser;
async function open(config={}){
 const context=await browser.newContext({viewport:{width:390,height:844},userAgent:'Synthetic wxwork acceptance',permissions:['clipboard-read','clipboard-write']});
 const page=await context.newPage();page.setDefaultTimeout(5000);let external=0;const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{if(route.request().url()==='http://127.0.0.1:39199/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><div id="root"></div>'});external++;return route.abort();});
 await page.goto('http://127.0.0.1:39199/');
 await page.clock.install({time:new Date('2026-11-28T02:00:00Z')});
 await page.addScriptTag({content:fixtureScript});
 await page.evaluate(c=>{Object.assign(fixture,c);if(c.visibility)window.visibility=c.visibility;},config);
 await page.addScriptTag({content:boot});
 try { if(config.visibility!=='hidden'){await page.waitForFunction(()=>fixture.observations>0);await advance(page,800);} }
 catch(e) { const detail=await page.evaluate(()=>({calls:fixture.calls,text:document.body.innerText}));await context.close();throw Error(JSON.stringify({stage:'initial-render',errors,...detail})); }
 return {page,context,errors,external:()=>external};
}
async function advance(page,ms){await page.clock.runFor(ms);await page.evaluate(()=>Promise.resolve());}
async function textHas(page,id){await page.waitForFunction(id=>document.querySelector('#reply-draft')?.value.includes(id),id);}
async function scenario(name,fn,config={}){
 if(process.argv[2]&&!name.startsWith(process.argv[2]))return;
 let h;try{h=await open(config);await fn(h);assert.equal(h.external(),0);assert.deepEqual(h.errors,[]);assert.equal(await h.page.evaluate(()=>fixture.sent),0);results.push({name,status:'PASS'});}catch(e){results.push({name,status:'FAIL',error:String(e.message).slice(0,1400)});}finally{if(h)await h.context.close();console.log(JSON.stringify(results.at(-1)));}
}

(async()=>{
 browser=await chromium.launch({executablePath:process.env.MARKETCLAW_TEST_BROWSER || (process.platform==='win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : undefined),headless:true});
 await scenario('A hidden sidebar zero AI',async({page})=>{await advance(page,30000);assert.equal(await page.evaluate(()=>fixture.calls.length),0);},{visibility:'hidden'});
 await scenario('B first open once and idle no prepare',async({page})=>{await textHas(page,'A-1');await advance(page,30000);assert.equal(await page.evaluate(()=>fixture.calls.length),1);});
 await scenario('C new message updates current customer',async({page})=>{await textHas(page,'A-1');await page.evaluate(()=>fixture.latest.A=2);await advance(page,6000);await textHas(page,'A-2');assert.deepEqual(await page.evaluate(()=>fixture.generated),['A-1','A-2']);});
 await scenario('D five messages coalesce latest',async({page})=>{await textHas(page,'A-1');for(let i=2;i<=6;i++){await page.evaluate(i=>fixture.latest.A=i,i);await advance(page,100);}await advance(page,6000);await textHas(page,'A-6');assert.deepEqual(await page.evaluate(()=>fixture.generated),['A-1','A-6']);assert.equal(await page.evaluate(()=>fixture.maxActive),1);});
 await scenario('E closed sidebar no AI or observation',async({page})=>{await textHas(page,'A-1');await page.evaluate(()=>{setVisibility('hidden');fixture.latest.A=2;});const before=await page.evaluate(()=>[fixture.calls.length,fixture.observations]);await advance(page,30000);assert.deepEqual(await page.evaluate(()=>[fixture.calls.length,fixture.observations]),before);});
 await scenario('F reopen latest once unchanged reuse',async({page})=>{await textHas(page,'A-1');await page.evaluate(()=>{setVisibility('hidden');fixture.latest.A=3;});await advance(page,10000);await page.evaluate(()=>setVisibility('visible'));await advance(page,2000);await textHas(page,'A-3');assert.deepEqual(await page.evaluate(()=>fixture.generated),['A-1','A-3']);await page.evaluate(()=>{setVisibility('hidden');setVisibility('visible');});await advance(page,2000);await textHas(page,'A-3');assert.equal(await page.evaluate(()=>fixture.generated.length),2);});
 await scenario('G duplicate notification no prepare',async({page})=>{await textHas(page,'A-1');await advance(page,40000);assert.equal(await page.evaluate(()=>fixture.calls.length),1);});
 await scenario('H switched customer rejects late response',async({page})=>{await textHas(page,'A-1');await page.evaluate(()=>{fixture.delay=8000;fixture.ignoreAbort=true;fixture.latest.A=2;});await advance(page,6000);await page.evaluate(()=>{fixture.external='B';window.dispatchEvent(new Event('focus'));});await advance(page,12000);await textHas(page,'B-1');assert.equal((await page.locator('#reply-draft').inputValue()).includes('A-2'),false);});
 await scenario('I manual draft survives late response',async({page})=>{await textHas(page,'A-1');await page.evaluate(()=>{fixture.delay=8000;fixture.ignoreAbort=true;fixture.latest.A=2;});await advance(page,6000);await page.locator('#reply-draft').fill('Sales edited draft');await advance(page,20000);assert.equal(await page.locator('#reply-draft').inputValue(),'Sales edited draft');});
 await scenario('J unmount stops work',async({page})=>{await textHas(page,'A-1');await page.evaluate(()=>appRoot.unmount());const before=await page.evaluate(()=>fixture.calls.length);await advance(page,30000);assert.equal(await page.evaluate(()=>fixture.calls.length),before);});
 await scenario('K pagehide stops work without visibility event',async({page})=>{await textHas(page,'A-1');await page.evaluate(()=>{window.dispatchEvent(new Event('pagehide'));fixture.latest.A=2;});const before=await page.evaluate(()=>fixture.calls.length);await advance(page,20000);assert.equal(await page.evaluate(()=>fixture.calls.length),before);});
 await scenario('M draft survives focus and reopen of same customer',async({page})=>{await textHas(page,'A-1');await page.locator('#reply-draft').fill('Human draft stays');await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await advance(page,2000);assert.equal(await page.locator('#reply-draft').inputValue(),'Human draft stays');await page.evaluate(()=>{setVisibility('hidden');fixture.latest.A=2;setVisibility('visible');});await advance(page,5000);assert.equal(await page.locator('#reply-draft').inputValue(),'Human draft stays');assert.equal(await page.evaluate(()=>fixture.generated.length),1);});
 await scenario('N closed sidebar never probes or analyzes a switched customer',async({page})=>{await textHas(page,'A-1');await page.evaluate(()=>{window.dispatchEvent(new Event('pagehide'));fixture.external='B';});const before=await page.evaluate(()=>[fixture.calls.length,fixture.observations]);await advance(page,30000);assert.deepEqual(await page.evaluate(()=>[fixture.calls.length,fixture.observations]),before);await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));await advance(page,4000);await textHas(page,'B-1');});
 await scenario('O new burst during old analysis is not lost',async({page})=>{await page.evaluate(()=>fixture.latest.A=6);await advance(page,14000);await textHas(page,'A-6');assert.deepEqual(await page.evaluate(()=>fixture.generated),['A-1','A-6']);},{processingVersion:1,analyzing:2});
 await scenario('L no message zero AI',async({page})=>{await advance(page,30000);assert.equal(await page.evaluate(()=>fixture.calls.length),0);},{latest:{A:0,B:0}});
})().catch(e=>results.push({name:'harness',status:'FAIL',error:String(e.message)})).finally(async()=>{if(browser)await browser.close();fs.writeFileSync(path.join(OUT,'browser-results.json'),JSON.stringify({kind:'SYNTHETIC_SDK_HTTP_REAL_REACT_BROWSER',results},null,2));process.exitCode=results.some(r=>r.status!=='PASS')?1:0;});
