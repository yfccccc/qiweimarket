const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const port = process.env.BROWSER_ACCEPTANCE_PORT || "3215";
const baseUrl = `http://127.0.0.1:${port}`;
const artifactDir = path.join(root, "acceptance-artifacts");
const expectedCustomers = {
  "canary-c1": {
    businessPackId: "bp-sales-sample",
    name: "匿名客户一"
  },
  "lead-001": {
    businessPackId: "bp-cnas-sample",
    name: "苏州衡准医疗器械检测中心",
    analysisMarker: "已有 CMA，评估部分检测项目推进 CNAS 的启动条件",
    replyRecipient: "张总",
    forbiddenRecipientSuffix: "质量负责人"
  },
  "lead-002": {
    businessPackId: "bp-cnas-sample",
    name: "测试客户B｜杭州恒准实验室",
    analysisMarker: "验证材料品质稳定性，避免批次色差并提高交付稳定性",
    replyRecipient: "李经理",
    forbiddenRecipientSuffix: "采购与品质负责人"
  },
  "sales-lead-001": {
    businessPackId: "bp-sales-sample",
    name: "测试客户A｜苏州森合家居",
    analysisMarker: "比较自备料与供料方案的整单成本，并确认急单最快交期",
    replyRecipient: "周经理",
    forbiddenRecipientSuffix: "采购负责人",
    intents: ["price_objection", "self_supply_comparison", "urgency", "delivery_question"]
  },
  "sales-lead-002": {
    businessPackId: "bp-sales-sample",
    name: "测试客户B｜杭州木色家居",
    analysisMarker: "确认品质稳定、批次色差可控并获得稳定交付",
    replyRecipient: "李经理",
    forbiddenRecipientSuffix: "品质与采购负责人",
    intents: ["quality_concern", "color_consistency", "stability_concern", "trust_concern"]
  }
};

const forbiddenSalesTerms = ["CNAS", "CMA", "检测", "认证", "实验室", "资质", "能力范围", "评审", "校准", "拿证"];
const expectedAnalysisFailurePages = new WeakSet();

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function startApp() {
  const next = path.join(root, "node_modules", "next", "dist", "bin", "next");
  const child = spawn(process.execPath, [next, "dev", "--turbo", "-H", "127.0.0.1", "-p", port], {
    cwd: root,
    env: { ...process.env, AUTH_MODE: "test", MARKETCLAW_NEXT_DIST_DIR: ".next-browser-acceptance" },
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.output = "";
  child.stdout.on("data", chunk => { child.output += chunk.toString(); });
  child.stderr.on("data", chunk => { child.output += chunk.toString(); });
  return child;
}

async function stopApp(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { encoding: "utf8", timeout: 10000 });
  else child.kill("SIGTERM");
  await Promise.race([
    new Promise(resolve => child.once("exit", resolve)),
    delay(3000)
  ]);
  child.stdout?.destroy();
  child.stderr?.destroy();
}

async function waitForApp(child) {
  let last = "NO_RESPONSE";
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (child.exitCode !== null) throw new Error(`app exited: ${child.exitCode}\n${child.output}`);
    try {
      const response = await fetch(baseUrl);
      last = `${response.status}`;
      if (response.ok) return;
    } catch (error) {
      last = error instanceof Error ? error.message : "FETCH_FAILED";
    }
    await delay(500);
  }
  throw new Error(`app not ready: ${last}\n${child.output}`);
}

async function expectVisible(page, text) {
  const locator = page.getByText(text, { exact: false }).first();
  await locator.waitFor({ state: "visible", timeout: 15000 });
}

async function expectCustomerContext(page, customerId) {
  const expected = expectedCustomers[customerId];
  if (!expected) throw new Error(`missing expected customer fixture: ${customerId}`);
  const customerContextNav = page.locator("nav.customer-context-nav");
  await customerContextNav.waitFor({ state: "visible", timeout: 15000 });
  const renderedCustomerId = await customerContextNav.getAttribute("data-current-customer-id");
  if (renderedCustomerId !== customerId) throw new Error(`rendered customer context mismatch: expected ${customerId}, received ${renderedCustomerId}`);
  const navIdentity = page.locator(".workbench-customer-bar .customer-context-identity").first();
  if (await navIdentity.count()) {
    const identityText = await navIdentity.innerText();
    if (!identityText.includes(expected.name)) throw new Error(`visible customer identity mismatch for ${customerId}`);
    if (identityText.includes(customerId)) throw new Error(`visible customer identity leaked internal id ${customerId}`);
  } else {
    const customerSummary = page.getByTestId("current-customer-pin");
    await customerSummary.waitFor({ state: "attached", timeout: 15000 });
    if (await customerSummary.getAttribute("data-current-customer-id") !== customerId) throw new Error(`Advisor customer summary id mismatch for ${customerId}`);
    if (!(await customerSummary.innerText()).includes(expected.name)) throw new Error(`Advisor customer summary name mismatch for ${customerId}`);
  }
  if (await customerContextNav.locator('a[aria-current="page"]').count() !== 1) throw new Error(`focused module navigation must expose exactly one current page for ${customerId}`);
  const urlCustomerId = new URL(page.url()).searchParams.get("customerId");
  if (urlCustomerId !== customerId) throw new Error(`URL customer context mismatch: expected ${customerId}, received ${urlCustomerId}`);
  const urlBusinessPackId = new URL(page.url()).searchParams.get("businessPackId");
  if (urlBusinessPackId && urlBusinessPackId !== expected.businessPackId) throw new Error(`URL BusinessPack context mismatch: expected ${expected.businessPackId}, received ${urlBusinessPackId}`);
  const customerSelect = page.getByLabel("切换客户").first();
  if (await customerSelect.count()) {
    const selectedCustomerId = await customerSelect.inputValue();
    if (selectedCustomerId !== customerId) throw new Error(`selected customer mismatch: expected ${customerId}, received ${selectedCustomerId}`);
    await expectVisible(page, expected.name);
  }
}

