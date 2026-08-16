const { spawn, spawnSync } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const gateTimeoutMs = Number(process.env.MARKETCLAW_VERIFY_GATE_TIMEOUT_MS || 300000);
const gates = [
  { category: "PRECHECK", command: npm, args: ["run", "preflight"] },
  { category: "PRECHECK", command: npx, args: ["tsc", "--noEmit"] },
  { category: "PRECHECK", command: npm, args: ["run", "lint"] },
  { category: "PRECHECK", command: npx, args: ["prisma", "validate"] },
  { category: "PROJECT ARENA CONTRACT", command: npm, args: ["run", "test:project-arena-snapshot"] },
  { category: "PROJECT ARENA CONTRACT", command: npm, args: ["run", "test:project-arena-sequence1"] },
  { category: "PROJECT ARENA CONTRACT", command: npm, args: ["run", "test:project-arena-sequence2"] },
  {
    category: "PROJECT ARENA STUDIO",
    command: npm,
    args: ["run", "test:project-arena-sequence3"],
    extraEnv: { PGCLIENTENCODING: "UTF8" },
    cleanupPorts: [3217],
    timeoutMs: 900000
  },
  { category: "AUTH", command: npm, args: ["run", "test:auth-mode"], cleanupPorts: [3221] },
  { category: "BUSINESS PACK", command: npm, args: ["run", "test:cnas"] },
  { category: "BUSINESS PACK", command: npm, args: ["run", "test:business-pack-grounding"] },
  { category: "FACTUAL GROUNDING", command: npm, args: ["run", "test:pilot-p0-factual-grounding"] },
  { category: "P0 METADATA BOUNDARY", command: npm, args: ["run", "test:p0-internal-metadata"] },
  { category: "P0 METADATA BOUNDARY", command: npm, args: ["run", "test:visible-output-metadata"] },
  { category: "P0 CONTEXT INTEGRITY", command: npm, args: ["run", "test:workbench-context"] },
  { category: "HOLDOUT GENERALIZATION", command: npm, args: ["run", "test:holdout-generalization"] },
  { category: "MEANING-FIRST", command: npm, args: ["run", "test:real-language-regression"] },
  { category: "MEANING-FIRST", command: npm, args: ["run", "test:generalization-metamorphic"] },
  { category: "MEANING-FIRST V2", command: npm, args: ["run", "test:consumed-structural-robustness"] },
  { category: "MEANING-FIRST", command: npm, args: ["run", "test:meaning-synthetic"] },
  { category: "MEANING-FIRST", command: npm, args: ["run", "test:modality-regression"] },
  { category: "MEANING-FIRST", command: npm, args: ["run", "test:approved-source-gap"] },
  { category: "MEANING-FIRST", command: npm, args: ["run", "test:anti-overfitting"] },
  { category: "V3 SHADOW CONTRACT", command: npm, args: ["run", "test:reasoning-v3-contract"] },
  { category: "V3 PROVIDER CONTRACT", command: npm, args: ["run", "test:production-llm-provider-contract"] },
  { category: "CONSUMED ROUND 3 REGRESSION", command: npm, args: ["run", "test:round3-post-repair"] },
  { category: "CONSUMED ROUND 3 REGRESSION", command: npm, args: ["run", "test:meaning-contrastive"] },
  { category: "HOLDOUT LEAK PREVENTION", command: npm, args: ["run", "test:round3-leak-scan"] },
  { category: "BUSINESS PACK", command: npm, args: ["run", "test:fixture-isolation"] },
  { category: "CUSTOMER CONTEXT", command: npm, args: ["run", "test:customer-context"] },
  { category: "PRODUCT MODULES", command: npm, args: ["run", "test:cnas-real-sales"] },
  { category: "PRODUCT MODULES", command: npm, args: ["run", "test:product-parity"] },
  { category: "PRODUCT MODULES", command: npm, args: ["run", "test:local-loop"] },
  // HTTP mutation acceptance uses an isolated dev server because production
  // intentionally forbids passwordless test auth. The release build runs last.
  { category: "PRODUCT MODULES", command: npm, args: ["run", "test:http-loop"], cleanupPorts: [3216] },
  { category: "PRODUCT MODULES", command: npm, args: ["run", "test:wecom-sidebar"] },
  { category: "BROWSER", command: npm, args: ["run", "test:browser-smoke"], cleanupPorts: [3215] },
  { category: "SECURITY / ISOLATION", command: npm, args: ["run", "test:dify-phase6"] },
  { category: "BUILD", command: npm, args: ["run", "build"] }
];

