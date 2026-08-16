const fs = require("node:fs");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

const root = path.resolve(__dirname, "..");
const config = loadTypescriptModule(path.join(root, "lib/ai/production-llm-runtime-config.ts"));
const names = config.PRODUCTION_LLM_RUNTIME_VARIABLES;

function localEnvironment() {
  const file = path.join(root, ".env");
  if (!fs.existsSync(file)) return {};
  const output = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match || !names.includes(match[1])) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    output[match[1]] = value;
  }
  return output;
}

const environment = { ...localEnvironment(), ...process.env };
const audit = config.productionLLMRuntimeConfigurationStatus(environment);
const labels = {
  MARKETCLAW_LLM_PROVIDER: "Provider",
  MARKETCLAW_LLM_MODEL: "Model",
  MARKETCLAW_LLM_BASE_URL: "Base URL",
  MARKETCLAW_LLM_WORKFLOW_ID: "Workflow",
  MARKETCLAW_LLM_API_KEY: "Credential"
};
const safeReport = {
  status: audit.complete ? "PROVIDER_RUNTIME_CONFIG_SET" : "LIVE_PROVIDER_CONFIG_BLOCKED",
  fields: audit.fields,
  configurationComplete: audit.complete,
  secretValueEmitted: false
};

if (process.argv.includes("--json")) console.log(JSON.stringify(safeReport, null, 2));
else for (const name of names) console.log(`${labels[name]}: ${audit.fields[name]}`);