async function expectResolvedContextConsistency(page, businessPackId) {
  const currentUrl = new URL(page.url());
  const customerId = currentUrl.searchParams.get("customerId");
  if (!customerId) throw new Error(`canonical URL is missing customerId: ${currentUrl}`);
  if (currentUrl.searchParams.get("businessPackId") !== businessPackId) throw new Error(`canonical URL BusinessPack mismatch: ${currentUrl}`);
  const customerContextNav = page.locator("nav.customer-context-nav");
  await customerContextNav.waitFor({ state: "visible", timeout: 15000 });
  if (await customerContextNav.getAttribute("data-current-customer-id") !== customerId) throw new Error(`URL/UI customer mismatch after canonical resolution: ${currentUrl}`);
  const productShell = page.locator("main.shell").first();
  if (await productShell.getAttribute("data-business-pack-id") !== businessPackId) throw new Error(`URL/UI BusinessPack mismatch after canonical resolution: ${currentUrl}`);
  const customerSelect = page.getByLabel("切换客户").first();
  if (await customerSelect.count() && await customerSelect.inputValue() !== customerId) throw new Error(`URL/select customer mismatch after canonical resolution: ${currentUrl}`);
  return customerId;
}

async function generateAndVerifyAdvisorAnalysis(page, customerId, communication, analysisRequests) {
  const expected = expectedCustomers[customerId];
  await page.reload({ waitUntil: "domcontentloaded" });
  await expectCustomerContext(page, customerId);
  const requestCount = analysisRequests.length;
  await page.getByLabel("客户问题或沟通内容").fill(communication);
  const generateButton = page.getByRole("button", { name: "生成客户判断和推荐回复", exact: true });
  await generateButton.waitFor({ state: "visible", timeout: 15000 });
  if (await generateButton.isDisabled()) throw new Error(`analysis button unexpectedly disabled for ${customerId}`);
  const responsePromise = page.waitForResponse(response => response.url().endsWith("/api/battle/analyze") && response.request().method() === "POST");
  await generateButton.click();
  let response;
  try {
    response = await responsePromise;
  } catch (error) {
    const notices = await page.locator(".state-message").allInnerTexts();
    throw new Error(`analysis request was not issued for ${customerId}; notices=${JSON.stringify(notices)}`, { cause: error });
  }
  if (!response.ok()) throw new Error(`analysis request failed for ${customerId}: ${response.status()}`);
  const payload = await response.json();
  await expectAdvisorLifecycle(page, "success");
  const requests = analysisRequests.slice(requestCount);
  if (requests.length !== 1) throw new Error(`expected one analysis request for ${customerId}, received ${requests.length}`);
  if (requests[0].customerId !== customerId) throw new Error(`analysis request customer mismatch: expected ${customerId}, received ${requests[0].customerId}`);
  if (requests[0].businessPackId !== expected.businessPackId) throw new Error(`analysis request BusinessPack mismatch: expected ${expected.businessPackId}, received ${requests[0].businessPackId}`);
  if (payload.analysis?.grounding?.customerId !== customerId || payload.analysis?.grounding?.businessPackId !== expected.businessPackId) throw new Error(`analysis grounding mismatch for ${customerId}`);
  if (payload.analysis?.summary?.trim() !== communication.trim()) throw new Error(`analysis message identity mismatch for ${customerId}`);
  const renderedAnalysis = await page.locator(".advisor-focus-judgement").innerText();
  if (!renderedAnalysis.includes(expected.analysisMarker)) throw new Error(`analysis data source mismatch for ${customerId}`);
  const renderedReply = await page.getByLabel("人工编辑回复").inputValue();
  if (!renderedReply.includes(expected.replyRecipient)) throw new Error(`analysis reply customer mismatch for ${customerId}`);
  if (expected.forbiddenRecipientSuffix && renderedReply.includes(expected.forbiddenRecipientSuffix)) throw new Error(`analysis reply leaked role suffix for ${customerId}`);
  const replySection = page.locator(".advisor-focus-reply");
  if (await replySection.getAttribute("data-reply-context-valid") !== "true") throw new Error(`reply context was not valid for ${customerId}`);
  const replyContextKey = await replySection.getAttribute("data-reply-context-key");
  if (!replyContextKey?.includes(`${expected.businessPackId}:${customerId}:`) || !replyContextKey.endsWith(":standard")) throw new Error(`reply context key mismatch for ${customerId}: ${replyContextKey}`);
  if (expected.intents) {
    for (const intent of expected.intents) if (!payload.analysis.detectedIntents.includes(intent)) throw new Error(`${customerId} missed intent ${intent}`);
    for (const term of forbiddenSalesTerms) if (JSON.stringify(payload.analysis).includes(term)) throw new Error(`${customerId} leaked Sales-forbidden term ${term}`);
  }
  if (await page.locator(".advisor-focus-material button").filter({ hasText: "已加入本次记录" }).count()) throw new Error(`recommended materials were auto-recorded as used for ${customerId}`);
}

async function expectAdvisorLifecycle(page, state) {
  const lifecycle = page.getByTestId("advisor-generation-state");
  await lifecycle.waitFor({ state: "visible", timeout: 15000 });
  const deadline = Date.now() + 15000;
  let actual = await lifecycle.getAttribute("data-state");
  while (actual !== state && Date.now() < deadline) {
    await delay(20);
    actual = await lifecycle.getAttribute("data-state");
  }
  if (actual !== state) throw new Error(`Advisor generation lifecycle mismatch: expected ${state}, received ${actual}`);
}

