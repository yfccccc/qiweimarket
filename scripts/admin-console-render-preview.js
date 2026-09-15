const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const assert = require("node:assert/strict");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const root = path.resolve(__dirname, "..");
const output = path.join(root, "docs/acceptance/admin-console-v112-preview");
fs.mkdirSync(output, { recursive: true });
const fixture = {
  enterprise: { name: "原配精材" },
  businessPack: { name: "原配精材基础资料", enabled: true, lifecycle: null },
  knowledgeSummary: { count: 1, updatedAt: "2026-09-15T00:00:00Z" },
  members: [{ id: "preview-admin", name: "企业管理员", email: "admin@preview.local", role: "admin", enabled: true }, { id: "preview-sales", name: "销售成员", email: "sales@preview.local", role: "sales", enabled: true }],
  arsenal: [{ id: "preview-arsenal", title: "原木板材产品介绍", status: "published" }],
  phrases: [{ id: "preview-phrase", title: "客户首次咨询", enabled: true }],
  stages: [{ id: "preview-stage", label: "需求确认", enabled: true }],
  actions: [{ id: "preview-action", label: "发送产品资料", enabled: true }],
  knowledgeMvpEnabled: true,
  aiStatus: { healthy: true, model: "synthetic-only", checkedAt: "2026-09-15T00:00:00Z" }
};
const knowledgeItems = [{ id: "preview-knowledge", name: "原配精材工艺介绍", type: "text", lifecycle: "imported", fileSizeBytes: 256, createdAt: "2026-09-15T00:00:00Z" }];
const routes = [
  ["/admin", "app/admin/page.tsx", "index.html", "企业概览"],
  ["/admin/members", "app/admin/members/page.tsx", "members.html", "企业成员"],
  ["/admin/knowledge", "app/admin/knowledge/page.tsx", "knowledge.html", "企业知识库"],
  ["/admin/materials", "app/admin/materials/page.tsx", "materials.html", "销售资料"],
  ["/admin/materials", "app/admin/materials/page.tsx", "phrases.html", "销售资料", "phrase"],
  ["/admin/materials", "app/admin/materials/page.tsx", "stages.html", "销售资料", "stage"],
  ["/admin/materials", "app/admin/materials/page.tsx", "actions.html", "销售资料", "action"]
];
function renderer(route, variant, data = fixture) {
  const cache = new Map();
  function load(relative) {
    const full = path.join(root, relative);
    if (cache.has(full)) return cache.get(full).exports;
    const mod = new Module(full, module);
    mod.filename = full; mod.paths = Module._nodeModulePaths(path.dirname(full));
    cache.set(full, mod);
    let seeds = [];
    if (relative === "components/admin/admin-shell.tsx") seeds = [data, ""];
    if (relative === "components/admin-knowledge-panel.tsx") seeds = [knowledgeItems, "", "", null, false, false, "", ""];
    if (relative === "app/admin/materials/page.tsx") seeds = [variant || "arsenal"];
    let stateIndex = 0;
    const localReact = { ...React, useState: initial => React.useState(stateIndex < seeds.length ? seeds[stateIndex++] : initial) };
    mod.require = request => {
      if (request === "react") return localReact;
      if (request === "next/navigation") return { usePathname: () => route };
      if (request === "next/link") return { __esModule: true, default: ({ children, ...props }) => React.createElement("a", props, children) };
      if (request.startsWith("@/")) {
        const base = request.slice(2);
        const resolved = [base + ".tsx", base + ".ts"].find(file => fs.existsSync(path.join(root, file)));
        if (!resolved) throw new Error("Unresolved " + request);
        return load(resolved);
      }
      return require(request);
    };
    const source = fs.readFileSync(full, "utf8");
    mod._compile(ts.transpileModule(source, { fileName: full, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, full);
    return mod.exports;
  }
  const Shell = load("components/admin/admin-shell.tsx").AdminShell;
  return relative => renderToStaticMarkup(React.createElement(Shell, null, React.createElement(load(relative).default)));
}
const css = fs.readFileSync(path.join(root, "app/globals.css"), "utf8") + "\n" + fs.readFileSync(path.join(root, "app/admin/admin.css"), "utf8");
const hrefs = { "/admin": "index.html", "/admin/members": "members.html", "/admin/knowledge": "knowledge.html", "/admin/materials": "materials.html", "/": "#preview-note" };
const results = [];
for (const [route, file, filename, title, variant] of routes) {
  let html = renderer(route, variant)(file);
  assert.match(html, new RegExp("<h1>" + title + "</h1>"));
  assert.match(html, /原配精材基础资料/);
  assert.match(html, /状态：正式启用/);
  assert.match(html, new RegExp('href="' + route + '" aria-current="page"'));
  assert.equal(html.includes("enterpriseId"), false);
  if (route === "/admin") assert.equal(html.includes("<input"), false);
  if (route === "/admin/members") { assert.match(html, /企业管理员/); assert.match(html, /销售成员/); assert.equal(html.includes("绑定企微员工"), false); }
  if (route === "/admin/knowledge") { assert.match(html, /原配精材工艺介绍/); assert.match(html, /文本 \/ TXT/); assert.match(html, /已导入/); assert.equal(/<button[^>]*>删除/.test(html), false); }
  html = html.replace(/href="([^"]+)"/g, (match, href) => (hrefs[href.split("#")[0]] ? 'href="' + hrefs[href.split("#")[0]] + (href.includes("#") ? "#" + href.split("#")[1] : "") + '"' : match));
  const materialLinks = route === "/admin/materials" ? '<div class="preview-note">查看模块：<a href="materials.html">武器库资料</a> · <a href="phrases.html">基础话术</a> · <a href="stages.html">客户阶段</a> · <a href="actions.html">下一步动作</a></div>' : "";
  const doc = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + ' · 独立界面预览</title><style>' + css + '\n.preview-note{padding:12px 24px;background:#fff5dc;color:#684b12;font-size:13px;line-height:1.6}.preview-note a{color:#0057b8}</style></head><body><div id="preview-note" class="preview-note">v1.1.2 独立静态预览 · 使用实际页面组件与合成示例数据 · 不连接生产，不可提交表单。左侧导航可切换页面；真实交互与人工视觉验收待完成。</div>' + materialLinks + html + '<script>document.querySelectorAll("form").forEach(f=>f.addEventListener("submit",e=>e.preventDefault()));document.querySelectorAll("button,input,select,textarea").forEach(e=>e.disabled=true);</script></body></html>';
  fs.writeFileSync(path.join(output, filename), doc);
  results.push({ route, variant: variant || null, render: "PASS" });
}
const foreign = { ...fixture, enterprise: { name: "另一家企业" }, businessPack: { name: "另一家资料", enabled: true, lifecycle: null } };
const foreignHtml = renderer("/admin", null, foreign)("app/admin/page.tsx");
assert.match(foreignHtml, /另一家企业/); assert.equal(foreignHtml.includes("原配精材"), false);
const disabledHtml = renderer("/admin/knowledge", null, { ...fixture, knowledgeMvpEnabled: false })("app/admin/knowledge/page.tsx");
assert.match(disabledHtml, /企业知识库尚未启用/); assert.equal(disabledHtml.includes('type="file"'), false);
const result = { status: "PASS", method: "actual React components rendered with synthetic context; no browser or database", pages: results, foreignIdentityRender: "PASS", featureDisabledRender: "PASS", visualAcceptance: "NOT_RUN_BROWSER_CONNECTION_FAILED", output };
fs.writeFileSync(path.join(output, "render-results.json"), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
