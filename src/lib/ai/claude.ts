import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { type GenerateOptions, isRetryable, REQUEST_TIMEOUT_MS, type TextModel } from "./model";

/** Cheapest current Claude model (USD 0.10 in, 0.50 out per million tokens). */
export const CLAUDE_MODEL = "claude-haiku-5-5";

/**
 * Claude through the official Anthropic SDK. Thinking is off and effort is low: the model only
 * rephrases computed facts, so deeper reasoning would cost tokens without improving answers.
 * Haiku 5.5 does not take a temperature.
 */
export class ClaudeModel implements TextModel {
  readonly id: string;
  readonly label = "Claude Haiku 5.5";
  private readonly client: Anthropic;

  constructor(
    apiKey: string,
    private readonly models: readonly string[] = [CLAUDE_MODEL],
  ) {
    this.client = new Anthropic({ apiKey, maxRetries: 0, timeout: REQUEST_TIMEOUT_MS });
    this.id = `claude:${models[0] ?? CLAUDE_MODEL}`;
  }

  async generate({
    system,
    prompt,
    maxOutputTokens,
    jsonSchema,
  }: GenerateOptions): Promise<string> {
    let lastError: unknown = new Error("No Claude model configured");
    for (const model of this.models) {
      try {
        const response = await this.client.messages.create({
          model,
          max_tokens: maxOutputTokens,
          system,
          messages: [{ role: "user", content: prompt }],
          thinking: { type: "disabled" },
          output_config: {
            effort: "low",
            ...(jsonSchema ? { format: { type: "json_schema", schema: { ...jsonSchema } } } : {}),
          },
        });
        const text = response.content
          .flatMap((block) => (block.type === "text" ? [block.text] : []))
          .join("")
          .trim();
        if (!text) throw new Error("Claude returned an empty response");
        return text;
      } catch (error) {
        lastError = error;
        if (!isRetryable(error)) break;
      }
    }
    throw lastError;
  }
}
