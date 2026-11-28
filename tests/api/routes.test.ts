import { clearCoachCache } from "@/lib/ai/coach";
import type { TextModel } from "@/lib/ai/model";
import { ProviderError } from "@/lib/air/provider";
import { MAX_BODY_BYTES } from "@/lib/http/api";
import {
  createAssistantHandler,
  createPlacesHandler,
  createPlanHandler,
} from "@/lib/http/handlers";
import { SlidingWindowRateLimiter } from "@/lib/security/rate-limit";
import { delhiForecast, HOUSEHOLD_INPUT } from "../fixtures";

vi.mock("server-only", () => ({}));

const ORIGIN = "http://localhost:3000";
/** Saturday 28 Nov 2026, 10 AM in India: the planner should pick that same day. */
const NOW = () => new Date("2026-11-28T04:30:00Z");
const forecast = vi.fn(() => Promise.resolve(delhiForecast()));
const limiter = () => new SlidingWindowRateLimiter(100, 60_000);

function post(path: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const planHandler = (model: TextModel | null = null) =>
  createPlanHandler({ model: () => model, forecast, now: NOW, limiter: limiter() });

beforeEach(() => {
  clearCoachCache();
  forecast.mockClear();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("POST /api/plan", () => {
  it("returns the forecast day and engine coaching offline", async () => {
    const response = await planHandler()(post("/api/plan", HOUSEHOLD_INPUT));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body.date).toBe("2026-11-28");
    expect(body.hourly).toHaveLength(24);
    expect(body.dates).toEqual(["2026-11-28", "2026-11-29", "2026-11-30"]);
    expect(body.timezone).toBe("Asia/Kolkata");
    expect(body.ai).toBe("offline");
    expect(body.coaching.source).toBe("engine");
    expect(body.current.pm25).toBeGreaterThan(0);
    expect(forecast).toHaveBeenCalledWith(28.6139, 77.209);
  });

  it("plans the requested day and uses Gemini when configured", async () => {
    const model: TextModel = {
      id: "fake",
      label: "Fake AI",
      generate: () =>
        Promise.resolve(
          JSON.stringify({
            headline: "Breathe easy",
            briefing: "Afternoon is cleanest.",
            whys: [],
          }),
        ),
    };
    const response = await planHandler(model)(
      post("/api/plan", { ...HOUSEHOLD_INPUT, date: "2026-11-30" }),
    );
    const body = await response.json();
    expect(body.date).toBe("2026-11-30");
    expect(body.ai).toBe("ok");
    expect(body.coaching.headline).toBe("Breathe easy");
  });

  it("validates the household with field messages", async () => {
    const response = await planHandler()(
      post("/api/plan", {
        ...HOUSEHOLD_INPUT,
        age: "toddler",
        commute: { ...HOUSEHOLD_INPUT.commute, km: 500 },
      }),
    );
    expect(response.status).toBe(422);
    const body = await response.json();
    expect(body.error.code).toBe("validation_failed");
    expect(Object.keys(body.error.fields)).toEqual(expect.arrayContaining(["age", "commute.km"]));
  });

  it("rejects cross-site, non-JSON, malformed and oversized requests", async () => {
    const handler = planHandler();
    expect(
      (await handler(post("/api/plan", HOUSEHOLD_INPUT, { origin: "https://evil.example" })))
        .status,
    ).toBe(403);
    expect(
      (await handler(post("/api/plan", HOUSEHOLD_INPUT, { "content-type": "text/plain" }))).status,
    ).toBe(415);
    expect((await handler(post("/api/plan", "{nope"))).status).toBe(400);
    expect((await handler(post("/api/plan", { notes: "x".repeat(MAX_BODY_BYTES) }))).status).toBe(
      413,
    );
    expect(
      (
        await handler(
          post("/api/plan", HOUSEHOLD_INPUT, { "content-length": String(MAX_BODY_BYTES + 1) }),
        )
      ).status,
    ).toBe(413);
  });

  it("rate limits per client with Retry-After", async () => {
    const handler = createPlanHandler({
      forecast,
      now: NOW,
      limiter: new SlidingWindowRateLimiter(1, 60_000),
    });
    expect((await handler(post("/api/plan", HOUSEHOLD_INPUT))).status).toBe(200);
    const limited = await handler(post("/api/plan", HOUSEHOLD_INPUT));
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("reports provider outages as 502 without leaking details", async () => {
    const down = createPlanHandler({
      forecast: () =>
        Promise.reject(new ProviderError("The air quality service could not be reached.")),
      limiter: limiter(),
    });
    const response = await down(post("/api/plan", HOUSEHOLD_INPUT));
    expect(response.status).toBe(502);
    expect((await response.json()).error.code).toBe("provider_unavailable");
  });

  it("reports a forecast with no complete day", async () => {
    const empty = { ...delhiForecast(), hours: delhiForecast().hours.slice(0, 10) };
    const handler = createPlanHandler({
      forecast: () => Promise.resolve(empty),
      limiter: limiter(),
    });
    const response = await handler(post("/api/plan", HOUSEHOLD_INPUT));
    expect(response.status).toBe(502);
    expect((await response.json()).error.code).toBe("forecast_incomplete");
  });

  it("does not swallow programming errors", async () => {
    const broken = createPlanHandler({
      forecast: () => Promise.reject(new TypeError("bug")),
      limiter: limiter(),
    });
    await expect(broken(post("/api/plan", HOUSEHOLD_INPUT))).rejects.toThrow("bug");
  });
});

describe("POST /api/assistant", () => {
  const handler = createAssistantHandler({ forecast, now: NOW, limiter: limiter() });

  it("answers from the recomputed plan", async () => {
    const response = await handler(
      post("/api/assistant", {
        household: HOUSEHOLD_INPUT,
        message: "When can I go for a run?",
        history: [],
      }),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.source).toBe("engine");
    expect(body.reply).toMatch(/cleanest daytime hour/);
  });

  it("validates the message and history", async () => {
    expect(
      (await handler(post("/api/assistant", { household: HOUSEHOLD_INPUT, message: "   " })))
        .status,
    ).toBe(422);
    const history = Array.from({ length: 7 }, () => ({ role: "user", content: "hi" }));
    expect(
      (await handler(post("/api/assistant", { household: HOUSEHOLD_INPUT, message: "q", history })))
        .status,
    ).toBe(422);
  });

  it("surfaces provider outages", async () => {
    const down = createAssistantHandler({
      forecast: () => Promise.reject(new ProviderError("down")),
      limiter: limiter(),
    });
    expect(
      (await down(post("/api/assistant", { household: HOUSEHOLD_INPUT, message: "q" }))).status,
    ).toBe(502);
  });
});

describe("GET /api/places", () => {
  const get = (query: string, headers: Record<string, string> = {}) =>
    new Request(`${ORIGIN}/api/places?q=${encodeURIComponent(query)}`, {
      headers: { origin: ORIGIN, ...headers },
    });

  it("returns matching places", async () => {
    const places = vi.fn(() =>
      Promise.resolve([{ name: "Delhi, India", latitude: 28.6, longitude: 77.2 }]),
    );
    const response = await createPlacesHandler({ places, limiter: limiter() })(get("Delhi"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      places: [{ name: "Delhi, India", latitude: 28.6, longitude: 77.2 }],
    });
    expect(places).toHaveBeenCalledWith("Delhi");
  });

  it("validates length, origin and provider failures", async () => {
    const places = vi.fn(() => Promise.reject(new ProviderError("down")));
    const handler = createPlacesHandler({ places, limiter: limiter() });
    expect((await handler(get("D"))).status).toBe(422);
    expect((await handler(get("x".repeat(81)))).status).toBe(422);
    expect((await handler(get("Delhi", { origin: "https://evil.example" }))).status).toBe(403);
    expect((await handler(get("Delhi"))).status).toBe(502);
  });
});

describe("route modules", () => {
  it("export handlers on the Node.js runtime", async () => {
    const plan = await import("@/app/api/plan/route");
    const assistant = await import("@/app/api/assistant/route");
    const places = await import("@/app/api/places/route");
    expect(typeof plan.POST).toBe("function");
    expect(typeof assistant.POST).toBe("function");
    expect(typeof places.GET).toBe("function");
    expect(places.runtime).toBe("nodejs");
    expect(plan.dynamic).toBe("force-dynamic");
  });
});
