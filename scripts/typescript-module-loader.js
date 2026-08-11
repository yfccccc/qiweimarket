const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
const cache = new Map();

function resolveAlias(request) {
  if (!request.startsWith("@/")) return null;
  const base = path.join(root, request.slice(2));
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`]) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`Unable to resolve TypeScript alias ${request}`);
}

function loadTypescriptModule(filePath, overrides = {}) {
  const resolved = path.resolve(filePath);
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const source = fs.readFileSync(resolved, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      moduleResolution: ts.ModuleResolutionKind.NodeJs
    },
    fileName: resolved
  }).outputText;
  const mod = new Module(resolved, module);
  mod.filename = resolved;
  mod.paths = Module._nodeModulePaths(path.dirname(resolved));
  cache.set(resolved, mod);
  const originalLoad = Module._load;
  Module._load = function(request, parent, isMain) {
    if (Object.prototype.hasOwnProperty.call(overrides, request)) return overrides[request];
    const alias = resolveAlias(request);
    if (alias?.endsWith(".ts") || alias?.endsWith(".tsx")) return loadTypescriptModule(alias, overrides);
    if (alias) return originalLoad(alias, parent, isMain);
    return originalLoad(request, parent, isMain);
  };
  try {
    mod._compile(output, resolved);
    return mod.exports;
  } catch (error) {
    cache.delete(resolved);
    throw error;
  } finally {
    Module._load = originalLoad;
  }
}

module.exports = { loadTypescriptModule };
