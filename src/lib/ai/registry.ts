import "server-only";
import { ClaudeModel } from "./claude";
import { DEFAULT_MODEL, FALLBACK_MODEL, GeminiModel } from "./gemini";
import type { TextModel } from "./model";

let cached: TextModel | null | undefined;

const env = (name: string): string | undefined => {
  const value = process.env[name]?.trim();
  return value === undefined || value === "" ? undefined : value;
};

function claudeFromEnv(): TextModel | null {
  const key = env("ANTHROPIC_API_KEY");
  if (!key) return null;
  const configured = env("CLAUDE_MODEL");
  return new ClaudeModel(key, configured ? [configured] : undefined);
}

function geminiFromEnv(): TextModel | null {
  const key = env("GEMINI_API_KEY");
  if (!key) return null;
  return new GeminiModel(key, [...new Set([env("GEMINI_MODEL") ?? DEFAULT_MODEL, FALLBACK_MODEL])]);
}

/** Which provider to use: AI_PROVIDER if set to "gemini", else Claude when its key exists, else Gemini. */
function createModel(): TextModel | null {
  if (env("AI_PROVIDER")?.toLowerCase() === "gemini") return geminiFromEnv();
  return claudeFromEnv() ?? geminiFromEnv();
}

/**
 * Returns the configured model, or null when no API key is set (engine-only mode).
 * The instance is created once per server process.
 */
export function getModel(): TextModel | null {
  cached ??= createModel();
  return cached;
}

/** Clears the memoised model; used by tests that change environment variables. */
export function resetModelForTests(): void {
  cached = undefined;
}
