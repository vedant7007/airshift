const generateContent = vi.fn();
const createMessage = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
  ThinkingLevel: { MINIMAL: "MINIMAL" },
}));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create: createMessage };
  },
}));

import { DailyBudget } from "@/lib/ai/budget";
import { CLAUDE_MODEL, ClaudeModel } from "@/lib/ai/claude";
import { GeminiModel, minimalThinking } from "@/lib/ai/gemini";
import { isExhausted, isRetryable, MAX_OUTPUT_TOKENS } from "@/lib/ai/model";
import { getModel, resetModelForTests } from "@/lib/ai/registry";

const options = { system: "sys", prompt: "hello", maxOutputTokens: MAX_OUTPUT_TOKENS.chat };
const status = (code: number, message = "error") =>
  Object.assign(new Error(message), { status: code });

beforeEach(() => {
  generateContent.mockReset();
  createMessage.mockReset();
});

describe("ClaudeModel", () => {
  it("uses Haiku 5.5 with thinking off, low effort, no temperature and structured output", async () => {
    createMessage.mockResolvedValue({ content: [{ type: "text", text: '  {"a":1} ' }] });
    const model = new ClaudeModel("key");
    expect(model.id).toBe(`claude:${CLAUDE_MODEL}`);
    expect(model.label).toBe("Claude Haiku 5.5");
    expect(await model.generate({ ...options, jsonSchema: { type: "object" } })).toBe('{"a":1}');
    const request = createMessage.mock.calls[0]?.[0];
    expect(request).toMatchObject({
      model: "claude-haiku-5-5",
      max_tokens: MAX_OUTPUT_TOKENS.chat,
      system: "sys",
      messages: [{ role: "user", content: "hello" }],
      thinking: { type: "disabled" },
      output_config: { effort: "low", format: { type: "json_schema", schema: { type: "object" } } },
    });
    expect(request).not.toHaveProperty("temperature");
  });

  it("sends plain text requests without a format and joins text blocks", async () => {
    createMessage.mockResolvedValue({
      content: [
        { type: "text", text: "Go " },
        { type: "tool_use" },
        { type: "text", text: "at 3 PM." },
      ],
    });
    expect(await new ClaudeModel("key").generate(options)).toBe("Go at 3 PM.");
    expect(createMessage.mock.calls[0]?.[0].output_config).toEqual({ effort: "low" });
  });

  it("falls back to the next model on overload and stops on client errors", async () => {
    createMessage
      .mockRejectedValueOnce(status(529))
      .mockResolvedValueOnce({ content: [{ type: "text", text: "ok" }] });
    expect(await new ClaudeModel("key", ["a", "b"]).generate(options)).toBe("ok");
    expect(createMessage.mock.calls[1]?.[0].model).toBe("b");
    createMessage.mockReset().mockRejectedValue(status(400, "bad request"));
    await expect(new ClaudeModel("key", ["a", "b"]).generate(options)).rejects.toThrow(
      "bad request",
    );
    expect(createMessage).toHaveBeenCalledTimes(1);
  });

  it("rejects empty answers and an empty model list", async () => {
    createMessage.mockResolvedValue({ content: [] });
    await expect(new ClaudeModel("key").generate(options)).rejects.toThrow(/empty/);
    await expect(new ClaudeModel("key", []).generate(options)).rejects.toThrow(/No Claude model/);
  });
});

describe("GeminiModel", () => {
  it("sends the system prompt, token cap and disables thinking", async () => {
    generateContent.mockResolvedValue({ text: "  hi  " });
    const model = new GeminiModel("key", ["gemini-2.5-flash"]);
    expect(await model.generate({ ...options, jsonSchema: { type: "object" } })).toBe("hi");
    const request = generateContent.mock.calls[0]?.[0];
    expect(request.model).toBe("gemini-2.5-flash");
    expect(request.config).toMatchObject({
      systemInstruction: "sys",
      maxOutputTokens: MAX_OUTPUT_TOKENS.chat,
      thinkingConfig: { thinkingBudget: 0 },
      responseMimeType: "application/json",
    });
  });

  it("uses a thinking level for Gemini 3 models and falls back on overload", async () => {
    expect(minimalThinking("gemini-3.5-flash-lite")).toEqual({ thinkingLevel: "MINIMAL" });
    generateContent.mockRejectedValueOnce(status(503)).mockResolvedValueOnce({ text: "ok" });
    expect(await new GeminiModel("key", ["model-a", "model-b"]).generate(options)).toBe("ok");
    generateContent.mockReset().mockResolvedValue({ text: "" });
    await expect(new GeminiModel("key", ["a"]).generate(options)).rejects.toThrow(/empty/);
    await expect(new GeminiModel("key", []).generate(options)).rejects.toThrow(/No Gemini model/);
  });
});

