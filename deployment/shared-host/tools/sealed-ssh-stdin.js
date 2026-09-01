#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const { spawn } = require("node:child_process");

function fail(message, code = 2) {
  process.stderr.write(`${message}\n`);
  process.exit(code);
}

const marker = process.argv.indexOf("--");
if (marker < 0) fail("usage: sealed-ssh-stdin.js <stdin> <stdout> <stderr> -- <ssh-args...>");
const fixed = process.argv.slice(2, marker);
const sshArgs = process.argv.slice(marker + 1);
if (fixed.length !== 3 || sshArgs.length < 2) fail("invalid sealed ssh stdin arguments");
const [inputFile, stdoutFile, stderrFile] = fixed;
for (const target of [inputFile, stdoutFile, stderrFile]) {
  if (!target || target.includes("\0")) fail("invalid path argument");
}

const input = fs.openSync(inputFile, "r");
const stdout = fs.openSync(stdoutFile, "wx", 0o600);
const stderr = fs.openSync(stderrFile, "wx", 0o600);
let child;
let spawnFailed = false;
try {
  const testMode = process.env.MARKETCLAW_TEST_MODE === "LOCAL_ISOLATED";
  const program = testMode && process.env.MARKETCLAW_TEST_SSH_PROGRAM ? process.env.MARKETCLAW_TEST_SSH_PROGRAM : "ssh";
  const effectiveArgs = testMode && process.env.MARKETCLAW_TEST_SSH_SCRIPT ? [process.env.MARKETCLAW_TEST_SSH_SCRIPT, ...sshArgs] : sshArgs;
  child = spawn(program, effectiveArgs, { stdio: [input, stdout, stderr], windowsHide: true });
} catch (error) {
  for (const fd of [input, stdout, stderr]) fs.closeSync(fd);
  fail("ssh process could not be started", 127);
}
child.once("error", () => { spawnFailed = true; });
child.once("close", (code, signal) => {
  for (const fd of [input, stdout, stderr]) {
    try { fs.closeSync(fd); } catch {}
  }
  if (signal) process.exit(125);
  if (spawnFailed) process.exit(127);
  process.exit(Number.isInteger(code) ? code : 127);
});
