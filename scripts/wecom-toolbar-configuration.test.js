const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const root = path.resolve(__dirname, "..");

test("builds the four approved toolbar URLs from the configured origin", async () => {
  const moduleUrl = pathToFileURL(path.join(root, "lib/wecom-toolbar-configuration.ts")).href;
  const { buildWecomToolbarConfiguration, currentAppOrigin } = await import(moduleUrl);
  assert.equal(currentAppOrigin({ APP_ORIGIN: "https://example.invalid/base", WECOM_APP_ORIGIN: "https://fallback.invalid" }), "https://example.invalid");
  assert.equal(currentAppOrigin({ WECOM_APP_ORIGIN: "https://fallback.invalid" }), "https://fallback.invalid");
  assert.deepEqual(buildWecomToolbarConfiguration("https://example.invalid/base"), [
    { name: "智能回复", path: "/wecom-sidebar/reply", url: "https://example.invalid/wecom-sidebar/reply" },
    { name: "参谋部", path: "/wecom-sidebar/advisor", url: "https://example.invalid/wecom-sidebar/advisor" },
    { name: "武器库", path: "/wecom-sidebar/arsenal", url: "https://example.invalid/wecom-sidebar/arsenal" },
    { name: "跟进记录", path: "/wecom-sidebar/action-log", url: "https://example.invalid/wecom-sidebar/action-log" }
  ]);
  assert.throws(() => currentAppOrigin({}), /APP_ORIGIN_MISSING/);
  assert.throws(() => buildWecomToolbarConfiguration("javascript:alert(1)"), /APP_ORIGIN_INVALID/);
});

test("keeps the helper manual and exposes every required copy action", () => {
  const component = fs.readFileSync(path.join(root, "components/admin/wecom-toolbar-configuration.tsx"), "utf8");
  const page = fs.readFileSync(path.join(root, "app/admin/wecom-toolbar/page.tsx"), "utf8");
  assert.match(component, /复制全部配置/);
  assert.match(component, /复制名称/);
  assert.match(component, /复制 URL/);
  assert.match(component, /MarketClaw 固有入口会保留/);
  assert.match(component, /客户联系.*聊天工具栏管理.*配置应用页面/s);
  assert.match(page, /currentAppOrigin\(\)/);
  assert.doesNotMatch(component + page, /qyapi|access_token|agent\/set|fetch\(/i);
});
