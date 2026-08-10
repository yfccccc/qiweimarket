const { spawnSync } = require("node:child_process");
const path = require("node:path");

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const gates = [
  [npm, ["run", "preflight"]],
  [npx, ["tsc", "--noEmit"]],
  [npm, ["run", "lint"]],
  [npx, ["prisma", "validate"]],
  [npm, ["run", "build"]],
  [npm, ["run", "test:cnas-real-sales"]],
  [npm, ["run", "test:cnas"]],
  [npm, ["run", "test:product-parity"]],
  [npm, ["run", "test:local-loop"]],
  // Production compilation is verified above. HTTP mutation acceptance uses the
  // isolated dev server because production intentionally forbids passwordless test auth.
  [npm, ["run", "test:http-loop"]],
  [npm, ["run", "test:fixture-isolation"]],
  [npm, ["run", "test:browser-smoke"]],
  [npm, ["run", "test:wecom-sidebar"]],
  [npm, ["run", "test:auth-mode"]],
  [npm, ["run", "test:dify-phase6"]]
];

for (const [command, args, extraEnv = {}] of gates) {
  let executable = command;
  let executableArgs = args;
  if (process.platform === "win32" && process.env.npm_execpath) {
    executable = process.execPath;
    const cli = command === npx
      ? path.join(path.dirname(process.env.npm_execpath), "npx-cli.js")
      : process.env.npm_execpath;
    executableArgs = [cli, ...args];
  }
  const result = spawnSync(executable, executableArgs, { stdio: "inherit", env: { ...process.env, ...extraEnv }, shell: false });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
console.log("MARKETCLAW_RELEASE_REGRESSION=PASS");
