import "server-only";
import { GoogleGenAI, type ThinkingConfig, ThinkingLevel } from "@google/genai";
import { type GenerateOptions, isRetryable, REQUEST_TIMEOUT_MS, type TextModel } from "./model";

/** Lowest-cost current Gemini model; short coaching text does not need a larger one. */
export const DEFAULT_MODEL = "gemini-3.5-flash-lite";
/** Used when the primary model is overloaded, rate limited or retired. */
export const FALLBACK_MODEL = "gemini-flash-lite-latest";
/** Gemini sampling temperature: low, because the model explains computed facts. */
export const GEMINI_TEMPERATURE = 0.4;

/**
 * Thinking tokens are billed and short coaching outputs do not need them. Gemini 2.5 takes a
 * token budget; Gemini 3 and later take a level.
 */
export function minimalThinking(model: string): ThinkingConfig {
  return model.startsWith("gemini-2.5")
    ? { thinkingBudget: 0 }
    : { thinkingLevel: ThinkingLevel.MINIMAL };
}

/** Google Gemini through the official @google/genai SDK. */
export class GeminiModel implements TextModel {
  readonly id: string;
  readonly label = "Google Gemini";
  private readonly client: GoogleGenAI;

  constructor(
    apiKey: string,
    private readonly models: readonly string[] = [DEFAULT_MODEL, FALLBACK_MODEL],
  ) {
    this.client = new GoogleGenAI({ apiKey });
    this.id = `gemini:${models[0] ?? DEFAULT_MODEL}`;
  }

  async generate({
    system,
    prompt,
    maxOutputTokens,
    jsonSchema,
  }: GenerateOptions): Promise<string> {
    let lastError: unknown = new Error("No Gemini model configured");
    for (const model of this.models) {
      try {
        const response = await this.client.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction: system,
            maxOutputTokens,
            temperature: GEMINI_TEMPERATURE,
            thinkingConfig: minimalThinking(model),
            abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
            ...(jsonSchema
              ? { responseMimeType: "application/json", responseJsonSchema: jsonSchema }
              : {}),
          },
        });
        const text = response.text?.trim();
        if (!text) throw new Error("Gemini returned an empty response");
        return text;
      } catch (error) {
        lastError = error;
        if (!isRetryable(error)) break;
      }
    }
    throw lastError;
  }
}