async function verifyAdvisorGenerationLifecycle(page, analysisRequests) {
  const customerId = "sales-lead-001";
  const businessPackId = "bp-sales-sample";
  const messages = ["我担心品质不稳定。", "交期靠谱吗？", "老板还没定。"];
  const input = page.getByLabel("客户问题或沟通内容");
  const button = page.locator("button.primary-action");

  for (const message of messages) {
    const requestCount = analysisRequests.length;
    await input.fill(message);
    await expectAdvisorLifecycle(page, "dirty");
    await expectVisible(page, "新内容尚未生成");
    if (analysisRequests.length !== requestCount) throw new Error("editing Advisor input triggered analysis before submission");
    if (!await button.isEnabled()) throw new Error("Advisor generation button was disabled in DIRTY state");
    if (await page.getByText("正在分析当前客户信息", { exact: false }).count()) throw new Error("DIRTY state was presented as LOADING");
    if (await page.locator(".advisor-focus-judgement article").count()) throw new Error("DIRTY state retained an old AI judgement");
    if (await page.getByLabel("人工编辑回复").inputValue()) throw new Error("DIRTY state retained an old recommended reply");

    let releaseRequest;
    let markRequestStarted;
    const requestGate = new Promise(resolve => { releaseRequest = resolve; });
    const requestStarted = new Promise(resolve => { markRequestStarted = resolve; });
    await page.route("**/api/battle/analyze", async route => {
      const body = route.request().postDataJSON();
      if (body.communication !== message) {
        await route.continue();
        return;
      }
      markRequestStarted();
      await requestGate;
      await route.continue();
    });

    const responsePromise = page.waitForResponse(response => response.url().endsWith("/api/battle/analyze") && response.request().postDataJSON()?.communication === message);
    await button.click({ noWaitAfter: true });
    await requestStarted;
    try {
      await expectAdvisorLifecycle(page, "loading");
      await expectVisible(page, "正在核对客户信息并生成回复");
      if (await button.isEnabled()) throw new Error("Advisor generation button remained enabled in LOADING state");
      if ((await button.innerText()).trim() !== "正在生成……") throw new Error("Advisor generation button did not expose LOADING feedback");
      if (analysisRequests.length !== requestCount + 1) throw new Error("Advisor LOADING state did not correspond to exactly one request");
    } finally {
      releaseRequest();
    }

    const response = await responsePromise;
    const payload = await response.json();
    if (!response.ok()) throw new Error(`Advisor lifecycle request failed: ${response.status()}`);
    await expectAdvisorLifecycle(page, "success");
    await expectVisible(page, "客户判断已完成，并生成了回复和推荐资料");
    if (!await button.isEnabled()) throw new Error("Advisor generation button did not recover after SUCCESS");
    if (payload.analysis?.summary !== message) throw new Error("Advisor SUCCESS applied a response for another message");
    if (payload.analysis?.grounding?.customerId !== customerId || payload.analysis?.grounding?.businessPackId !== businessPackId) throw new Error("Advisor SUCCESS applied a response for another customer context");
    if (!await page.getByLabel("人工编辑回复").inputValue()) throw new Error("Advisor SUCCESS did not render a recommended reply");
    const expectedMaterialCount = Math.min(3, payload.analysis?.recommendedArsenalIds?.length || 0);
    const renderedMaterialCount = await page.locator(".advisor-focus-material article").count();
    if (renderedMaterialCount !== expectedMaterialCount) throw new Error(`Advisor SUCCESS material count mismatch: expected ${expectedMaterialCount}, received ${renderedMaterialCount}`);
    await page.unroute("**/api/battle/analyze");
  }
}

async function verifySalesReplyModeIsolation(page) {
  const staleScenarioTerms = ["自备料", "整单成本", "急单"];
  const internalAnalysisTerms = ["客户当前状态", "沟通策略", "风险判断", "成交可能性", "推荐资料"];
  for (const mode of ["简短", "标准", "详细"]) {
    await page.getByRole("button", { name: new RegExp(`^${mode}`) }).click();
    const reply = await page.getByLabel("人工编辑回复").inputValue();
    if (!reply.includes("色差") || !reply.includes("交付")) throw new Error(`${mode} reply did not retain sales-lead-002 quality context`);
    for (const term of staleScenarioTerms) if (reply.includes(term)) throw new Error(`${mode} reply leaked sales-lead-001 scenario term: ${term}`);
    for (const term of internalAnalysisTerms) if (reply.includes(term)) throw new Error(`${mode} customer reply leaked internal analysis term: ${term}`);
    const key = await page.locator(".advisor-focus-reply").getAttribute("data-reply-context-key");
    const expectedMode = mode === "简短" ? "short" : mode === "标准" ? "standard" : "detailed";
    if (!key?.includes("bp-sales-sample:sales-lead-002:") || !key.endsWith(`:${expectedMode}`)) throw new Error(`${mode} reply cache was not isolated by full context key`);
  }
}

async function verifySameCustomerNewMessageInvalidation(page, analysisRequests) {
  const previousReply = await page.getByLabel("人工编辑回复").inputValue();
  const previousKey = await page.locator(".advisor-focus-reply").getAttribute("data-reply-context-key");
  const nextMessage = "请先给我说明你们的基础供料流程。";
  await page.getByLabel("客户问题或沟通内容").fill(nextMessage);
  if (await page.locator(".advisor-focus-judgement article").count()) throw new Error("same-customer message change retained the previous analysis");
  if (await page.getByLabel("人工编辑回复").inputValue()) throw new Error("same-customer message change retained the previous reply");
  if (await page.locator(".advisor-focus-reply").getAttribute("data-reply-context-valid") !== "false") throw new Error("same-customer message change retained a valid reply context");
  const requestCount = analysisRequests.length;
  const responsePromise = page.waitForResponse(response => response.url().endsWith("/api/battle/analyze") && response.request().postDataJSON()?.communication === nextMessage);
  await page.getByRole("button", { name: "生成客户判断和推荐回复", exact: true }).click();
  const response = await responsePromise;
  const payload = await response.json();
  if (!response.ok() || payload.analysis?.summary !== nextMessage || payload.analysis?.grounding?.customerId !== "sales-lead-002") throw new Error("same-customer new message analysis identity mismatch");
  if (analysisRequests.length !== requestCount + 1 || analysisRequests.at(-1)?.communication !== nextMessage) throw new Error("same-customer new message request identity mismatch");
  const nextReply = await page.getByLabel("人工编辑回复").inputValue();
  const nextKey = await page.locator(".advisor-focus-reply").getAttribute("data-reply-context-key");
  if (!nextReply || nextReply === previousReply || !nextKey || nextKey === previousKey) throw new Error("same-customer new message reused the previous reply revision");
}

