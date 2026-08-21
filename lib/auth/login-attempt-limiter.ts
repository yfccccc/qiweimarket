type AttemptRecord = {
  failures: number;
  windowStartedAt: number;
  blockedUntil: number;
};

const WINDOW_MS = 10 * 60 * 1000;
const BLOCK_MS = 15 * 60 * 1000;
const MAXIMUM_IDENTITY_FAILURES = 5;
const MAXIMUM_ADDRESS_FAILURES = 20;
const MAXIMUM_TRACKED_KEYS = 10_000;

function normalizedEmail(email: string) {
  return email.trim().toLowerCase().slice(0, 320) || "unknown";
}

function retryAfterSeconds(blockedUntil: number, now: number) {
  return Math.max(1, Math.ceil((blockedUntil - now) / 1000));
}

export function loginClientAddress(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const candidate = forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
  return /^[0-9a-f:.]{2,64}$/i.test(candidate) ? candidate.toLowerCase() : "unknown";
}

export class LoginAttemptLimiter {
  private readonly identities = new Map<string, AttemptRecord>();
  private readonly addresses = new Map<string, AttemptRecord>();

  check(address: string, email: string, now = Date.now()) {
    this.prune(now);
    const identity = this.identities.get(`${address}|${normalizedEmail(email)}`);
    const addressRecord = this.addresses.get(address);
    const blockedUntil = Math.max(identity?.blockedUntil ?? 0, addressRecord?.blockedUntil ?? 0);
    return blockedUntil > now
      ? { allowed: false as const, retryAfterSeconds: retryAfterSeconds(blockedUntil, now) }
      : { allowed: true as const, retryAfterSeconds: 0 };
  }

  recordFailure(address: string, email: string, now = Date.now()) {
    this.increment(this.identities, `${address}|${normalizedEmail(email)}`, MAXIMUM_IDENTITY_FAILURES, now);
    this.increment(this.addresses, address, MAXIMUM_ADDRESS_FAILURES, now);
  }

  recordSuccess(address: string, email: string) {
    this.identities.delete(`${address}|${normalizedEmail(email)}`);
  }

  private increment(store: Map<string, AttemptRecord>, key: string, maximumFailures: number, now: number) {
    const existing = store.get(key);
    const record = !existing || now - existing.windowStartedAt >= WINDOW_MS
      ? { failures: 0, windowStartedAt: now, blockedUntil: 0 }
      : existing;
    record.failures += 1;
    if (record.failures >= maximumFailures) record.blockedUntil = now + BLOCK_MS;
    store.delete(key);
    store.set(key, record);
    if (store.size > MAXIMUM_TRACKED_KEYS) store.delete(store.keys().next().value as string);
  }

  private prune(now: number) {
    for (const store of [this.identities, this.addresses]) {
      for (const [key, record] of store) {
        if (record.blockedUntil <= now && now - record.windowStartedAt >= WINDOW_MS) store.delete(key);
      }
    }
  }
}

const globalLimiter = globalThis as typeof globalThis & {
  __marketClawLoginAttemptLimiter?: LoginAttemptLimiter;
};

export const productionLoginAttemptLimiter = globalLimiter.__marketClawLoginAttemptLimiter
  ?? (globalLimiter.__marketClawLoginAttemptLimiter = new LoginAttemptLimiter());
