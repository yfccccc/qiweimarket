// Runs the real app parser and reply component against local Zone replay output.
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const harness = fs.readFileSync(path.join(__dirname, "datazone-pilot-integration.cjs"), "utf8");
const setup = harness.slice(0, harness.indexOf("const previous="));
const panel = harness.slice(harness.indexOf("let cursor=0;"), harness.indexOf("const rendered=[];"));
const replay = new Module("datazone-sample-replay");
replay.filename = __filename;
replay.paths = module.paths;
replay._compile(setup + String.raw`
const [phase, programPath] = process.argv.slice(2);
const directory = path.join(repo, "docs/acceptance/2026-11-18-datazone-sample-replay");
const response = JSON.parse(fs.readFileSync(path.join(directory, "wecom-debug-response.json"), "utf8"));
const normalizedText = "测试款 A 型护墙板可选哑光和半哑光。企业可提供对应表面效果的小样。";
const contentHash = sha(normalizedText);
assert.equal(contentHash, response.reply_options[0].source_refs[0].content_hash);
const row = {id:"demo-panel-a",enterpriseId:"synthetic_enterprise",normalizedText,contentHash};
const normal = structuredClone(response);
normal.reply_options[1].text = "可以先看看哑光小样，对比实际表面效果，再判断这款是不是您想要的。";
normal.reply_options[2].text = "如果您想先看哑光小样，我先核实怎么获取，确认后再告诉您。";
normal.next_action = "先核实哑光小样的获取方式";
const cases = {reported: response, normal};
if (phase === "prepare") {
  fs.writeFileSync(path.join(directory,"replay-cases.json"), JSON.stringify({
    cases, documents:[{source_id:row.id,content_hash:contentHash,text:normalizedText}]
  }, null, 2) + "\n");
  process.exit(0);
}
const wires = JSON.parse(fs.readFileSync(programPath,"utf8").replace(/^\uFEFF/,""));
function renderSales(application) {
` + panel + String.raw`
  const displayed = Object.keys(application.customerReply).map((_, i) => {
    let tree = render();
    tree.filter(node => node.type === "button" && node.props["aria-pressed"] !== undefined)[i].props.onClick();
    tree = render();
    const draft = tree.find(node => node.props.id === "reply-draft");
    return {level:response.reply_options[i].level,text:draft.props.value,editable:!draft.props.disabled};
  });
  return {displayed, visibleNextAction:render().find(node => node.props["data-testid"] === "pilot-next-action")?.props.children ?? null};
}
const results = {};
for (const [name, wire] of Object.entries(wires)) {
  const app = publish(wire.analysis,[row]);
  const {displayed, visibleNextAction} = renderSales(app);
  const combined = displayed.map(item => item.text).join(" ");
  const checks = {
    threeTiers: displayed.every(item => item.text && item.editable),
    matteAndSample: /哑光/.test(combined) && /小样/.test(combined),
    unsupportedRemoved: !/划痕|视觉柔和|适合居家|低反光|各寄一份/.test(combined),
    actionCorrect: app.analysis.nextAction === "先核实哑光小样的获取方式",
    twoFields: Object.values(app.optionCitations).every(refs => refs.length && refs.every(ref => Object.keys(ref).sort().join(",") === "content_hash,source_id")),
  };
  if (phase !== "baseline") checks.actionVisible = visibleNextAction === app.analysis.nextAction;
  results[name] = {checks, displayed, nextAction:app.analysis.nextAction, visibleNextAction, pass:Object.values(checks).every(Boolean)};
}
const report = {phase, fixture:"user-provided Tencent debug JSON", results};
fs.writeFileSync(path.join(directory,phase+"-sales.json"),JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify(report));
assert.equal(results.reported.pass,phase !== "baseline");
assert.equal(results.normal.pass,true);
`, __filename);
