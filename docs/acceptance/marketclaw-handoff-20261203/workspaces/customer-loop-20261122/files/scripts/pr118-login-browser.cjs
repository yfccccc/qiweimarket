const fs=require("fs"),path=require("path"),crypto=require("crypto"),assert=require("assert/strict"),{spawn}=require("child_process");
const ROOT=path.resolve(__dirname,".."),OUT=path.join(ROOT,"docs/acceptance/pr118-review-20261128/browser-cookie-fixed",process.env.PR118_BROWSER_RUN_ID||"run-"+Date.now());
const BASE="http://127.0.0.1:34228",DB="postgresql://postgres@127.0.0.1:55464/pr118_acceptance_20261128?connection_limit=2";
if(process.env.PR118_BROWSER_SERVER==="1"){
  const native=global.fetch;
  global.fetch=(input,init)=>{const u=new URL(typeof input==="string"||input instanceof URL?input:input.url);if(!["127.0.0.1","localhost"].includes(u.hostname))throw Error("External network forbidden");return native(input,init);};
}else if(require.main===module){
  const {PrismaClient}=require("@prisma/client"),{chromium}=require("playwright");
  const {loadTypescriptModule}=require("./typescript-module-loader");
  fs.mkdirSync(OUT,{recursive:true});
  const { MARKETCLAW_SESSION_COOKIE: SESSION_COOKIE }=loadTypescriptModule(path.join(ROOT,"lib/auth/session.ts"));
  const passwords=new Map(),identityIds=[],userIds=[];
  const db=new PrismaClient({datasources:{db:{url:DB}}});
  const sessionSecret=crypto.randomBytes(40).toString("hex");
  const report={startedAt:new Date().toISOString(),scope:"Real Edge browser, actual Next production build, required password authentication, isolated real PostgreSQL",checks:[],requests:[],screenshots:[]};
  let browser,server,page,serverLog,step="setup";
  const secrets=[sessionSecret];
  const redact=text=>secrets.reduce((s,v)=>s.split(v).join("[REDACTED]"),String(text));
  async function shot(name,p=page){const file=name+".png";await p.screenshot({path:path.join(OUT,file),fullPage:true});report.screenshots.push(file);}
  function passed(name,details={}){report.checks.push({name,status:"PASS",...details});console.log("PASS "+name);}
  async function context(options={}){
    const ctx=await browser.newContext({viewport:{width:390,height:844},...options});
    await ctx.route("**/*",route=>new URL(route.request().url()).origin===BASE?route.continue():route.abort());
    ctx.on("request",r=>{
      const u=new URL(r.url());
      if(u.pathname==="/api/auth/login") report.requests.push({method:r.method(),path:u.pathname,queryPresent:!!u.search,contentType:r.headers()["content-type"]||""});
      for(const value of passwords.values()) assert.ok(!r.url().includes(value),"Credentials must not appear in URLs");
    });
    const p=await ctx.newPage();p.setDefaultTimeout(15000);
    return {ctx,p};
  }
  async function formLogin(p,email,password,{native=false,expected=200}={}){
    await p.goto(BASE+"/login");
    if(!native) await p.waitForFunction(()=>document.querySelector('form')&&Object.keys(document.querySelector('form')).some(k=>k.startsWith("__reactProps")));
    await p.locator('input[name="email"]').fill(email);
    await p.locator('input[name="password"]').fill(password);
    const response=p.waitForResponse(r=>new URL(r.url()).pathname==="/api/auth/login"&&r.request().method()==="POST");
    await p.getByRole("button",{name:"登录",exact:true}).click();
    const r=await response;
    assert.equal(r.status(),expected);
    assert.match(r.request().headers()["content-type"],native?/application\/x-www-form-urlencoded/:/application\/json/);
    if(expected===200||expected===303)await p.waitForURL(u=>u.pathname!=="/login"&&u.pathname!=="/api/auth/login");
    else if(!native)await p.locator('form[action="/api/auth/login"]').getByRole("alert").waitFor();
    return r;
  }
  async function observeCookie(ctx,label){
    const all=await ctx.cookies();
    for(const c of all) if(c.value) secrets.push(c.value);
    const selected=all.filter(c=>c.name===SESSION_COOKIE);
    assert.equal(selected.length,1,"Exactly one actual project Session Cookie must exist");
    const cookie=selected[0];
    assert.equal(cookie.secure,true);assert.equal(cookie.httpOnly,true);assert.equal(cookie.sameSite,"Lax");
    assert.equal(cookie.path,"/");assert.equal(cookie.domain,new URL(BASE).hostname);
    assert.ok(cookie.expires>Date.now()/1000,"Session Cookie must not be expired");
    (report.cookieObservations ||= []).push({label,name:cookie.name,domain:cookie.domain,path:cookie.path,
      secure:cookie.secure,httpOnly:cookie.httpOnly,sameSite:cookie.sameSite,notExpired:true});
    return cookie;
  }
  async function verifySentSession(response,expectedValue){
    const headers=await response.request().allHeaders();
    const pair=(headers.cookie||"").split(/;\s*/).find(s=>s.startsWith(SESSION_COOKIE+"="));
    const actual=pair?pair.slice(SESSION_COOKIE.length+1):null;
    if(actual) secrets.push(actual);
    const matches=actual===expectedValue;
    // Assert only a boolean so an unexpected cookie value never enters error output.
    assert.equal(matches,true,"Browser request must carry exactly the expected Session Cookie (or none after logout)");
    (report.sessionRequests ||= []).push({path:new URL(response.url()).pathname,http:response.status(),
      sessionCookiePresent:actual!==null,matchesExpectedSession:true});
  }
  async function browserGet(p,url,expectedValue){
    const pending=p.waitForResponse(r=>new URL(r.url()).pathname===url&&r.request().method()==="GET");
    const result=await p.evaluate(async url=>{const r=await fetch(url,{cache:"no-store"});return {status:r.status,body:await r.json()};},url);
    const response=await pending;
    if(expectedValue!==undefined)await verifySentSession(response,expectedValue);
    return result;
  }
  (async()=>{
    const run=Date.now().toString();
    const credential=loadTypescriptModule(path.join(ROOT,"lib/auth/production-credentials.ts"));
    const accounts=[];
    for(const [i,enabled] of [true,true,false].entries()){
      const tenant=await db.enterprise.create({data:{id:"browser-tenant-"+run+"-"+i,name:"浏览器验收企业"+i}});
      const email="browser-"+run+"-"+i+"@fixture.invalid",name="验收销售"+i;
      const password=crypto.randomBytes(24).toString("base64url");passwords.set(email,password);secrets.push(password);
      const hash=await credential.hashUserPassword(password);
      const identity=await db.unifiedUser.create({data:{email,name,passwordHash:hash,enabled,accountPurpose:"test"}});
      const user=await db.user.create({data:{id:"browser-user-"+run+"-"+i,identityId:identity.id,enterpriseId:tenant.id,email,name,role:"sales",passwordHash:hash}});
      identityIds.push(identity.id);userIds.push(user.id);accounts.push({email,name,tenant:tenant.name,id:user.id});
    }
    const env={};for(const k of ["SystemRoot","WINDIR","PATH","TEMP","TMP","USERPROFILE","APPDATA","LOCALAPPDATA","COMSPEC","PATHEXT"])if(process.env[k])env[k]=process.env[k];
    Object.assign(env,{NODE_ENV:"production",AUTH_MODE:"required",DATABASE_URL:DB,MARKETCLAW_SESSION_SECRET:sessionSecret,PR118_BROWSER_SERVER:"1",NEXT_TELEMETRY_DISABLED:"1"});
    serverLog=fs.openSync(path.join(OUT,"login-app.log"),"w");
    server=spawn(process.execPath,["--require",__filename,path.join(ROOT,"node_modules/next/dist/bin/next"),"start","--hostname","127.0.0.1","--port","34228"],{cwd:ROOT,env,stdio:["ignore",serverLog,serverLog],windowsHide:true});
    report.serverPid=server.pid;
    for(let i=0;i<60;i++){if(server.exitCode!==null)throw Error("Local app exited");try{if((await fetch(BASE+"/login")).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
    browser=await chromium.launch({channel:"msedge",headless:true});report.browser=await browser.version();
    const normal=await context();page=normal.p;
    step="normal-password-login";
    await formLogin(page,accounts[0].email,passwords.get(accounts[0].email));
    await shot("01-normal-login");
    const cookie=await observeCookie(normal.ctx,"normal-login");
    passed(step,{http:200,requestFormat:"JSON",cookieHttpOnly:true,cookieSecure:true,sameSite:"Lax"});
    step="session-and-sales-enterprise-binding";
    await page.getByRole("link",{name:"我的账号",exact:true}).click();
    await page.getByText(accounts[0].email,{exact:true}).waitFor();
    let account=await browserGet(page,"/api/account",cookie.value);
    assert.equal(account.status,200);assert.equal(account.body.email,accounts[0].email);assert.equal(account.body.name,accounts[0].name);
    assert.equal(account.body.role,"sales");assert.equal(account.body.enterprise,accounts[0].tenant);
    await page.reload();await page.getByText(accounts[0].email,{exact:true}).waitFor();
    const refreshed=await browserGet(page,"/api/account",cookie.value);
    assert.equal(refreshed.status,200);assert.equal(refreshed.body.email,accounts[0].email);
    assert.equal(refreshed.body.enterprise,accounts[0].tenant);assert.equal(refreshed.body.role,"sales");
    await shot("02-session-sales-identity");passed(step,{refreshAuthenticated:true,enterprise:accounts[0].tenant,sales:accounts[0].name});
    step="sales-admin-access-denied";
    const admin=await browserGet(page,"/api/admin",cookie.value);assert.equal(admin.status,403);
    await page.goto(BASE+"/api/admin");await shot("03-sales-admin-denied");passed(step,{http:403});
    step="logout-invalidates-browser-session";
    await page.goto(BASE+"/account/password");await page.getByText(accounts[0].email,{exact:true}).waitFor();
    const logout=page.waitForResponse(r=>new URL(r.url()).pathname==="/api/auth/logout");
    await page.getByRole("button",{name:"退出登录",exact:true}).click();assert.equal((await logout).status(),200);await page.waitForURL(BASE+"/login");
    assert.equal((await normal.ctx.cookies()).some(c=>c.name===SESSION_COOKIE),false);
    assert.equal((await browserGet(page,"/api/account",null)).status,401);
    await page.goto(BASE+"/");await page.waitForURL(u=>u.pathname==="/login");await shot("04-logout-rejected");passed(step,{cookieRemoved:true,protectedApi:401,protectedPage:"login"});
    step="wrong-password-rejected";
    const wrong=crypto.randomBytes(24).toString("base64url");secrets.push(wrong);
    await formLogin(page,accounts[0].email,wrong,{expected:401});
    assert.equal((await normal.ctx.cookies()).some(c=>c.name===SESSION_COOKIE),false);
    await shot("05-wrong-password");passed(step,{http:401});
    step="disabled-user-rejected";
    await formLogin(page,accounts[2].email,passwords.get(accounts[2].email),{expected:401});
    await shot("06-disabled-user");passed(step,{http:401});
    step="native-post-javascript-disabled";
    const native=await context({javaScriptEnabled:false});page=native.p;
    await formLogin(page,accounts[0].email,passwords.get(accounts[0].email),{native:true,expected:303});
    assert.equal(new URL(page.url()).pathname,"/");
    const nativeCookie=await observeCookie(native.ctx,"javascript-disabled-native-post");
    await shot("07-native-post-no-javascript");
    // Real browser navigation to protected API works without page JavaScript.
    const nativeAccount=await page.goto(BASE+"/api/account");assert.equal(nativeAccount.status(),200);await verifySentSession(nativeAccount,nativeCookie.value);
    const nativeData=JSON.parse(await page.locator("body").innerText());assert.equal(nativeData.email,accounts[0].email);assert.equal(nativeData.enterprise,accounts[0].tenant);
    await shot("08-native-session-identity");passed(step,{http:303,requestFormat:"form-urlencoded",protectedApi:200,javaScriptEnabled:false});
    step="separate-browser-session-no-identity-mixing";
    const other=await context();page=other.p;
    await formLogin(page,accounts[1].email,passwords.get(accounts[1].email));
    const otherCookie=await observeCookie(other.ctx,"second-enterprise");
    await page.getByRole("link",{name:"我的账号",exact:true}).click();await page.getByText(accounts[1].email,{exact:true}).waitFor();
    account=await browserGet(page,"/api/account",otherCookie.value);assert.equal(account.status,200);assert.equal(account.body.role,"sales");assert.equal(account.body.enterprise,accounts[1].tenant);assert.equal(account.body.email,accounts[1].email);
    const stillA=await native.p.goto(BASE+"/api/account");assert.equal(stillA.status(),200);await verifySentSession(stillA,nativeCookie.value);
    assert.equal(JSON.parse(await native.p.locator("body").innerText()).email,accounts[0].email);
    await shot("09-independent-enterprise-session");passed(step,{separateEnterprises:true,independentAuthenticatedContexts:true});
    step="anonymous-session-denied";
    const anonymous=await context();page=anonymous.p;
    await page.goto(BASE+"/");await page.waitForURL(u=>u.pathname==="/login");assert.equal((await browserGet(page,"/api/account")).status,401);
    await shot("10-anonymous-denied");passed(step,{protectedApi:401});
    report.status="PASS";
    report.acceptanceBoundary="Real login and browser-held session validated; no captured-token replay test, no real WeCom/three-tier business acceptance in this round.";
  })().catch(async error=>{
    report.status="FAIL";report.failedStep=step;report.error={name:error.name,message:redact(error.message),stack:redact(error.stack)};
    if(page&&!page.isClosed())await shot("FAIL-"+step).catch(()=>{});
    process.exitCode=1;console.error("P0_BROWSER_FAILURE "+step+" "+report.error.message);
  }).finally(async()=>{
    if(browser)await browser.close();
    if(server&&server.exitCode===null){const stopped=new Promise(r=>server.once("exit",r));server.kill();await stopped;}
    if(serverLog!==undefined)fs.closeSync(serverLog);
    if(identityIds.length)await db.unifiedUser.updateMany({where:{id:{in:identityIds}},data:{enabled:false,authVersion:{increment:1}}});
    if(userIds.length)await db.user.updateMany({where:{id:{in:userIds}},data:{enabled:false}});
    await db.$disconnect();report.temporaryAccountsRetired=true;report.finishedAt=new Date().toISOString();
    fs.writeFileSync(path.join(OUT,"login-results.json"),redact(JSON.stringify(report,null,2)),{flag:"wx"});
    console.log("LOGIN_BROWSER_RESULT "+report.status+" evidence="+path.join(OUT,"login-results.json"));
  });
}