async function verifyDelayedSameCustomerReplyIsRejected(page) {
  const staleMessage = "你们这个价格还是有点高，我们自己备料好像更划算。另外这个项目比较急，交期能不能快一点？";
  const currentMessage = "我现在主要担心品质稳定性，之前遇到过色差和交付不稳定。";
  let releaseStale;
  let markStaleReady;
  const staleGate = new Promise(resolve => { releaseStale = resolve; });
  const staleReady = new Promise(resolve => { markStaleReady = resolve; });
  await page.route("**/api/battle/analyze", async route => {
    const body = route.request().postDataJSON();
    if (body.communication !== staleMessage) {
      await route.continue();
      return;
    }
    const upstream = await route.fetch();
    markStaleReady();
    await staleGate;
    await route.fulfill({ response: upstream });
  });
  await page.getByLabel("客户问题或沟通内容").fill(staleMessage);
  await page.getByRole("button", { name: "生成客户判断和推荐回复", exact: true }).click({ noWaitAfter: true });
  await staleReady;
  await page.getByLabel("客户问题或沟通内容").fill(currentMessage);
  const currentResponse = page.waitForResponse(response => response.url().endsWith("/api/battle/analyze") && response.request().postDataJSON()?.communication === currentMessage);
  await page.getByRole("button", { name: "生成客户判断和推荐回复", exact: true }).click();
  await currentResponse;
  const currentReply = await page.getByLabel("人工编辑回复").inputValue();
  const currentKey = await page.locator(".advisor-focus-reply").getAttribute("data-reply-context-key");
  if (!currentReply.includes("色差") || currentReply.includes("自备料")) throw new Error("newer same-customer reply did not win before stale response release");
  releaseStale();
  await page.waitForTimeout(200);
  if (await page.getByLabel("人工编辑回复").inputValue() !== currentReply) throw new Error("delayed stale reply overwrote the newer same-customer reply");
  if (await page.locator(".advisor-focus-reply").getAttribute("data-reply-context-key") !== currentKey) throw new Error("delayed stale response changed the active reply context key");
  await page.unroute("**/api/battle/analyze");
}

async function verifyFailedRequestDoesNotRestoreOldReply(page, mutationRequests) {
  const failedMessage = "失败请求不得恢复上一轮回复";
  const recordRequestCount = mutationRequests.filter(url => url.endsWith("/api/battle/record")).length;
  await page.route("**/api/battle/analyze", async route => {
    const body = route.request().postDataJSON();
    if (body.communication === failedMessage) {
      await delay(250);
      await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "test-only analysis failure" }) });
      return;
    }
    await route.continue();
  });
  await page.getByLabel("客户问题或沟通内容").fill(failedMessage);
  await expectAdvisorLifecycle(page, "dirty");
  if (await page.getByLabel("人工编辑回复").inputValue()) throw new Error("failed-request setup did not invalidate the previous reply");
  expectedAnalysisFailurePages.add(page);
  await page.getByRole("button", { name: "生成客户判断和推荐回复", exact: true }).click({ noWaitAfter: true });
  await expectAdvisorLifecycle(page, "loading");
  await expectAdvisorLifecycle(page, "error");
  await expectVisible(page, "生成失败，请重试");
  expectedAnalysisFailurePages.delete(page);
  const retryButton = page.getByRole("button", { name: "重新生成", exact: true });
  if (!await retryButton.isEnabled()) throw new Error("failed analysis did not expose a retry action");
  if (await page.getByLabel("人工编辑回复").inputValue()) throw new Error("failed analysis restored a previous reply");
  if (await page.locator(".advisor-focus-reply").getAttribute("data-reply-context-valid") !== "false") throw new Error("failed analysis left the reply context valid");
  if (mutationRequests.filter(url => url.endsWith("/api/battle/record")).length !== recordRequestCount) throw new Error("failed analysis wrote an Action Log record");
  await page.unroute("**/api/battle/analyze");

  const retryResponse = page.waitForResponse(response => response.url().endsWith("/api/battle/analyze") && response.request().postDataJSON()?.communication === failedMessage);
  await retryButton.click();
  if (!(await retryResponse).ok()) throw new Error("Advisor retry did not complete successfully");
  await expectAdvisorLifecycle(page, "success");
}

async function verifyStaleAnalysisResponseIsRejected(page) {
  let releaseResponse;
  let markResponseReady;
  const responseGate = new Promise(resolve => { releaseResponse = resolve; });
  const responseReady = new Promise(resolve => { markResponseReady = resolve; });
  const staleCommunication = "A 客户延迟响应隔离测试";
  await page.route("**/api/battle/analyze", async route => {
    const body = route.request().postDataJSON();
    if (body.customerId !== "lead-001" || body.communication !== staleCommunication) {
      await route.continue();
      return;
    }
    const upstream = await route.fetch();
    markResponseReady();
    await responseGate;
    await route.fulfill({ response: upstream });
  });
  await page.getByLabel("客户问题或沟通内容").fill(staleCommunication);
  await page.getByRole("button", { name: "生成客户判断和推荐回复", exact: true }).click({ noWaitAfter: true });
  await responseReady;
  const staleResponse = page.waitForResponse(response => response.url().endsWith("/api/battle/analyze") && response.request().postDataJSON()?.communication === staleCommunication);
  await page.getByLabel("切换客户").first().selectOption("lead-002");
  await page.waitForURL(url => url.searchParams.get("customerId") === "lead-002");
  releaseResponse();
  await staleResponse;
  await page.waitForTimeout(100);
  await expectCustomerContext(page, "lead-002");
  if (await page.locator(".advisor-focus-judgement article").count()) throw new Error("stale lead-001 analysis rendered after switching to lead-002");
  if (await page.getByLabel("人工编辑回复").inputValue()) throw new Error("stale lead-001 reply rendered after switching to lead-002");
  await page.unroute("**/api/battle/analyze");
}