function diagnostic(message) {
  console.error(`[verify-marketclaw ${new Date().toISOString()}] ${message}`);
}

function resolveInvocation(command, args) {
  let executable = command;
  let executableArgs = args;
  if (process.platform === "win32" && process.env.npm_execpath) {
    executable = process.execPath;
    const cli = command === npx
      ? path.join(path.dirname(process.env.npm_execpath), "npx-cli.js")
      : process.env.npm_execpath;
    executableArgs = [cli, ...args];
  }
  return { executable, executableArgs };
}

function stopGateProcess(child) {
  if (!child.pid || child.exitCode !== null) return;
  if (process.platform === "win32") {
    const killed = spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { encoding: "utf8", timeout: 10000 });
    diagnostic(`timeout cleanup pid=${child.pid} status=${killed.status} stderr=${String(killed.stderr || "").trim() || "none"}`);
  } else {
    child.kill("SIGTERM");
  }
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function tryBindPort(port) {
  return new Promise(resolve => {
    const server = net.createServer();
    server.unref();
    server.once("error", () => resolve(false));
    server.listen({ host: "127.0.0.1", port, exclusive: true }, () => server.close(() => resolve(true)));
  });
}

async function assertPortsReleased(ports, label) {
  for (const port of ports || []) {
    let released = false;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      if (await tryBindPort(port)) {
        released = true;
        break;
      }
      await delay(250);
    }
    if (!released) throw new Error(`${label} left listener on 127.0.0.1:${port}`);
    diagnostic(`CLEANUP PASS: ${label} released 127.0.0.1:${port}`);
  }
}

function runGate(gate, index) {
  const { category, command, args, extraEnv = {}, cleanupPorts = [], timeoutMs = gateTimeoutMs } = gate;
  const label = `${command} ${args.join(" ")}`;
  const { executable, executableArgs } = resolveInvocation(command, args);
  const startedAt = Date.now();
  diagnostic(`${category} START ${index + 1}/${gates.length}: ${label}`);
  return new Promise((resolve, reject) => {
    let timedOut = false;
    const child = spawn(executable, executableArgs, {
      stdio: "inherit",
      env: { ...process.env, ...extraEnv },
      shell: false
    });
    const timeout = setTimeout(() => {
      timedOut = true;
      diagnostic(`TIMEOUT after ${timeoutMs}ms: ${label}`);
      stopGateProcess(child);
    }, timeoutMs);
    child.once("error", error => {
      clearTimeout(timeout);
      reject(new Error(`failed to start ${label}: ${error.message}`));
    });
    child.once("exit", async (code, signal) => {
      clearTimeout(timeout);
      const durationMs = Date.now() - startedAt;
      if (timedOut) return reject(new Error(`${label} timed out after ${timeoutMs}ms`));
      if (code !== 0) return reject(new Error(`${label} failed: code=${code} signal=${signal || "none"} durationMs=${durationMs}`));
      try {
        await assertPortsReleased(cleanupPorts, label);
        diagnostic(`${category} PASS ${index + 1}/${gates.length}: ${label} elapsedMs=${durationMs}`);
        resolve();
      } catch (error) {
        reject(error);
      }
    });
  });
}

async function main() {
  const releaseStartedAt = Date.now();
  diagnostic(`RELEASE START gates=${gates.length}`);
  for (let index = 0; index < gates.length; index += 1) {
    await runGate(gates[index], index);
  }
  diagnostic(`RELEASE PASS elapsedMs=${Date.now() - releaseStartedAt}`);
  console.log("MARKETCLAW_RELEASE_REGRESSION=PASS");
}

main().then(() => process.exit(0)).catch(error => {
  console.error(`[verify-marketclaw] FAIL: ${error.message}`);
  process.exit(1);
});
