#!/usr/bin/env node
"use strict";

const fs = require("node:fs");

function parsePolicy(text) {
  const values = Object.fromEntries(text.trim().split(/\r?\n/).filter(Boolean).map((line) => {
    const at = line.indexOf("=");
    return [line.slice(0, at), line.slice(at + 1).split(",").map((v) => v.trim()).filter(Boolean)];
  }));
  return { required: values.required || [], optional: values.optional || [], removed: values.removed || [] };
}

function sanitized(jlist, policy) {
  const classes = new Map([
    ...policy.required.map((name) => [name, "required"]),
    ...policy.optional.map((name) => [name, "optional"]),
    ...policy.removed.map((name) => [name, "removed"]),
  ]);
  return jlist.map((process) => ({
    name: String(process.name || ""),
    status: String(process.pm2_env?.status || "unknown"),
    classification: classes.get(String(process.name || "")) || "unmanaged",
  })).sort((a, b) => a.name.localeCompare(b.name));
}

const [mode, policyPath, snapshotPath] = process.argv.slice(2);
try {
  const input = JSON.parse(fs.readFileSync(0, "utf8"));
  if (mode === "snapshot") {
    process.stdout.write(`${JSON.stringify(sanitized(input, parsePolicy(fs.readFileSync(policyPath, "utf8"))), null, 2)}\n`);
  } else if (mode === "verify") {
    const expected = JSON.parse(fs.readFileSync(snapshotPath, "utf8"));
    const current = new Map(input.map((process) => [String(process.name || ""), String(process.pm2_env?.status || "unknown")]));
    const failures = expected.filter((process) => process.classification === "required" && current.get(process.name) !== "online");
    if (failures.length) throw new Error(`required PM2 services are not online: ${failures.map((p) => p.name).join(",")}`);
    process.stdout.write(`pm2ExpectedServices=PASS required=${expected.filter((p) => p.classification === "required").length}\n`);
  } else {
    throw new Error("mode must be snapshot or verify");
  }
} catch (error) {
  console.error(String(error.message || error));
  process.exit(1);
}
