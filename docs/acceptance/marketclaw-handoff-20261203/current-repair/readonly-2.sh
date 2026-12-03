(
set -euo pipefail
test "$(hostname)" = ecs-197424
set -- $(docker ps -q --no-trunc --filter 'name=^/marketclaw.*-app-1$')
test "$#" = 1
docker logs --since 96h --tail 20000 "$1" 2>&1 | node -e '
let s="";process.stdin.on("data",x=>s+=x).on("end",()=>{
const p={event:"WECOM_(OAUTH_(CALLBACK_(RECEIVED|FAILED|REJECTED)|CODE_RECEIVED|STARTED|START_FAILED)|IDENTITY_RESOLVED)",at:"[0-9TZ:.+-]{20,30}",errorType:"WecomProviderError|Error|TypeError|UnknownError",errorCode:"WECOM_-?[0-9]{1,7}|HTTP_[1-5][0-9]{2}|INVALID_RESPONSE|SUITE_(TICKET_(MISSING|EXPIRED)|TOKEN_MISSING)|EMPLOYEE_IDENTITY_INCOMPLETE|UNCLASSIFIED",operation:"suite_access_token|oauth_employee_identity|unknown"};
let n=0;for(const l of s.split("\n")){try{const d=JSON.parse(l);if(d?.scope!=="wecom_oauth")continue;const o={};for(const k in p)if(typeof d[k]==="string"&&new RegExp("^(?:"+p[k]+")$").test(d[k]))o[k]=d[k];for(const k of ["httpStatus","providerErrorCode"])if(Number.isSafeInteger(d[k])&&Math.abs(d[k])<1e7)o[k]=d[k];console.log(JSON.stringify(o));n++}catch{}}
console.log("OAUTH_EVENTS="+n)})'
)
