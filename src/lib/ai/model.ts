import "server-only";
import { errorMessage, errorStatus, isTimeoutOrAbort } from "@/lib/errors";

/** Hard ceilings that cap spend per request. */
export const MAX_OUTPUT_TOKENS = { coach: 900, chat: 400 } as const;
export const REQUEST_TIMEOUT_MS = 15_000;

export interface GenerateOptions {
  system: string;
  prompt: string;
  maxOutputTokens: number;
  /** When set, the model must answer with JSON matching this schema. */
  jsonSchema?: object;
}

/** Minimal model interface. Routes depend on this, so tests can inject a fake model. */
export interface TextModel {
  /** Stable id, part of cache keys. */
  readonly id: string;
  /** Human name shown to users, for example "Claude Haiku 5.5". */
  readonly label: string;
  generate(options: GenerateOptions): Promise<string>;
}

const HTTP = {
  notFound: 404,
  paymentRequired: 402,
  tooManyRequests: 429,
  serverError: 500,
} as const;

/**
 * Whether an error is worth retrying on a fallback model: overload, quota, timeouts, or a 404
 * from a retired model.
 */
export function isRetryable(error: unknown): boolean {
  const status = errorStatus(error);
  if (status === HTTP.notFound || status === HTTP.tooManyRequests) return true;
  if (status !== undefined && status >= HTTP.serverError) return true;
  return isTimeoutOrAbort(error);
}

/**
 * Whether the AI provider refused because the account is out of quota, rate limited or out of
 * credit. Users see a clear "AI limit reached" notice instead of a generic error.
 */
export function isExhausted(error: unknown): boolean {
  const status = errorStatus(error);
  if (status === HTTP.tooManyRequests || status === HTTP.paymentRequired) return true;
  return /credit balance|quota|resource[_ ]exhausted|rate limit/i.test(errorMessage(error, ""));
}
