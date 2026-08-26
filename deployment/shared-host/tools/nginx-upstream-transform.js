#!/usr/bin/env node
"use strict";

const fs = require("node:fs");

const INLINE = "proxy_pass http://127.0.0.1:3202;";
const NAMED = "proxy_pass http://marketclaw_active;";
const EXPECTED_LOCATIONS = 22;

function count(text, needle) {
  return text.split(needle).length - 1;
}

function transform(text, includePath) {
  if (!/^\/[A-Za-z0-9_./-]+$/.test(includePath) || !includePath.includes("marketclaw")) {
    throw new Error("include path must be an absolute MarketClaw-only path");
  }
  const includeLine = `include ${includePath};`;
  const inlineCount = count(text, INLINE);
  const namedCount = count(text, NAMED);
  const includeCount = count(text, includeLine);
  if (inlineCount === 0 && namedCount === EXPECTED_LOCATIONS && includeCount === 1) return text;
  if (inlineCount !== EXPECTED_LOCATIONS || namedCount !== 0 || includeCount !== 0) {
    throw new Error(`unexpected nginx topology: inline=${inlineCount} named=${namedCount} include=${includeCount}`);
  }
  return `${includeLine}\n${text.replaceAll(INLINE, NAMED)}`;
}

if (require.main === module) {
  const [input, output, includePath] = process.argv.slice(2);
  if (!input || !output || !includePath) {
    console.error("usage: nginx-upstream-transform.js <input> <output> <absolute-include-path>");
    process.exit(2);
  }
  try {
    const original = fs.readFileSync(input, "utf8");
    const result = transform(original, includePath);
    fs.writeFileSync(output, result, { mode: 0o600, flag: "wx" });
  } catch (error) {
    console.error(String(error.message || error));
    process.exit(1);
  }
}

module.exports = { transform, INLINE, NAMED, EXPECTED_LOCATIONS };
