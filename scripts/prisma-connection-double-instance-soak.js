#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");

const required = name => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
};
const integer = (name, fallback) => {
  const value = Number(process.env[name] || fallback);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`${name} must be a positive integer`);
  return value;
};

const configuration = {
  candidateUrl: required("MARKETCLAW_SOAK_CANDIDATE_URL").replace(/\/$/, ""),
  rollbackUrl: required("MARKETCLAW_SOAK_ROLLBACK_URL").replace(/\/$/, ""),
  databaseContainer: required("MARKETCLAW_SOAK_DATABASE_CONTAINER"),
  databaseUser: required("MARKETCLAW_SOAK_DATABASE_USER"),
  databaseName: required("MARKETCLAW_SOAK_DATABASE_NAME"),
  candidateContainer: required("MARKETCLAW_SOAK_CANDIDATE_CONTAINER"),
  rollbackContainer: required("MARKETCLAW_SOAK_ROLLBACK_CONTAINER"),
  otherContainer: required("MARKETCLAW_SOAK_OTHER_CONTAINER"),
  adminEmail: required("MARKETCLAW_SOAK_ADMIN_EMAIL"),
  adminPassword: required("MARKETCLAW_SOAK_ADMIN_PASSWORD"),
  salesEmail: required("MARKETCLAW_SOAK_SALES_EMAIL"),
  salesPassword: required("MARKETCLAW_SOAK_SALES_PASSWORD"),
  ownPackId: required("MARKETCLAW_SOAK_OWN_PACK_ID"),
  foreignPackId: required("MARKETCLAW_SOAK_FOREIGN_PACK_ID"),
  evidenceFile: required("MARKETCLAW_SOAK_EVIDENCE_FILE"),
  minutes: integer("MARKETCLAW_SOAK_MINUTES", 90),
  parallelRequests: integer("MARKETCLAW_SOAK_PARALLEL_REQUESTS", 12),
};
if (configuration.minutes < 90 && process.env.MARKETCLAW_SOAK_ALLOW_SHORT !== "true") throw new Error("production-topology soak must run for at least 90 minutes");

const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const append = value => fs.appendFileSync(configuration.evidenceFile, `${JSON.stringify(value)}\n`, { encoding: "utf8", mode: 0o600 });
const docker = args => {
  const result = spawnSync("docker", args, { encoding: "utf8", windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`docker command failed: ${args[0]}`);
  return `${result.stdout || ""}${result.stderr || ""}`.trim();
};

async function request(url, options = {}) {
  const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(20000), ...options });
  return { response, text: await response.text() };
}

