const assert = require("node:assert/strict");
const path = require("node:path");
const { loadTypescriptModule } = require("./typescript-module-loader");

class AuthenticationRequiredError extends Error {}
class RedirectSignal extends Error {
  constructor(location) {
    super("redirect");
    this.location = location;
  }
}

async function main() {
  let outcome = "revoked";
  const expectedIdentity = { userId: "user-1", enterpriseId: "enterprise-1", role: "sales" };
  const identity = loadTypescriptModule(path.join(__dirname, "../lib/auth/customer-sandbox-identity.ts"), {
    "@/lib/auth-mode": {
      AuthenticationRequiredError,
      requireApplicationIdentity: async () => {
        if (outcome === "revoked") throw new AuthenticationRequiredError("revoked session");
        if (outcome === "unexpected") throw new Error("database unavailable");
        return expectedIdentity;
      }
    },
    "next/navigation": {
      notFound: () => { throw new Error("notFound must not run"); },
      redirect: location => { throw new RedirectSignal(location); }
    }
  });

  await assert.rejects(
    identity.requireCustomerSandboxIdentity(),
    error => error instanceof RedirectSignal
      && error.location === "/login?redirect=%2Fwecom-sidebar%2Fcustomer-sandbox"
  );
  outcome = "valid";
  assert.equal(await identity.requireCustomerSandboxIdentity(), expectedIdentity);
  outcome = "unexpected";
  await assert.rejects(identity.requireCustomerSandboxIdentity(), /database unavailable/);
  console.log("ROOT_STALE_SESSION_REDIRECT_PASS");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
