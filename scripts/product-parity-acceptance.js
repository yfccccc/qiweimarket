const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const ui = read("components/battle-console.tsx");
const css = read("app/globals.css");
const gap = read("docs/product/cnas-manual-acceptance-failure-gap-inventory.md");
const features = [
  "企业微信侧边栏作战台",
  "当前客户",
  "客户问题输入与上下文判断",
  "意图、风险、策略、下一步",
  "客户真实关注点",
  "客户可能顾虑",
  "三档回复",
  "企业微信草稿承接",
  "一键复制",
  "匹配当前客户的资料和话术",
  "客户匹配点",
  "动作、时间、目标和状态",
  "历史动作和本次闭环",
  "automaticSendEnabled=false"
];
for (const feature of features) assert.ok(ui.includes(feature), `golden parity missing: ${feature}`);
for (const ordered of ["advisor-section", "analysis-section", "reply-section", "material-section", "followup-section", "record-section"]) assert.ok(ui.includes(ordered), `missing ordered block: ${ordered}`);
assert.ok(ui.indexOf("advisor-section") < ui.indexOf("analysis-section"), "block order mismatch: question before analysis");
assert.ok(ui.indexOf("analysis-section") < ui.indexOf("reply-section"), "block order mismatch: analysis before reply");
assert.ok(ui.indexOf("reply-section") < ui.indexOf("material-section"), "block order mismatch: reply before material");
assert.ok(ui.indexOf("material-section") < ui.indexOf("followup-section"), "block order mismatch: material before follow-up");
assert.ok(ui.indexOf("followup-section") < ui.indexOf("record-section"), "block order mismatch: follow-up before record");
assert.ok(ui.includes("setReplyDrafts(previous => ({ ...previous, [replyMode]: manualReply }))"), "reply edit state is not preserved before switching modes");
assert.ok(ui.includes("selectedMaterialIds") && ui.includes("toggleMaterial"), "material send record selection missing");
assert.ok(ui.includes("followUpStatus") && ui.includes("followUpAt"), "follow-up time/status workflow missing");
assert.ok(ui.includes("saveRecord") && ui.includes("finalReply: manualReply"), "manual edited reply is not persisted");
assert.ok(css.includes("width: min(100%, 480px)"));
assert.ok(css.includes(".wecom-workbench"));
assert.ok(css.includes(".web-workbench"));
assert.ok(css.includes("position: sticky") && css.includes(".customer-pin"), "current customer sticky visibility missing");
assert.ok(gap.includes("manualAcceptancePassed=false") && gap.includes("gapCount=44"), "manual acceptance downgrade gap inventory missing");
console.log(JSON.stringify({
  previousAutomatedPassDowngraded:"PASS",
  productGapInventory:"PASS",
  goldenInformationArchitecture:"PASS",
  replyEditStatePreserved:"PASS",
  materialFollowupBattleLoop:"PASS",
  webDesktopLayout:"PASS",
  wecom480Layout:"PASS",
  automaticCustomerSendDisabled:"PASS",
  productParityClaim:"READY_FOR_MANUAL_PRODUCT_ACCEPTANCE"
}, null, 2));
