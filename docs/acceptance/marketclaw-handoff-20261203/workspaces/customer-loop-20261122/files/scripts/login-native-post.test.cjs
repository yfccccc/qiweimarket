const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {loadTypescriptModule:load}=require('./typescript-module-loader');
const root=path.resolve(__dirname,'..');
process.env.AUTH_MODE='required';
process.env.MARKETCLAW_SESSION_SECRET='synthetic-pr118-only-session-secret-000000000000';
const password='Synthetic-only-PR118-password!';
let identity,reads=0;
const prisma={
 unifiedUser:{findUnique:async({where})=>{reads++;return where.email===identity.email?identity:null;},update:async()=>({})},
 user:{findUnique:async()=>null},platformAdmin:{findUnique:async()=>null},
 accountAuditEvent:{create:async()=>({})},$transaction:async promises=>Promise.all(promises)
};
const overrides={'@/lib/prisma':{prisma}};
const credentials=load(path.join(root,'lib/auth/production-credentials.ts'),overrides);
const session=load(path.join(root,'lib/auth/session.ts'),overrides);
const route=load(path.join(root,'app/api/auth/login/route.ts'),overrides);
const logout=load(path.join(root,'app/api/auth/logout/route.ts'),overrides);
test.before(async()=>{const passwordHash=await credentials.hashUserPassword(password);identity={id:'synthetic-id',email:'pr118@example.invalid',enabled:true,authVersion:7,passwordHash,mustChangePassword:false,platformAdministrators:[],enterpriseMemberships:[{id:'member',enterpriseId:'tenant',role:'sales',enabled:true,passwordHash,enterprise:{enterpriseStatus:'active'}}]};});
function request(body,type='application/json',origin='http://localhost:3214'){return new Request('http://localhost:3214/api/auth/login',{method:'POST',headers:{'Content-Type':type,host:'localhost:3214',origin},body:typeof body==='string'?body:JSON.stringify(body)});}
function form(p=password,extra={}){return new URLSearchParams({email:identity.email,password:p,...extra}).toString();}
function token(response){return response.cookies.get(session.MARKETCLAW_SESSION_COOKIE)?.value;}
test('JSON authenticates with actual password verification and signed session',async()=>{const r=await route.POST(request({email:identity.email,password}));assert.equal(r.status,200);assert.equal((await r.json()).authenticated,true);const claims=await session.verifyMarketClawSession(token(r));assert.equal(claims.email,identity.email);assert.equal(claims.authVersion,7);});
test('native form authenticates and uses 303 without reflecting password',async()=>{const r=await route.POST(request(form(),'application/x-www-form-urlencoded'));assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/');assert.equal((await session.verifyMarketClawSession(token(r))).email,identity.email);assert.match(r.headers.get('set-cookie'),/HttpOnly/i);assert.equal(r.headers.get('cache-control'),'no-store, max-age=0');});
test('native wrong password never signs a session',async()=>{const r=await route.POST(request(form('incorrect'),'application/x-www-form-urlencoded'));assert.equal(r.status,401);assert.equal(token(r),undefined);});
test('cross-origin form is denied before database and password access',async()=>{const before=reads;const r=await route.POST(request(form(),'application/x-www-form-urlencoded','https://attacker.invalid'));assert.equal(r.status,403);assert.equal(reads,before);assert.equal(token(r),undefined);});
test('duplicate form fields and unsupported encoding are rejected',async()=>{for(const r of [await route.POST(request(form()+'&password=second','application/x-www-form-urlencoded')),await route.POST(request(form(),'text/plain'))]){assert.equal(r.status,400);assert.equal(token(r),undefined);}});
test('oversized streamed body is rejected',async()=>{const r=await route.POST(request('x'.repeat(8193),'application/x-www-form-urlencoded'));assert.equal(r.status,400);assert.equal(token(r),undefined);});
test('sales cannot select an administrative or external destination',async()=>{for(const redirect of ['/admin','//attacker.invalid']){const r=await route.POST(request(form(password,{redirect}),'application/x-www-form-urlencoded'));assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/');}});
test('disabled enterprise blocks native and JSON login',async()=>{identity.enterpriseMemberships[0].enterprise.enterpriseStatus='disabled';try{for(const req of [request(form(),'application/x-www-form-urlencoded'),request({email:identity.email,password})]){const r=await route.POST(req);assert.equal(r.status,401);assert.equal(token(r),undefined);}}finally{identity.enterpriseMemberships[0].enterprise.enterpriseStatus='active';}});
test('logout expires the same session cookie',async()=>{const r=await logout.POST();assert.equal(token(r),'');assert.match(r.headers.get('set-cookie'),/Max-Age=0/i);});

