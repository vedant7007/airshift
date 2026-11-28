import "server-only";
import { limitFromEnv } from "@/lib/security/rate-limit";

const MS_PER_DAY = 86_400_000;

/**
 * A hard daily cap on AI calls for the whole app, on top of per-client rate limits. When it is
 * spent, the engine keeps answering and users are told AI is resting until the next UTC day.
 * Per server instance, like the rate limiter.
 */
export class DailyBudget {
  private day = -1;
  private used = 0;

  constructor(
    private readonly limit: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Records one AI call if the budget allows it. */
  take(): boolean {
    const today = Math.floor(this.now() / MS_PER_DAY);
    if (today !== this.day) {
      this.day = today;
      this.used = 0;
    }
    if (this.used >= this.limit) return false;
    this.used += 1;
    return true;
  }

  /** Calls left today; exposed for tests. */
  get remaining(): number {
    return Math.max(this.limit - this.used, 0);
  }
}

/** 400 AI calls a day by default: about 40 US cents on Claude Haiku 5.5 at these prompt sizes. */
export const aiBudget = new DailyBudget(limitFromEnv("AI_DAILY_LIMIT", 400));
