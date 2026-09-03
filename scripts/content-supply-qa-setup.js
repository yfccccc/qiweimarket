const {PrismaClient}=require("@prisma/client");
const {loadTypescriptModule}=require("./typescript-module-loader");
const path=require("node:path");
const {hashUserPassword}=loadTypescriptModule(path.join(__dirname,"../lib/auth/production-credentials.ts"));
async function main(){
  const url=new URL(process.env.DATABASE_URL||"");
  if(!["127.0.0.1","localhost"].includes(url.hostname)||!/test|acceptance/.test(url.pathname)||!/^qa_cs_http_[a-f0-9]{16}$/.test(url.searchParams.get("schema")||"")) throw new Error("QA_DATABASE_REQUIRED");
  const password=process.env.CONTENT_SUPPLY_QA_PASSWORD||"";
  if(password.length<43) throw new Error("RUNTIME_QA_PASSWORD_REQUIRED");
  const db=new PrismaClient();
  try{
    await db.enterprise.create({data:{id:"qa-http-enterprise",name:"QA 合成联调企业（非生产）"}});
    await db.businessPack.create({data:{id:"qa-http-pack",enterpriseId:"qa-http-enterprise",name:"QA 合成样品检查",enabled:true}});
    await db.user.create({data:{id:"qa-http-admin",enterpriseId:"qa-http-enterprise",name:"QA 测试管理员",email:"qa-admin@example.invalid",role:"admin",passwordHash:await hashUserPassword(password)}});
    await db.customer.create({data:{id:"qa-http-customer",enterpriseId:"qa-http-enterprise",businessPackId:"qa-http-pack",name:"QA 合成客户（非真实）",contact:"QA 合成联系人",stage:"new",coreNeed:"样品检查",obstacle:"规格需要确认",stakeholderRead:"QA 模拟",lastCommunication:"QA 请求样品检查说明",risk:"不得扩大承诺",opportunity:"仅软件测试",nextAction:"人工核对样品规格"}});
    console.log("QA_SETUP_READY");
  }finally{await db.$disconnect();}
}
main().catch(()=>{console.error("QA_SETUP_FAILED");process.exitCode=1;});
