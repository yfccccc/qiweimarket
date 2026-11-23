// Actual component with isolated hook/transport doubles; not browser acceptance.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),React=require('react');
function nodes(n){return Array.isArray(n)?n.flatMap(nodes):n?.props?[n,...nodes(n.props.children)]:[];}
test('AI suggestion cannot prefill actual outcome/action or save without employee input',async()=>{
 let cursor=0,tree,effects=[];const slots=[],requests=[],storage=new Map();
 const hooks={...React,useState(initial){const i=cursor++;if(!(i in slots))slots[i]=initial;return[slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];},useRef(initial){const i=cursor++;return slots[i]||=( {current:initial});},useEffect(fn,deps){const i=cursor++;const old=slots[i];if(!old||deps.some((v,j)=>!Object.is(v,old[j]))){slots[i]=deps;effects.push(fn);}}};
 const data={customer:{name:'明确选定的客户',currentStage:{id:'stage-a'}},options:{stages:[{id:'stage-a',label:'当前阶段',enabled:true}],weapons:[]}};
 global.sessionStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const originalFetch=global.fetch,OriginalFormData=global.FormData;
 global.FormData=class{getAll(){return [];}};
 global.fetch=async(url,options)=>{const body=JSON.parse(options.body);requests.push({url,body});return {ok:true,json:async()=>url.endsWith('/draft')?{draft:{summary:'客户询问时间，尚待澄清',customerConcern:'时间要求',result:'AI擅自推断已确认交货',actionTaken:'已承诺交付',suggestedStageId:'wrong-stage',nextAction:'核实具体事项',followUpAt:'',pendingFacts:'时间含义',mode:'ai'}}:{record:{id:'isolated-record'}}};};
 try{
  const source=fs.readFileSync('components/customer-operations/customer-manual-followup-form.tsx','utf8');
  const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  const overrides={
    react:hooks,
    './use-customer-profile':{useCustomerProfile:()=>({data,loading:false,error:'',reload:async()=>{}})},
    './customer-weapon-library':{CustomerWeaponSelector:()=>null},
    './followup-plan-fields':{FollowupPlanFields:()=>null}
  };
  const mod={exports:{}};new Function('require','module','exports',output)(id=>id in overrides?overrides[id]:id.endsWith('.module.css')?{}:require(id),mod,mod.exports);
  const props={memberId:'sales-a',customerId:'customer-a',customerMessage:'我有个急单，三天可以见过吗？',conversationContext:'客户原话：我有个急单，三天可以见过吗？\nAI建议回复（未确认发送）：请先核实。',conversationSessionId:'session-a',compact:true};
  async function settle(){for(let i=0;i<5;i++){cursor=0;effects=[];tree=mod.exports.CustomerManualFollowupForm(props);effects.forEach(f=>f());await new Promise(setImmediate);}}
  await settle();
  const field=label=>nodes(nodes(tree).find(n=>n.type==='label'&&Array.isArray(n.props.children)&&n.props.children[0]===label)).find(n=>n.type==='textarea');
  assert.equal(field('本次实际结果').props.value,'');assert.equal(field('实际动作').props.value,'');assert.equal(field('客户反馈').props.value,'');
  assert.equal(nodes(tree).find(n=>n.type==='select').props.value,'stage-a');
  assert.equal(requests.length,1);assert.ok(requests[0].url.endsWith('/draft'));
  assert.equal(nodes(tree).find(n=>n.type==='button'&&n.props.type==='submit').props.disabled,true);
  nodes(tree).find(n=>n.type==='form').props.onSubmit({preventDefault(){},currentTarget:{}});await settle();assert.equal(requests.length,1);
  field('本次实际结果').props.onChange({target:{value:'已发澄清问题，客户尚未回复'}});await settle();
  nodes(tree).find(n=>n.type==='form').props.onSubmit({preventDefault(){},currentTarget:{}});await settle();assert.equal(requests.length,1);
  field('实际动作').props.onChange({target:{value:'已向客户发出澄清问题'}});await settle();
  nodes(tree).find(n=>n.type==='form').props.onSubmit({preventDefault(){},currentTarget:{}});await settle();assert.equal(requests.length,1);
  field('客户反馈').props.onChange({target:{value:'未反馈'}});await settle();
  nodes(tree).find(n=>n.type==='form').props.onSubmit({preventDefault(){},currentTarget:{}});await settle();
  assert.equal(requests.length,2);assert.equal(requests[1].body.content,props.conversationContext);
  assert.equal(requests[1].body.result,'已发澄清问题，客户尚未回复');assert.equal(requests[1].body.actionTaken,'已向客户发出澄清问题');
  assert.equal(requests[1].body.customerResponse,'未反馈');assert.equal(requests[1].body.planMode,'keep');
  assert.equal(requests[1].body.currentStageId,'stage-a');
 }finally{global.fetch=originalFetch;global.FormData=OriginalFormData;}
});
