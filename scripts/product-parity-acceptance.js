const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const ui = read("components/battle-console.tsx");
const css = read("app/globals.css");
const gap = read("docs/product/cnas-manual-acceptance-failure-gap-inventory.md");
const wecomContextRoute = read("app/api/channel/wecom-context/route.ts");
const draftRoute = read("app/api/channel/draft/route.ts");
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
  "历史动作和本次闭环"
];
for (const feature of features) assert.ok(ui.includes(feature), `golden parity missing: ${feature}`);
const goldenModules = ["advisor", "analysis", "reply", "arsenal", "followup", "record"];
const goldenModulePositions = goldenModules.map(moduleName => {
  const marker = `data-module="${moduleName}"`;
  const positions = [...ui.matchAll(new RegExp(marker, "g"))].map(match => match.index);
  assert.equal(positions.length, 1, `expected exactly one golden module marker: ${moduleName}`);
  return positions[0];
});
for (let index = 1; index < goldenModulePositions.length; index += 1) {
  assert.ok(
    goldenModulePositions[index - 1] < goldenModulePositions[index],
    `golden module order mismatch: ${goldenModules[index - 1]} before ${goldenModules[index]}`
  );
}
assert.ok(
  ui.includes("[createReplyContextKey(contextBase, replyMode)]: manualReply")
    && ui.includes("replyDrafts[createReplyContextKey(contextBase, mode)]"),
  "reply edit state must be saved and restored within the active customer/message/revision context before switching modes"
);
assert.ok(ui.includes("selectedMaterialIds") && ui.includes("toggleMaterial"), "material send record selection missing");
assert.ok(ui.includes("setSelectedMaterialIds([])"), "recommended materials must not be auto-recorded as used");
assert.ok(ui.includes("const selected = selectedMaterialIds;"), "record save must persist only explicitly selected materials");
assert.ok(ui.includes("已记录使用资料") && !ui.includes("已使用/发送资料"), "Action Log must not claim that linked materials were automatically sent");
assert.ok(ui.includes("followUpStatus") && ui.includes("followUpAt"), "follow-up time/status workflow missing");
assert.ok(ui.includes("saveRecord") && ui.includes("finalReply: manualReply"), "manual edited reply is not persisted");
assert.ok(ui.includes("customer-context-identity") && ui.includes("aria-current={pathname"), "focused module navigation must expose current customer and current page");
assert.ok(ui.includes("客户后续结果待跟进确认") && !ui.includes("if (record.analysis?.customerState) return record.analysis.customerState"), "Action Log must not present AI analysis as a confirmed customer result");
assert.ok(css.includes("width: min(100%, 480px)"));
assert.ok(css.includes(".wecom-workbench"));
assert.ok(css.includes(".web-workbench"));
assert.ok(css.includes("position: sticky") && css.includes(".customer-pin"), "current customer sticky visibility missing");
assert.ok(gap.includes("manualAcceptancePassed=false") && gap.includes("gapCount=44"), "manual acceptance downgrade gap inventory missing");
assert.ok(
  wecomContextRoute.includes("automaticSendEnabled: false")
    && draftRoute.includes("automaticSendEnabled: false")
    && draftRoute.includes("remoteCallMade: false"),
  "enterprise WeChat context and draft routes must keep automatic sending disabled"
);
console.log(JSON.stringify({
  previousAutomatedPassDowngraded:"PASS",
  productGapInventory:"PASS",
  goldenInformationArchitecture:"PASS",
  replyEditStatePreserved:"PASS",
  materialFollowupBattleLoop:"PASS",
  focusedNavigationContextVisible:"PASS",
  actionLogFactBoundary:"PASS",
  explicitMaterialUseConfirmation:"PASS",
  webDesktopLayout:"PASS",
  wecom480Layout:"PASS",
  automaticCustomerSendDisabled:"PASS",
  productParityClaim:"READY_FOR_MANUAL_PRODUCT_ACCEPTANCE"
}, null, 2));