async function verifyStaleDraftResponseIsRejected(page) {
  let releaseResponse;
  let markResponseReady;
  const responseGate = new Promise(resolve => { releaseResponse = resolve; });
  const responseReady = new Promise(resolve => { markResponseReady = resolve; });
  let capturedRequest;
  await page.route("**/api/channel/draft", async route => {
    capturedRequest = route.request().postDataJSON();
    markResponseReady();
    await responseGate;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ customerId: "lead-001", businessPackId: "bp-cnas-sample", automaticSendEnabled: false, remoteCallMade: false }) });
  });
  const responseFinished = page.waitForResponse(response => response.url().endsWith("/api/channel/draft"));
  await page.getByRole("button", { name: "准备企业微信草稿", exact: true }).click({ noWaitAfter: true });
  await responseReady;
  await page.getByLabel("切换客户").first().selectOption("lead-002");
  await page.waitForURL(url => url.searchParams.get("customerId") === "lead-002");
  releaseResponse();
  await responseFinished;
  await page.waitForTimeout(100);
  if (capturedRequest?.customerId !== "lead-001" || capturedRequest?.businessPackId !== "bp-cnas-sample") throw new Error("draft request was not bound to lead-001 and bp-cnas-sample");
  await expectCustomerContext(page, "lead-002");
  if (await page.locator(".state-message.success").filter({ hasText: "企业微信草稿承接已完成" }).count()) throw new Error("stale lead-001 draft completion rendered after switching to lead-002");
  await page.unroute("**/api/channel/draft");
}

async function verifyStaleSaveResponseIsRejected(page) {
  let releaseResponse;
  let markResponseReady;
  const responseGate = new Promise(resolve => { releaseResponse = resolve; });
  const responseReady = new Promise(resolve => { markResponseReady = resolve; });
  let capturedRequest;
  await page.route("**/api/battle/record", async route => {
    capturedRequest = route.request().postDataJSON();
    markResponseReady();
    await responseGate;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ record: { customerId: "lead-001", businessPackId: "bp-cnas-sample" } }) });
  });
  const responseFinished = page.waitForResponse(response => response.url().endsWith("/api/battle/record"));
  await page.getByRole("button", { name: "人工发送后，保存作战记录", exact: true }).click({ noWaitAfter: true });
  await responseReady;
  await page.getByLabel("切换客户").first().selectOption("lead-002");
  await page.waitForURL(url => url.searchParams.get("customerId") === "lead-002");
  releaseResponse();
  await responseFinished;
  await page.waitForTimeout(100);
  if (capturedRequest?.customerId !== "lead-001" || capturedRequest?.businessPackId !== "bp-cnas-sample") throw new Error("record request was not bound to lead-001 and bp-cnas-sample");
  if (!Array.isArray(capturedRequest?.arsenalIds) || capturedRequest.arsenalIds.length !== 0) throw new Error("record request must include only explicitly selected arsenalIds");
  await expectCustomerContext(page, "lead-002");
  if (await page.locator(".state-message.success").filter({ hasText: "作战记录、跟进状态和客户沙盘已同步保存" }).count()) throw new Error("stale lead-001 save completion rendered after switching to lead-002");
  await page.unroute("**/api/battle/record");
}

async function verifyDuplicateSaveSuppression(page) {
  let requestCount = 0;
  await page.route("**/api/battle/record", async route => {
    requestCount += 1;
    const body = route.request().postDataJSON();
    await delay(120);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ record: {
        id: "qa-double-submit-record",
        enterpriseId: "enterprise-local",
        businessPackId: body.businessPackId,
        customerId: body.customerId,
        createdAt: new Date(0).toISOString(),
        operator: "QA",
        originalCommunication: body.originalCommunication,
        finalReply: body.finalReply,
        arsenalIds: body.arsenalIds,
        actionTaken: body.actionTaken,
        nextAction: body.nextAction,
        followUpAt: body.followUpAt || null
      } })
    });
  });
  const responseFinished = page.waitForResponse(response => response.url().endsWith("/api/battle/record"));
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find(item => item.textContent?.includes("人工发送后，保存作战记录"));
    if (!(button instanceof HTMLButtonElement)) throw new Error("save record button unavailable");
    button.click();
    button.click();
  });
  await responseFinished;
  await delay(200);
  await page.unroute("**/api/battle/record");
  if (requestCount !== 1) throw new Error(`double-click created ${requestCount} save requests`);
}

async function traverseFocusedModules(page, customerId) {
  for (const linkName of ["客户沙盘", "武器库", "作战记录", "参谋部"]) {
    await page.locator("nav.customer-context-nav").getByRole("link", { name: linkName, exact: true }).click();
    await page.waitForLoadState("domcontentloaded");
    await expectCustomerContext(page, customerId);
  }
}

