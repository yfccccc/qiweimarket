#!/usr/bin/env node
"use strict";

const fs = require("node:fs");

const NAMED = "proxy_pass http://marketclaw_active;";
const EXPECTED_LOCATIONS = 22;

function count(text, needle) {
  return text.split(needle).length - 1;
}

function requirePort(value) {
  if (!/^[0-9]{2,5}$/.test(String(value)) || Number(value) < 1024 || Number(value) > 65535) {
    throw new Error("active port must be an unprivileged TCP port");
  }
  return String(value);
}

function inlineFor(port) {
  return `proxy_pass http://127.0.0.1:${requirePort(port)};`;
}

function transform(text, includePath, activePort) {
  if (!/^\/[A-Za-z0-9_./-]+$/.test(includePath) || !includePath.includes("marketclaw")) {
    throw new Error("include path must be an absolute MarketClaw-only path");
  }
  const inline = inlineFor(activePort);
  const includeLine = `include ${includePath};`;
  const inlineCount = count(text, inline);
  const namedCount = count(text, NAMED);
  const includeCount = count(text, includeLine);
  if (inlineCount === 0 && namedCount === EXPECTED_LOCATIONS && includeCount === 1) return text;
  if (inlineCount !== EXPECTED_LOCATIONS || namedCount !== 0 || includeCount !== 0) {
    throw new Error(`unexpected nginx topology: activeInline=${inlineCount} named=${namedCount} include=${includeCount}`);
  }
  return `${includeLine}\n${text.replaceAll(inline, NAMED)}`;
}

if (require.main === module) {
  const [input, output, includePath, activePort] = process.argv.slice(2);
  if (!input || !output || !includePath || !activePort) {
    console.error("usage: nginx-upstream-transform.js <input> <output> <absolute-include-path> <active-port>");
    process.exit(2);
  }
  try {
    const original = fs.readFileSync(input, "utf8");
    const result = transform(original, includePath, activePort);
    fs.writeFileSync(output, result, { mode: 0o600, flag: "wx" });
  } catch (error) {
    console.error(String(error.message || error));
    process.exit(1);
  }
}

module.exports = { transform, inlineFor, NAMED, EXPECTED_LOCATIONS };
