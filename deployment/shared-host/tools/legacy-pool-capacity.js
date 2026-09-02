"use strict";
const assert = require("node:assert/strict");

const policy = Object.freeze({ ordinaryCapacity: 27, maximumDemand: 22, minimumReserve: 5,
  rc11: 10, candidate: 2, migration: 2, fixture: 2, auxiliary: 2,
  legacyPoolLimit: 1, legacyPoolTimeout: 10, legacyPoolsPerProcess: 2 });
const targets = Object.freeze(["marketclaw-rc9-shared-host-app-1", "marketclaw-shared-host-internal-pilot-app-1"]);

function parseUrl(value) {
  try { const url = new URL(value); if (!["postgres:", "postgresql:"].includes(url.protocol) || url.hash) throw new Error(); return url; }
  catch { throw new Error("Legacy datasource must be a valid PostgreSQL URL without a fragment"); }
}

function limitDatasource(raw) {
  const before = parseUrl(raw);
  const separator = raw.indexOf("?");
  const prefix = separator < 0 ? raw : raw.slice(0, separator);
  const query = separator < 0 ? [] : raw.slice(separator + 1).split("&").filter(Boolean);
  const retained = query.filter(part => {
    const key = new URLSearchParams(part).keys().next().value;
    return key !== "connection_limit" && key !== "pool_timeout";
  });
  const result = `${prefix}?${[...retained, "connection_limit=1", "pool_timeout=10"].join("&")}`;
  const after = parseUrl(result);
  for (const key of ["protocol", "username", "password", "hostname", "port", "pathname", "hash"]) {
    if (before[key] !== after[key]) throw new Error("Legacy datasource identity changed");
  }
  const other = url => [...url.searchParams].filter(([key]) => key !== "connection_limit" && key !== "pool_timeout");
  assert.deepEqual(other(after), other(before), "Non-pool datasource parameters changed");
  return result;
}

function limitEnvironmentFile(content) {
  let replacements = 0;
  const result = content.replace(/^DATABASE_URL=([^\r\n]*)/gm, (_, value) => {
    replacements++;
    const quote = value[0] === '"' || value[0] === "'" ? value[0] : "";
    if (quote && !value.endsWith(quote)) throw new Error("Unsupported datasource quoting");
    const raw = quote ? value.slice(1, -1) : value;
    return `DATABASE_URL=${quote}${limitDatasource(raw)}${quote}`;
  });
  if (replacements !== 1) throw new Error("Exactly one datasource line is required");
  return result;
}

function connectionBudget(states) {
  assert.equal(states.length, targets.length, "Both legacy instances must be accounted for");
  assert.deepEqual(states.map(x => x.name).sort(), [...targets].sort(), "Unexpected or duplicated legacy instance");
  let legacy = 0;
  for (const state of states) {
    assert.equal(typeof state.running, "boolean", "Runtime state must be explicit");
    if (!state.running) {
      assert.equal(state.classification, "INACTIVE_RECOVERABLE", "Stopped instance requires verified inactive/recovery classification");
      assert.equal(state.recoveryVerified, true);
      continue;
    }
    assert.equal(state.processes, 1, "Unexpected legacy process multiplicity");
    assert.equal(state.poolLimit, policy.legacyPoolLimit, "Legacy pools must explicitly use one connection");
    assert.equal(state.poolTimeout, policy.legacyPoolTimeout);
    legacy += state.poolLimit * policy.legacyPoolsPerProcess;
  }
  const demand = policy.rc11 + legacy + policy.candidate + policy.migration + policy.fixture + policy.auxiliary;
  const reserve = policy.ordinaryCapacity - demand;
  assert.ok(demand <= policy.maximumDemand && reserve >= policy.minimumReserve, "Connection budget is not closed");
  return { rc11: policy.rc11, legacy, candidate: policy.candidate, migration: policy.migration,
    fixture: policy.fixture, auxiliary: policy.auxiliary, demand, ordinaryCapacity: policy.ordinaryCapacity, reserve, budgetClosed: true };
}

function preservedContainerRequest(original) {
  assert.ok(targets.includes(original.Name.replace(/^\//, "")), "Unexpected legacy container");
  assert.match(original.Image, /^sha256:[a-f0-9]{64}$/);
  assert.equal(original.HostConfig.AutoRemove, false);
  const request = structuredClone(original.Config);
  request.Image = original.Image;
  let count = 0;
  request.Env = request.Env.map(value => {
    if (!value.startsWith("DATABASE_URL=")) return value;
    count++;
    return `DATABASE_URL=${limitDatasource(value.slice(13))}`;
  });
  assert.equal(count, 1, "Exactly one runtime datasource is required");
  request.HostConfig = structuredClone(original.HostConfig);
  request.NetworkingConfig = { EndpointsConfig: {} };
  for (const [name, endpoint] of Object.entries(original.NetworkSettings.Networks)) {
    assert.equal(endpoint.IPAMConfig, null, "Explicit endpoint address requires separate review");
    assert.ok(!endpoint.Links?.length, "Network links require separate review");
    request.NetworkingConfig.EndpointsConfig[name] = { Aliases: structuredClone(endpoint.Aliases || []) };
  }
  assert.ok(Object.keys(request.NetworkingConfig.EndpointsConfig).length > 0);
  return request;
}

module.exports = { policy, targets, limitDatasource, limitEnvironmentFile, connectionBudget, preservedContainerRequest };