describe("error classification", () => {
  it("retries overload, quota, retired models and timeouts only", () => {
    expect(isRetryable(status(429))).toBe(true);
    expect(isRetryable(status(529))).toBe(true);
    expect(isRetryable(status(404))).toBe(true);
    expect(isRetryable(new DOMException("slow", "TimeoutError"))).toBe(true);
    expect(isRetryable(status(400))).toBe(false);
    expect(isRetryable(null)).toBe(false);
  });

  it("recognises an exhausted allowance by status or provider message", () => {
    expect(isExhausted(status(429))).toBe(true);
    expect(isExhausted(status(402))).toBe(true);
    expect(
      isExhausted(status(400, "Your credit balance is too low to access the Anthropic API.")),
    ).toBe(true);
    expect(isExhausted(new Error("RESOURCE_EXHAUSTED: quota exceeded"))).toBe(true);
    expect(isExhausted(status(500, "boom"))).toBe(false);
  });
});

describe("daily AI budget", () => {
  it("allows the limit per UTC day and resets at midnight", () => {
    let now = Date.UTC(2026, 10, 28, 23, 0);
    const budget = new DailyBudget(2, () => now);
    expect([budget.take(), budget.take(), budget.take()]).toEqual([true, true, false]);
    expect(budget.remaining).toBe(0);
    now = Date.UTC(2026, 10, 29, 0, 1);
    expect(budget.take()).toBe(true);
    expect(budget.remaining).toBe(1);
  });
});

describe("provider registry", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetModelForTests();
  });

  const configure = (env: Record<string, string>) => {
    for (const name of [
      "ANTHROPIC_API_KEY",
      "GEMINI_API_KEY",
      "AI_PROVIDER",
      "CLAUDE_MODEL",
      "GEMINI_MODEL",
    ]) {
      vi.stubEnv(name, env[name] ?? "");
    }
    resetModelForTests();
    return getModel();
  };

  it("runs engine-only without keys", () => {
    expect(configure({})).toBeNull();
  });

  it("prefers Claude when its key is set, and caches the instance", () => {
    const model = configure({ ANTHROPIC_API_KEY: "a", GEMINI_API_KEY: "g" });
    expect(model?.id).toBe("claude:claude-haiku-5-5");
    expect(getModel()).toBe(model);
    expect(configure({ ANTHROPIC_API_KEY: "a", CLAUDE_MODEL: "claude-haiku-4-5" })?.id).toBe(
      "claude:claude-haiku-4-5",
    );
  });

  it("uses Gemini when it is the only key or explicitly preferred", () => {
    expect(configure({ GEMINI_API_KEY: "g" })?.id).toBe("gemini:gemini-3.5-flash-lite");
    expect(
      configure({
        ANTHROPIC_API_KEY: "a",
        GEMINI_API_KEY: "g",
        AI_PROVIDER: "Gemini",
        GEMINI_MODEL: "gemini-2.5-flash",
      })?.id,
    ).toBe("gemini:gemini-2.5-flash");
  });
});

describe("route modules", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetModelForTests();
  });

  it("health reports the AI by name without leaking configuration", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    resetModelForTests();
    const { GET } = await import("@/app/api/health/route");
    expect(await GET().json()).toEqual({ status: "ok", ai: "offline" });
    vi.stubEnv("ANTHROPIC_API_KEY", "secret-key");
    resetModelForTests();
    const body = JSON.stringify(await GET().json());
    expect(body).toContain("Claude Haiku 5.5");
    expect(body).not.toContain("secret-key");
  });
});
