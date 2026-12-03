const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const evidence=JSON.parse(fs.readFileSync(path.join(__dirname,'../docs/acceptance/pr118-review-20261128/load-baseline.json'),'utf8'));
test('P0 idle polling must not repeat external contact validation or DataZone sync without notifications',()=>{
 const row=evidence.results.find(r=>r.clients===100&&r.mode==='idle');
 assert.ok(row);
 assert.equal(row.contactChecks,0,'100 idle sessions performed '+row.contactChecks+' external contact checks per virtual minute');
 assert.equal(row.knowledge,0);
});
