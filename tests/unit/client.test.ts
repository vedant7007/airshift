import { ApiError, askAssistant, findPlaces, requestPlan } from "@/lib/client/api";
import { restoreSaved } from "@/lib/client/saved";
import { errorMessage, errorStatus, isAbortError, isTimeoutOrAbort } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { DELHI_DATE, delhiDay, makeHousehold } from "../fixtures";

const household = makeHousehold();
const response = {
  date: DELHI_DATE,
  hourly: delhiDay(),
  coaching: { headline: "H", briefing: "B", whys: {}, source: "engine", by: "the AirShift engine" },
  ai: "offline",
  dates: [DELHI_DATE],
  timezone: "Asia/Kolkata",
  current: { pm25: 190, usAqi: 254 },
};

const reply = (body: unknown, status = 200) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

afterEach(() => vi.unstubAllGlobals());

describe("client api", () => {
  it("validates plan responses", async () => {
    vi.stubGlobal("fetch", reply(response));
    await expect(requestPlan(household)).resolves.toEqual(response);
    vi.stubGlobal("fetch", reply({ ...response, hourly: [1, 2] }));
    await expect(requestPlan(household)).rejects.toBeInstanceOf(ApiError);
  });

  it("surfaces server errors with field messages", async () => {
    vi.stubGlobal(
      "fetch",
      reply({ error: { message: "Some details need fixing.", fields: { age: "Invalid" } } }, 422),
    );
    await expect(requestPlan(household)).rejects.toMatchObject({
      status: 422,
      fields: { age: "Invalid" },
    });
    vi.stubGlobal("fetch", reply(null, 502));
    await expect(requestPlan(household)).rejects.toMatchObject({
      status: 502,
      message: "Something went wrong. Please try again.",
    });
  });

  it("validates assistant answers and place lists", async () => {
    vi.stubGlobal("fetch", reply({ reply: "Go at 3 PM.", source: "ai" }));
    await expect(askAssistant(household, [], "When?")).resolves.toEqual({
      reply: "Go at 3 PM.",
      source: "ai",
    });
    const places = { places: [{ name: "Delhi", latitude: 28.6, longitude: 77.2 }] };
    const fetchPlaces = reply(places);
    vi.stubGlobal("fetch", fetchPlaces);
    await expect(findPlaces("New Delhi")).resolves.toEqual(places.places);
    expect(String(fetchPlaces.mock.calls[0]?.[0])).toBe("/api/places?q=New%20Delhi");
  });
});

describe("saved state", () => {
  it("restores only fully valid storage", () => {
    expect(restoreSaved({ household, response })?.response.date).toBe(DELHI_DATE);
    expect(restoreSaved({ household, response: { ...response, hourly: "x" } })).toBeNull();
    expect(restoreSaved(null)).toBeNull();
  });
});

describe("errors and logging", () => {
  it("reads unknown thrown values safely", () => {
    expect(errorMessage(new Error("boom"))).toBe("boom");
    expect(errorMessage("text")).toBe("text");
    expect(errorMessage({}, "fallback")).toBe("fallback");
    expect(isAbortError(new DOMException("stop", "AbortError"))).toBe(true);
    expect(isTimeoutOrAbort(new DOMException("slow", "TimeoutError"))).toBe(true);
    expect(errorStatus({ status: 503 })).toBe(503);
    expect(errorStatus({ status: "503" })).toBeUndefined();
  });

  it("writes one JSON line per event", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    logger.warn("a.b", { n: 1 });
    logger.error("c.d");
    expect(JSON.parse(String(warn.mock.calls[0]?.[0]))).toMatchObject({
      level: "warn",
      event: "a.b",
      n: 1,
    });
    expect(JSON.parse(String(error.mock.calls[0]?.[0]))).toMatchObject({
      level: "error",
      event: "c.d",
    });
  });
});
