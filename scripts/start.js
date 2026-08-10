const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

function readLocalAuthMode() {
  if (process.env.AUTH_MODE) return process.env.AUTH_MODE;
  const envPath = path.join(__dirname, "..", ".env");
  if (!fs.existsSync(envPath)) return "required";
  const match = fs.readFileSync(envPath, "utf8").match(/^AUTH_MODE\s*=\s*["']?([^"'\r\n]+)["']?/m);
  return match?.[1]?.trim() || "required";
}

const configured = readLocalAuthMode();
const mode = configured === "test" || configured === "disabled" ? configured : "required";
const childAuthMode = mode === "disabled" && process.env.NODE_ENV !== "production" ? "test" : mode;
if (process.env.NODE_ENV === "production" && (mode === "disabled" || mode === "test")) {
  console.error(`AUTH_MODE=${mode} is forbidden in production`);
  process.exit(78);
}

const next = path.join(__dirname, "..", "node_modules", "next", "dist", "bin", "next");
const child = spawn(process.execPath, [next, "start", ...process.argv.slice(2)], { stdio: "inherit", env: { ...process.env, AUTH_MODE: childAuthMode } });
child.on("exit", code => process.exit(code ?? 1));
