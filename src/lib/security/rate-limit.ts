/** Above this many tracked clients, idle entries are swept to bound memory. */
const SWEEP_THRESHOLD = 5_000;
const MS_PER_SECOND = 1_000;

/** Outcome of a rate-limit check. */
export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * In-memory sliding-window limiter. State is per server instance, so on serverless hosts each
 * warm instance counts separately; a shared store such as Redis is the scale-out path.
 */
export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * Records a request for `key` if it is within the limit.
   * @param key - client identifier, usually an IP address.
   */
  check(key: string): RateLimitDecision {
    const now = this.now();
    const windowStart = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((time) => time > windowStart);

    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      const oldest = recent[0] ?? now;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldest + this.windowMs - now) / MS_PER_SECOND),
      );
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > SWEEP_THRESHOLD) this.sweep(windowStart);
    return { allowed: true, remaining: this.limit - recent.length, retryAfterSeconds: 0 };
  }

  /** Number of clients currently tracked; exposed for tests. */
  get size(): number {
    return this.hits.size;
  }

  private sweep(windowStart: number): void {
    for (const [key, times] of this.hits) {
      if (times.every((time) => time <= windowStart)) this.hits.delete(key);
    }
  }
}

/**
 * Reads a positive integer limit from the environment, falling back to a safe default.
 * @param name - environment variable name.
 * @param fallback - default per-minute limit.
 */
export function limitFromEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

const MINUTE_MS = 60_000;

/** Plan generation: 10 requests per minute per client keeps AI and forecast use predictable. */
export const planRateLimiter = new SlidingWindowRateLimiter(
  limitFromEnv("PLAN_RATE_LIMIT", 10),
  MINUTE_MS,
);
/** Assistant chat: 15 messages per minute per client. */
export const chatRateLimiter = new SlidingWindowRateLimiter(
  limitFromEnv("CHAT_RATE_LIMIT", 15),
  MINUTE_MS,
);
/** Place search runs as the user types (debounced): 40 lookups per minute per client. */
export const placesRateLimiter = new SlidingWindowRateLimiter(
  limitFromEnv("PLACES_RATE_LIMIT", 40),
  MINUTE_MS,
);

/** Live air and reverse lookups load once per place: 30 per minute per client. */
export const airRateLimiter = new SlidingWindowRateLimiter(
  limitFromEnv("AIR_RATE_LIMIT", 30),
  MINUTE_MS,
);

/**
 * Picks a client identifier. Platform-set headers are preferred because a client cannot
 * forge them; the first X-Forwarded-For entry is client-controlled and only a fallback.
 * @param headers - incoming request headers.
 */
export function clientKey(headers: Headers): string {
  const candidates = [
    headers.get("x-vercel-forwarded-for")?.split(",")[0],
    headers.get("x-real-ip"),
    headers.get("x-forwarded-for")?.split(",")[0],
  ];
  return candidates.map((value) => value?.trim()).find(Boolean) ?? "anonymous";
}
