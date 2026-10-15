// Actual source components in an isolated browser. No server, auth, model or production calls.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const {chromium}=require('playwright'),ts=require('typescript');
const root=process.cwd(),out=path.join(root,'docs/acceptance/2026-10-16-jingxiu');
let previous=fs.readFileSync('docs/acceptance/v1410-mobile-layout.cjs','utf8').split('(async () => {')[0];
previous=previous.replace('v1.4.9:', 'd0526fb:').replace("read('app/globals.css', before).split('.auth-shell')[0]", "read('app/globals.css', before)");
previous=previous.replace("externalUserId: 'layout-only'", "externalUserId: ''").replace("}, [], false, { pending:", "}, true, [customer], true, { pending:");
previous=previous.replace("state === 'ready' ? reply : '', '', state", "state === 'ready' ? reply : '', '我有个急单，三天可以见过吗？', state");
previous=previous.replace("if (request.includes('wecom-context-client'))", "if (request === 'next/navigation') return {usePathname:()=>'/wecom-sidebar/reply'};\n      if (request.includes('wecom-context-client'))");
previous=previous.replace('const body = renderToStaticMarkup(', "const session=renderToStaticMarkup(React.createElement(load('components/session-actions.tsx').SessionActions));\n  const body = renderToStaticMarkup(");
previous=previous.replace('${body}</body>', '${session}${body}</body>').replace('v1.4.9 源码布局', 'd0526fb 修改前');
previous+='\nmodule.exports={html};';
const sandbox={require:createRequire(path.join(root,'docs/acceptance/v1410-mobile-layout.cjs')),__dirname:path.join(root,'docs/acceptance'),module:{exports:{}}};
vm.runInNewContext(previous,sandbox);const {html}=sandbox.module.exports;
function panelBundle(before){
 const modules={},ids=new Map();
 function add(file){if(ids.has(file))return ids.get(file);const id=ids.size;ids.set(file,id);modules[id]='';
 let src=file==='panel'? (before?require('node:child_process').execFileSync('git',['show','d0526fb:components/smart-reply-panel.tsx'],{encoding:'utf8'}):fs.readFileSync('components/smart-reply-panel.tsx','utf8')):fs.readFileSync(file,'utf8');
 if(file==='panel')src=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
 src=src.replace(/require\(['"]([^'"]+)['"]\)/g,(_,name)=>name.endsWith('.module.css')?'({default:new Proxy({},{get:(_,key)=>"w_"+String(key)}),__esModule:true})':`req(${add(require.resolve(name,{paths:[file==='panel'?require.resolve('react'):path.dirname(file)]}))})`);
 modules[id]=`function(module,exports,req){${src}\n}`;return id; }
 const ReactId=add(require.resolve('react')),domId=add(require.resolve('react-dom/client')),panelId=add('panel');
 return `(()=>{const process={env:{NODE_ENV:'production'}};const modules={${Object.entries(modules).map(([k,v])=>k+':'+v).join(',')}};const cache={};function req(id){if(cache[id])return cache[id].exports;const m=cache[id]={exports:{}};modules[id](m,m.exports,req);return m.exports;}const React=req(${ReactId}),{createRoot}=req(${domId}),{SmartReplyPanel}=req(${panelId});
 const replies={short:'您说的三天具体指见面还是看样？我先确认一下。',standard:'了解，您这边比较急。您说的三天具体指见面还是看样？确认后我再核实安排。',detailed:'我先核实一下，您说的三天具体是指见面沟通、看样，还是其他事项？目前还不能确定时间对应的要求。您说明具体事项后，我再核对需要的条件和安排。'};
 window.uiEvents=[];function Demo(){const [reply,setReply]=React.useState(replies.standard),[message,setMessage]=React.useState('我有个急单，三天可以见过吗？'),[result,setResult]=React.useState({analysisSessionId:'isolated-ui',customerReply:replies,analysis:{judgment:'时间含义待核实',nextAction:'核实三天对应的事项',knowledgeCitations:[]}});return React.createElement(SmartReplyPanel,{status:'ready',mode:'manual',reply,manualMessage:message,result,busy:false,errorCode:'',materials:[],customerStage:'待核实',customerNeed:'',onReplyChange:setReply,onManualMessageChange:setMessage,onCopy:()=>window.uiEvents.push({copy:reply}),onConfirmSend:()=>{},onGenerateManual:()=>window.uiEvents.push({generate:message}),onRegenerate:()=>{},onDiscard:()=>{setReply('');setResult(null);window.uiEvents.push({discard:true})}})}
 const old=document.querySelector('.w_smartReply'),host=document.createElement('div');old.replaceWith(host);createRoot(host).render(React.createElement(Demo));})();`;
}
(async()=>{const browser=await chromium.launch({channel:'msedge',headless:true});const evidence=[],errors=[];try{
 for(const width of [390,1440,320,768,1024]){const page=await browser.newPage({viewport:{width,height:900}});page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.abort());
 for(const before of [true,false])for(const tab of ['reply','advisor','arsenal','followup']){
 if(before&&![390,1440].includes(width))continue;
 const doc=html(before,tab,'ready');await page.setContent(doc);if(tab==='reply'){await page.addScriptTag({content:panelBundle(before)});await page.waitForSelector('#reply-draft');}
 const metric=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,context:document.querySelector('[aria-label="当前客户"]').getBoundingClientRect().height,copyTop:[...document.querySelectorAll('button')].find(b=>b.textContent==='复制回复')?.getBoundingClientRect().top,input:document.querySelector('#manual-customer-message')?.getBoundingClientRect().height}));
 assert.equal(metric.overflow,false,`${width} ${tab} overflow`);assert.equal(await page.getByRole('navigation',{name:'销售功能'}).locator('button').count(),4);
 if([390,1440].includes(width)){const name=`${before?'before':'after'}-${width}-${tab}`;await page.screenshot({path:path.join(out,name+'.png'),fullPage:true});fs.writeFileSync(path.join(out,name+'.html'),await page.content());}
 if(!before&&tab==='reply'){
 const box=page.locator('#manual-customer-message');await box.fill(Array(12).fill('这是一段隔离布局输入，用于核对自动扩展。').join('\n'));assert.ok((await box.boundingBox()).height>metric.input);await box.fill('简短问题');assert.ok((await box.boundingBox()).height<=100);
 for(const mode of ['简短','详细','标准']){await page.getByRole('group',{name:'回复详细程度'}).getByRole('button',{name:new RegExp(mode)}).click();assert.equal(await page.getByRole('group',{name:'回复详细程度'}).locator('[aria-pressed="true"]').count(),1);}
 await page.locator('#reply-draft').fill('销售核对后的隔离回复');await page.getByRole('button',{name:'修改',exact:true}).click();assert.equal(await page.locator('#reply-draft').evaluate(e=>e===document.activeElement),true);
 await page.getByRole('button',{name:'复制回复',exact:true}).click();assert.deepEqual(await page.evaluate(()=>window.uiEvents.at(-1)),{copy:'销售核对后的隔离回复'});
 await page.getByRole('button',{name:'重新生成',exact:true}).click();assert.deepEqual(await page.evaluate(()=>window.uiEvents.at(-1)),{generate:'简短问题'});
 await page.getByRole('button',{name:'放弃',exact:true}).click();assert.equal(await page.locator('#reply-draft').count(),0);
 }
 evidence.push({width,tab,before,...metric});
 }await page.close();}
 assert.deepEqual(errors,[]);const report={status:'PASS_ISOLATED_COMPONENT_BROWSER',productionAcceptance:false,realModel:false,evidence,errors};fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
 }finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
