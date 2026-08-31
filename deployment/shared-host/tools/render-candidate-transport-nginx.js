"use strict";

const fs = require("node:fs");
const path = require("node:path");

const output = process.argv[2];
if (!output) {
  console.error("usage: render-candidate-transport-nginx.js <output.conf>");
  process.exit(2);
}

const required = name => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
};
const safePath = (name, value) => {
  if (!path.isAbsolute(value) || !/^[A-Za-z0-9_./:+-]+$/.test(value)) throw new Error(`${name} must be a safe absolute path`);
  return value;
};

const runtime = safePath("MARKETCLAW_TRANSPORT_RUNTIME", required("MARKETCLAW_TRANSPORT_RUNTIME"));
const certificate = safePath("MARKETCLAW_TRANSPORT_CERTIFICATE", required("MARKETCLAW_TRANSPORT_CERTIFICATE"));
const certificateKey = safePath("MARKETCLAW_TRANSPORT_CERTIFICATE_KEY", required("MARKETCLAW_TRANSPORT_CERTIFICATE_KEY"));
const basicAuthFile = safePath("MARKETCLAW_TRANSPORT_EXISTING_BASIC_AUTH_FILE", required("MARKETCLAW_TRANSPORT_EXISTING_BASIC_AUTH_FILE"));
const luaPackagePath = required("MARKETCLAW_TRANSPORT_LUA_PACKAGE_PATH");
const host = required("MARKETCLAW_TRANSPORT_HOST");
const port = Number(required("MARKETCLAW_TRANSPORT_PORT"));
const upstream = required("MARKETCLAW_TRANSPORT_UPSTREAM");

if (host !== "market.zhengmu.cn") throw new Error("candidate transport host must remain market.zhengmu.cn");
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("candidate transport port must be a high TCP port");
if (upstream !== "127.0.0.1:3213") throw new Error("candidate transport upstream must remain RC13@127.0.0.1:3213");
if (!/^\/[A-Za-z0-9_./?;+-]+$/.test(luaPackagePath) || !luaPackagePath.includes("?.lua")) throw new Error("Lua package path must be an absolute module search path");

const config = `user www www;
worker_processes 1;
pid ${runtime}/nginx.pid;
error_log ${runtime}/nginx/error.log notice;
events { worker_connections 128; }
http {
  lua_package_path "${luaPackagePath}";
  log_format candidate '$time_iso8601 request_id=$http_x_request_id status=$status upstream_status=$upstream_status upstream_time=$upstream_response_time';
  access_log ${runtime}/nginx/access.log candidate;
  server {
    listen 127.0.0.1:${port} ssl;
    server_name ${host};
    ssl_certificate ${certificate};
    ssl_certificate_key ${certificateKey};
    auth_basic "RC13 transport preflight";
    auth_basic_user_file ${basicAuthFile};
    location / {
      proxy_pass http://${upstream};
      proxy_set_header Host ${host};
      proxy_set_header X-Forwarded-Proto https;
      proxy_set_header X-Forwarded-Host ${host};
      proxy_set_header X-Forwarded-Port 443;
      proxy_set_header X-Real-IP $remote_addr;
      proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
      proxy_set_header X-Request-ID $http_x_request_id;
      add_header X-RC13-Transport-Request-ID $http_x_request_id always;
    }
  }
}
`;

fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true, mode: 0o700 });
fs.writeFileSync(output, config, { mode: 0o600 });
console.log(`candidateTransportNginxRender=PASS host=${host} port=${port} upstream=RC13@127.0.0.1:3213 existingBasicAuthFile=true credentialsGenerated=false`);