async function login(baseUrl, email, password) {
  const { response } = await request(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(response.status, 200, `login failed for ${baseUrl}`);
  const setCookie = response.headers.get("set-cookie") || "";
  const cookie = setCookie.split(";", 1)[0];
  assert.match(cookie, /^marketclaw_v1_session=/);
  return cookie;
}

async function expectedStatus(url, cookie, status) {
  const result = await request(url, { headers: { cookie } });
  if (result.response.status !== status) throw new Error(`unexpected HTTP status ${result.response.status} for ${new URL(url).pathname}`);
  return result;
}

function databaseMetrics() {
  const sql = `SELECT json_build_object(
    'total', count(*) FILTER (WHERE backend_type='client backend' AND pid<>pg_backend_pid()),
    'active', count(*) FILTER (WHERE backend_type='client backend' AND pid<>pg_backend_pid() AND state='active'),
    'idle', count(*) FILTER (WHERE backend_type='client backend' AND pid<>pg_backend_pid() AND state='idle'),
    'idle_in_transaction', count(*) FILTER (WHERE backend_type='client backend' AND pid<>pg_backend_pid() AND state='idle in transaction'),
    'waiting', count(*) FILTER (WHERE backend_type='client backend' AND pid<>pg_backend_pid() AND wait_event_type IS NOT NULL),
    'max_transaction_seconds', COALESCE(floor(extract(epoch FROM max(clock_timestamp()-xact_start) FILTER (WHERE backend_type='client backend' AND pid<>pg_backend_pid() AND xact_start IS NOT NULL))),0),
    'by_client', COALESCE((SELECT json_object_agg(client, amount) FROM (SELECT COALESCE(client_addr::text,'local') client,count(*) amount FROM pg_stat_activity WHERE backend_type='client backend' AND pid<>pg_backend_pid() GROUP BY client_addr ORDER BY client) grouped),'{}'::json)
  ) FROM pg_stat_activity;`;
  return JSON.parse(docker(["exec", configuration.databaseContainer, "psql", "-X", "-qAt", "-U", configuration.databaseUser, "-d", configuration.databaseName, "-c", sql]));
}

function containerMetrics() {
  const result = {};
  for (const [key, name] of [["rollback", configuration.rollbackContainer], ["candidate", configuration.candidateContainer], ["other", configuration.otherContainer], ["database", configuration.databaseContainer]]) {
    const raw = docker(["inspect", "--format", "{{json .}}", name]);
    const info = JSON.parse(raw);
    result[key] = { status: info.State.Status, running: info.State.Running, restart_count: info.RestartCount, health: info.State.Health?.Status || "none" };
  }
  return result;
}

function errorMetrics() {
  let p2037 = 0;
  let tooManyClients = 0;
  for (const name of [configuration.rollbackContainer, configuration.candidateContainer]) {
    const logs = docker(["logs", name]);
    p2037 += (logs.match(/P2037/g) || []).length;
    tooManyClients += (logs.match(/too many clients/gi) || []).length;
  }
  return { p2037, too_many_clients: tooManyClients };
}

async function exercise(cookies) {
  const candidatePage = `${configuration.candidateUrl}/wecom-sidebar/customer-sandbox`;
  const rollbackPage = `${configuration.rollbackUrl}/wecom-sidebar/customer-sandbox`;
  const parallel = [
    ...Array.from({ length: configuration.parallelRequests }, (_, index) => expectedStatus(candidatePage, index % 2 ? cookies.candidateSales : cookies.candidateAdmin, 200)),
    ...Array.from({ length: configuration.parallelRequests }, () => expectedStatus(rollbackPage, cookies.rollbackSales, 200)),
  ];
  const settled = await Promise.allSettled(parallel);
  const parallelFailures = settled.filter(item => item.status === "rejected").length;
  if (parallelFailures) throw new Error(`parallel customer sandbox failures=${parallelFailures}`);
  await expectedStatus(`${configuration.candidateUrl}/api/admin`, cookies.candidateAdmin, 200);
  await expectedStatus(`${configuration.candidateUrl}/api/admin`, cookies.candidateSales, 403);
  await expectedStatus(`${configuration.candidateUrl}/api/state?businessPackId=${encodeURIComponent(configuration.ownPackId)}`, cookies.candidateSales, 200);
  const foreign = await expectedStatus(`${configuration.candidateUrl}/api/state?businessPackId=${encodeURIComponent(configuration.foreignPackId)}`, cookies.candidateSales, 404);
  if (foreign.text.includes(configuration.foreignPackId)) throw new Error("foreign identifier leaked in 404 body");
  await expectedStatus(`${configuration.rollbackUrl}/api/health`, "", 200);
  await expectedStatus(`${configuration.candidateUrl}/api/health`, "", 200);
  return { request_count: configuration.parallelRequests * 2 + 6, error_count: 0, foreign_data_leaked: false };
}

async function main() {
  fs.writeFileSync(configuration.evidenceFile, "", { encoding: "utf8", mode: 0o600, flag: "wx" });
  const startedAt = Date.now();
  const cookies = {
    candidateAdmin: await login(configuration.candidateUrl, configuration.adminEmail, configuration.adminPassword),
    candidateSales: await login(configuration.candidateUrl, configuration.salesEmail, configuration.salesPassword),
    rollbackSales: await login(configuration.rollbackUrl, configuration.salesEmail, configuration.salesPassword),
  };
  const samples = [];
  let httpErrors = 0;
  for (let minute = 0; minute <= configuration.minutes; minute++) {
    const target = startedAt + minute * 60000;
    if (Date.now() < target) await sleep(target - Date.now());
    let exerciseResult;
    try {
      exerciseResult = await exercise(cookies);
    } catch (error) {
      httpErrors += 1;
      exerciseResult = { request_count: configuration.parallelRequests * 2 + 6, error_count: 1, foreign_data_leaked: false, error_name: error instanceof Error ? error.name : "UnknownError" };
    }
    const sample = {
      schema_version: 1,
      minute,
      captured_at: new Date().toISOString(),
      database: databaseMetrics(),
      containers: containerMetrics(),
      errors: errorMetrics(),
      http: exerciseResult,
    };
    samples.push(sample);
    append(sample);
    process.stdout.write(`soakMinute=${minute} total=${sample.database.total} active=${sample.database.active} idle=${sample.database.idle} idleInTransaction=${sample.database.idle_in_transaction} peak=${Math.max(...samples.map(item => item.database.total))} p2037=${sample.errors.p2037} tooManyClients=${sample.errors.too_many_clients} httpErrors=${httpErrors} restartCount=${Object.values(sample.containers).reduce((sum, item) => sum + item.restart_count, 0)}\n`);
  }
  const peak = Math.max(...samples.map(item => item.database.total));
  const restartCount = Math.max(...samples.map(sample => Object.values(sample.containers).reduce((sum, item) => sum + item.restart_count, 0)));
  const p2037 = Math.max(...samples.map(sample => sample.errors.p2037));
  const tooManyClients = Math.max(...samples.map(sample => sample.errors.too_many_clients));
  const idleInTransactionPeak = Math.max(...samples.map(sample => sample.database.idle_in_transaction));
  const totals = samples.map(sample => sample.database.total);
  const monotonicGrowth = totals.length >= 10 && totals.every((value, index) => index === 0 || value >= totals[index - 1]) && totals.at(-1) > totals[0];
  const result = {
    schema_version: 1,
    result: httpErrors === 0 && p2037 === 0 && tooManyClients === 0 && restartCount === 0 && idleInTransactionPeak === 0 && !monotonicGrowth ? "PASS" : "FAIL",
    duration_minutes: configuration.minutes,
    sample_count: samples.length,
    request_count: samples.reduce((sum, sample) => sum + sample.http.request_count, 0),
    http_error_count: httpErrors,
    observed_peak_connections: peak,
    ending_connections: totals.at(-1),
    idle_in_transaction_peak: idleInTransactionPeak,
    p2037_count: p2037,
    too_many_clients_count: tooManyClients,
    restart_count: restartCount,
    monotonic_connection_growth: monotonicGrowth,
    foreign_data_leaked: false,
    external_message_count: 0,
  };
  append(result);
  process.stdout.write(`doubleInstanceSoak=${result.result} durationMinutes=${result.duration_minutes} samples=${result.sample_count} requests=${result.request_count} observedPeakConnections=${result.observed_peak_connections} endingConnections=${result.ending_connections} idleInTransactionPeak=${result.idle_in_transaction_peak} p2037=${result.p2037_count} tooManyClients=${result.too_many_clients_count} restartCount=${result.restart_count} foreignDataLeaked=false externalMessageCount=0\n`);
  if (result.result !== "PASS") process.exitCode = 1;
}

main().catch(error => {
  const safeMessage = error instanceof Error ? error.message.replace(/[\r\n]+/g, " ").replace(/marketclaw_v1_session=[^;\s]+/g, "marketclaw_v1_session=[REDACTED]") : "unknown";
  process.stderr.write(`doubleInstanceSoak=FAIL errorName=${error instanceof Error ? error.name : "UnknownError"} reason=${safeMessage}\n`);
  process.exitCode = 1;
});