async function verifyCanonicalContextFallbacks(page, mutationRequests) {
  const routes = ["advisor", "customer-sandbox", "arsenal", "action-log"];
  const mutationCount = mutationRequests.length;
  for (const route of routes) {
    await page.goto(`${baseUrl}/wecom-sidebar/${route}?businessPackId=bp-sales-sample`, { waitUntil: "domcontentloaded" });
    await expectVisible(page, "选择客户");
    const currentCustomerId = await page.locator("nav.customer-context-nav").getAttribute("data-current-customer-id");
    if (currentCustomerId) throw new Error(`${route} auto-selected a customer without an explicit trusted context`);
  }
  if (mutationRequests.length !== mutationCount) throw new Error("customer selection state triggered Advisor, draft, or Action Log mutation");

  await page.goto(`${baseUrl}/wecom-sidebar/advisor?businessPackId=bp-sales-sample&customerId=not-a-customer`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(url => url.searchParams.get("context") === "unavailable");
  await page.getByTestId("invalid-customer-context").waitFor({ state: "visible", timeout: 15000 });
  await expectVisible(page, "这个客户入口无法使用");
  if (await page.locator("nav.customer-context-nav").count()) throw new Error("invalid customerId exposed a customer workbench");
  await page.goto(`${baseUrl}/wecom-sidebar/advisor?businessPackId=bp-cnas-sample&customerId=sales-lead-001`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(url => url.searchParams.get("context") === "unavailable");
  await page.getByTestId("invalid-customer-context").waitFor({ state: "visible", timeout: 15000 });
  await expectVisible(page, "这个客户入口无法使用");
  if (await page.locator("nav.customer-context-nav").count()) throw new Error("mismatched BusinessPack/customer exposed a customer workbench");

  await page.goto(`${baseUrl}/wecom-sidebar/advisor?businessPackId=bp-sales-sample`, { waitUntil: "domcontentloaded" });
  await page.getByLabel("选择当前客户").selectOption("sales-lead-001");
  await page.waitForURL(url => url.searchParams.get("customerId") === "sales-lead-001");
  await expectCustomerContext(page, "sales-lead-001");
}

async function main() {
  fs.mkdirSync(artifactDir, { recursive: true });
  const app = startApp();
  let browser;
  const consoleErrors = [];
  try {
    await waitForApp(app);
    const { chromium } = require("playwright");
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 480, height: 1400 } });
    const analysisRequests = [];
    const mutationRequests = [];
    page.on("console", message => {
      if (message.type() === "error" && !expectedAnalysisFailurePages.has(page)) consoleErrors.push(message.text());
    });
    page.on("request", request => {
      if (request.method() === "POST" && ["/api/battle/analyze", "/api/channel/draft", "/api/battle/record"].some(route => request.url().endsWith(route))) mutationRequests.push(request.url());
      if (!request.url().endsWith("/api/battle/analyze") || request.method() !== "POST") return;
      analysisRequests.push(request.postDataJSON());
    });
    await verifyCanonicalContextFallbacks(page, mutationRequests);
    const crossPackDraft = await page.request.post(`${baseUrl}/api/channel/draft`, { data: { enterpriseId: "enterprise-local", businessPackId: "bp-cnas-sample", customerId: "customer-deep", content: "cross pack draft must be rejected" } });
    if (crossPackDraft.status() !== 400) throw new Error(`cross-BusinessPack draft context was not rejected: ${crossPackDraft.status()}`);
    const invalidPackAnalysis = await page.request.post(`${baseUrl}/api/battle/analyze`, { data: { enterpriseId: "enterprise-local", businessPackId: "bp-invalid", customerId: "lead-001", communication: "invalid pack must not fall back" } });
    if (invalidPackAnalysis.status() !== 400) throw new Error(`invalid BusinessPack analysis context was not rejected: ${invalidPackAnalysis.status()}`);
    await page.goto(`${baseUrl}/wecom-sidebar/cnas-sales?t=v0111`, { waitUntil: "domcontentloaded" });
    await page.getByLabel("选择当前客户").selectOption("lead-001");
    await page.waitForURL(url => url.searchParams.get("customerId") === "lead-001");
    await expectVisible(page, "企业微信侧边栏作战台");
    await expectVisible(page, "当前客户");
    await expectVisible(page, "客户问题输入与上下文判断");
    await page.screenshot({ path: path.join(artifactDir, "cnas-deep-wecom-480.png"), fullPage: true });

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    if (overflow) throw new Error("480px viewport has horizontal overflow");
    await page.setViewportSize({ width: 390, height: 844 });
    const narrowMobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    if (narrowMobileOverflow) throw new Error("390px viewport has horizontal overflow");
    await page.screenshot({ path: path.join(artifactDir, "cnas-deep-wecom-390.png"), fullPage: true });
    await page.setViewportSize({ width: 480, height: 1400 });

    await page.getByRole("button", { name: "生成参谋分析与三档回复" }).click();
    await expectVisible(page, "参谋分析完成");
    await page.getByRole("button", { name: /简短/ }).click();
    await page.getByLabel("人工编辑回复").fill("人工编辑保留验证：这条回复必须在切换后保留。");
    await page.getByRole("button", { name: /详细/ }).click();
    await page.getByRole("button", { name: /简短/ }).click();
    const value = await page.getByLabel("人工编辑回复").inputValue();
    if (value !== "人工编辑保留验证：这条回复必须在切换后保留。") throw new Error("reply edit state was not preserved");
    await page.getByRole("button", { name: "生成参谋分析与三档回复" }).click();
    await expectVisible(page, "当前回复含人工修改");
    const guardedValue = await page.getByLabel("人工编辑回复").inputValue();
    if (guardedValue !== value) throw new Error("regenerate overwrote a dirty reply without confirmation");
    await expectVisible(page, "重新生成并覆盖人工修改");
    await page.screenshot({ path: path.join(artifactDir, "cnas-deep-reply-edit.png"), fullPage: true });

    await expectVisible(page, "匹配当前客户的资料和话术");
    await expectVisible(page, "动作、时间、目标和状态");
    await page.screenshot({ path: path.join(artifactDir, "cnas-deep-material-followup.png"), fullPage: true });

    const moduleRoutes = {
      advisorPage: { path: "/wecom-sidebar/advisor", heading: "本轮跟进" },
      arsenalPage: { path: "/wecom-sidebar/arsenal", heading: "武器库" },
      customerSandboxPage: { path: "/wecom-sidebar/customer-sandbox", heading: "客户沙盘" },
      actionLogPage: { path: "/wecom-sidebar/action-log", heading: "作战记录" }
    };
    for (const route of Object.values(moduleRoutes)) {
      await page.goto(`${baseUrl}${route.path}?businessPackId=bp-cnas-sample&customerId=lead-001`, { waitUntil: "domcontentloaded" });
      await expectVisible(page, route.heading);
      const customerContextNav = page.locator("nav.customer-context-nav");
      await customerContextNav.waitFor({ state: "visible", timeout: 15000 });
      const currentCustomerId = await customerContextNav.getAttribute("data-current-customer-id");
      if (!currentCustomerId) throw new Error(`${route.path} did not preserve the current customer context`);
    }

    await page.goto(`${baseUrl}/wecom-sidebar/advisor?businessPackId=bp-cnas-sample&customerId=lead-001`, { waitUntil: "domcontentloaded" });
    await expectVisible(page, "苏州衡准医疗器械检测中心");
    await expectCustomerContext(page, "lead-001");
    const advisorMobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    if (advisorMobileOverflow) throw new Error("focused Advisor has horizontal overflow at 480px");
    const mobileAdvisorColumns = await page.locator(".advisor-workspace").evaluate(element => getComputedStyle(element).gridTemplateColumns);
    if (/\s/.test(mobileAdvisorColumns.trim())) throw new Error(`focused Advisor did not collapse to one column at 480px: ${mobileAdvisorColumns}`);
    await traverseFocusedModules(page, "lead-001");
    await generateAndVerifyAdvisorAnalysis(page, "lead-001", "预算又不低，今年不做有什么影响？能不能先从微生物小范围开始？", analysisRequests);
    await verifyDuplicateSaveSuppression(page);

    await page.getByLabel("切换客户").first().selectOption("lead-002");
    await page.waitForURL(url => url.searchParams.get("customerId") === "lead-002");
    await expectVisible(page, "测试客户B｜杭州恒准实验室");
    await expectCustomerContext(page, "lead-002");
    await generateAndVerifyAdvisorAnalysis(page, "lead-002", "我们需要先准备哪些项目资料，双方怎么分工？", analysisRequests);
    await traverseFocusedModules(page, "lead-002");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expectCustomerContext(page, "lead-002");
    await expectVisible(page, "测试客户B｜杭州恒准实验室");

    await page.getByLabel("切换客户").first().selectOption("lead-001");
    await page.waitForURL(url => url.searchParams.get("customerId") === "lead-001");
    await expectCustomerContext(page, "lead-001");
    await expectVisible(page, "苏州衡准医疗器械检测中心");
    await generateAndVerifyAdvisorAnalysis(page, "lead-001", "多久可以下来？有什么卡点难点？谁来负责这事", analysisRequests);

    await page.goto(`${baseUrl}/wecom-sidebar/advisor?businessPackId=bp-sales-sample&customerId=sales-lead-001`, { waitUntil: "domcontentloaded" });
    await expectCustomerContext(page, "sales-lead-001");
    await traverseFocusedModules(page, "sales-lead-001");
    await verifyAdvisorGenerationLifecycle(page, analysisRequests);
    await generateAndVerifyAdvisorAnalysis(page, "sales-lead-001", "你们这个价格还是有点高，我们自己备料好像更划算。另外这个项目比较急，交期能不能快一点？", analysisRequests);
    await page.getByLabel("切换客户").first().selectOption("sales-lead-002");
    await page.waitForURL(url => url.searchParams.get("customerId") === "sales-lead-002" && url.searchParams.get("businessPackId") === "bp-sales-sample");
    await expectCustomerContext(page, "sales-lead-002");
    await generateAndVerifyAdvisorAnalysis(page, "sales-lead-002", "我现在主要担心品质稳定性。前面用别家的材料出现过色差和交付不稳定的问题。", analysisRequests);
    await verifySalesReplyModeIsolation(page);
    await verifySameCustomerNewMessageInvalidation(page, analysisRequests);
    await generateAndVerifyAdvisorAnalysis(page, "sales-lead-002", "我现在主要担心品质稳定性。前面用别家的材料出现过色差和交付不稳定的问题。", analysisRequests);
    await traverseFocusedModules(page, "sales-lead-002");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expectCustomerContext(page, "sales-lead-002");
    await page.getByLabel("切换客户").first().selectOption("sales-lead-001");
    await page.waitForURL(url => url.searchParams.get("customerId") === "sales-lead-001" && url.searchParams.get("businessPackId") === "bp-sales-sample");
    await expectCustomerContext(page, "sales-lead-001");
    await generateAndVerifyAdvisorAnalysis(page, "sales-lead-001", "你们这个价格还是有点高，我们自己备料好像更划算。另外这个项目比较急，交期能不能快一点？", analysisRequests);
    await verifyDelayedSameCustomerReplyIsRejected(page);
    await verifyFailedRequestDoesNotRestoreOldReply(page, mutationRequests);

    await page.goto(`${baseUrl}/wecom-sidebar/advisor?businessPackId=bp-cnas-sample&customerId=lead-001`, { waitUntil: "domcontentloaded" });
    await generateAndVerifyAdvisorAnalysis(page, "lead-001", "多久可以下来？有什么卡点难点？谁来负责这事", analysisRequests);
    await verifyStaleAnalysisResponseIsRejected(page);
    await page.getByLabel("切换客户").first().selectOption("lead-001");
    await page.waitForURL(url => url.searchParams.get("customerId") === "lead-001");
    await generateAndVerifyAdvisorAnalysis(page, "lead-001", "多久可以下来？有什么卡点难点？谁来负责这事", analysisRequests);
    await verifyStaleDraftResponseIsRejected(page);
    await page.getByLabel("切换客户").first().selectOption("lead-001");
    await page.waitForURL(url => url.searchParams.get("customerId") === "lead-001");
    await generateAndVerifyAdvisorAnalysis(page, "lead-001", "多久可以下来？有什么卡点难点？谁来负责这事", analysisRequests);
    await verifyStaleSaveResponseIsRejected(page);
    await page.getByLabel("切换客户").first().selectOption("lead-001");
    await page.waitForURL(url => url.searchParams.get("customerId") === "lead-001");
    await expectCustomerContext(page, "lead-001");

    await page.setViewportSize({ width: 1366, height: 980 });
    await page.goto(`${baseUrl}/wecom-sidebar/advisor?businessPackId=bp-cnas-sample&customerId=lead-002`, { waitUntil: "domcontentloaded" });
    await generateAndVerifyAdvisorAnalysis(page, "lead-002", "我现在主要担心品质稳定性。前面用别家的材料出现过色差和交付不稳定的问题。", analysisRequests);
    const desktopAdvisorColumns = await page.locator(".advisor-workspace").evaluate(element => getComputedStyle(element).gridTemplateColumns);
    if (!/\s/.test(desktopAdvisorColumns.trim())) throw new Error(`focused Advisor did not use the desktop two-column workspace: ${desktopAdvisorColumns}`);
    if (await page.locator("button.primary-action").count() !== 1) throw new Error("focused Advisor must expose exactly one primary CTA");
    const advisorTopRecommendedMaterials = await page.locator(".advisor-focus-material article").count();
    if (advisorTopRecommendedMaterials < 1 || advisorTopRecommendedMaterials > 3) throw new Error(`focused Advisor must show one to three grounded materials, received ${advisorTopRecommendedMaterials}`);
    const advisorJudgementText = await page.locator(".advisor-focus-judgement").innerText();
    for (const internalState of ["new:", "new：", "deep_following:", "deep_following：", "risk_or_stalled:", "risk_or_stalled："]) {
      if (advisorJudgementText.includes(internalState)) throw new Error(`focused Advisor exposed internal customer state: ${internalState}`);
    }
    await page.screenshot({ path: path.join(artifactDir, "advisor-ui-polish-lead-002-1366.png"), fullPage: true });
    await page.locator(".advisor-focus-material button").filter({ hasText: "＋ 加入" }).first().click();
    if (!await page.locator(".advisor-focus-material button").filter({ hasText: "已加入本次记录" }).first().isVisible()) throw new Error("focused Advisor material add action did not update the selected state");

    await page.goto(`${baseUrl}/`, { waitUntil: "domcontentloaded" });
    await expectVisible(page, "MarketClaw");
    await expectVisible(page, "选择客户");
    await page.screenshot({ path: path.join(artifactDir, "cnas-deep-desktop.png"), fullPage: true });

    const report = {
      status: "PASS",
      wecom480NoHorizontalOverflow: true,
      mobile390NoHorizontalOverflow: true,
      currentCustomerAlwaysVisible: true,
      focusedModuleCustomerContextVerified: true,
      sameBusinessPackCustomerSwitchVerified: true,
      customerContextRefreshVerified: true,
      customerContextReturnToLead001Verified: true,
      customerIdentityConsistencyVerified: true,
      analysisRequestCustomerConsistencyVerified: true,
      analysisReplyIdentityConsistencyVerified: true,
      replyContextKeyVerified: true,
      salesReplyModeIsolationVerified: true,
      advisorGenerationDirtyStateVerified: true,
      advisorGenerationLoadingStateVerified: true,
      advisorGenerationSuccessStateVerified: true,
      advisorGenerationErrorStateVerified: true,
      advisorRepeatedGenerationVerified: true,
      sameCustomerNewMessageInvalidationVerified: true,
      delayedSameCustomerReplyRejected: true,
      failedRequestDoesNotRestoreOldReply: true,
      staleAnalysisResponseRejected: true,
      staleDraftResponseRejected: true,
      staleSaveResponseRejected: true,
      saveRecordRequestCustomerBindingVerified: true,
      duplicateSaveSuppressionVerified: true,
      crossBusinessPackDraftRejected: true,
      invalidBusinessPackFallbackRejected: true,
      missingCustomerCanonicalFallbackVerified: true,
      missingCustomerMutationCount: 0,
      invalidCustomerCanonicalFallbackVerified: true,
      crossPackCustomerCanonicalizedFromCustomerBinding: true,
      legalCustomerSelectionPreserved: true,
      replyEditStatePreserved: true,
      dirtyReplyOverwriteGuarded: true,
      materialCustomerMatchVerified: true,
      advisorMobileResponsiveVerified: true,
      advisorDesktopWorkspaceVerified: true,
      advisorPrimaryCtaCount: 1,
      advisorTopRecommendedMaterials,
      advisorMaterialAddVerified: true,
      ...Object.fromEntries(Object.keys(moduleRoutes).map(key => [key, true])),
      browserConsoleErrors: consoleErrors.length,
      screenshots: [
        "acceptance-artifacts/cnas-deep-wecom-480.png",
        "acceptance-artifacts/cnas-deep-wecom-390.png",
        "acceptance-artifacts/cnas-deep-reply-edit.png",
        "acceptance-artifacts/cnas-deep-material-followup.png",
        "acceptance-artifacts/cnas-deep-desktop.png",
        "acceptance-artifacts/advisor-ui-polish-lead-002-1366.png"
      ]
    };
    if (consoleErrors.length) throw new Error(`browser console errors: ${consoleErrors.join(" | ")}`);
    fs.writeFileSync(path.join(artifactDir, "cnas-deep-browser-acceptance.json"), `${JSON.stringify(report, null, 2)}\n`);
    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (browser) await Promise.race([browser.close(), delay(5000)]);
    await stopApp(app);
  }
}

main().then(() => process.exit(0)).catch(error => {
  console.error(error);
  process.exit(1);
});
