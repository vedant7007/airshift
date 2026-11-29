import { emissionsReport, isRealistic, weeklyKg } from "@/lib/air/emissions";
import { DEFAULT_FORM, fieldId, orderedErrors, toFormState, validateForm } from "@/lib/air/form";
import { completeDates, dayProfile, localNow, parseOpenMeteo, pickDate } from "@/lib/air/forecast";
import { communityActions, type DayFacts, indoorTips } from "@/lib/air/hacks";
import { householdSchema } from "@/lib/air/profile";
import {
  clearProviderCaches,
  fetchForecast,
  forecastUrl,
  ProviderError,
  reversePlace,
  searchPlaces,
} from "@/lib/air/provider";
import { cleanestWindow, windowLabel, worstWindow } from "@/lib/air/windows";
import { approximatePlace } from "@/lib/http/geo";
import { DELHI_RAW, delhiForecast, HOUSEHOLD_INPUT, makeHousehold } from "../fixtures";

vi.mock("server-only", () => ({}));

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("parseOpenMeteo", () => {
  it("parses the real Delhi response into 72 local hours", () => {
    const forecast = delhiForecast();
    expect(forecast.timezone).toBe("Asia/Kolkata");
    expect(forecast.hours).toHaveLength(72);
    expect(forecast.current?.pm25).toBeGreaterThan(0);
    expect(completeDates(forecast)).toEqual(["2026-11-28", "2026-11-29", "2026-11-30"]);
  });

  it("drops null, negative and malformed hours, and rejects unusable bodies", () => {
    const forecast = parseOpenMeteo({
      latitude: 1,
      longitude: 2,
      timezone: "UTC",
      current: { time: "2026-01-01T00:00", pm2_5: null },
      hourly: {
        time: ["2026-01-01T00:00", "2026-01-01T01:00", "bad", "2026-01-01T03:00"],
        pm2_5: [10, null, 5, -1],
      },
    });
    expect(forecast?.hours).toEqual([
      { date: "2026-01-01", hour: 0, pm25: 10, pm10: null, usAqi: null },
    ]);
    expect(forecast?.current).toBeNull();
    expect(completeDates(forecast!)).toEqual([]);
    expect(dayProfile(forecast!, "2026-01-01")).toBeNull();
    expect(parseOpenMeteo({ hourly: {} })).toBeNull();
    expect(
      parseOpenMeteo({
        latitude: 1,
        longitude: 2,
        timezone: "UTC",
        hourly: { time: [], pm2_5: [] },
      }),
    ).toBeNull();
  });
});

describe("choosing the day", () => {
  it("reads local date and hour in the place's time zone", () => {
    const instant = new Date("2026-11-28T20:30:00Z");
    expect(localNow("Asia/Kolkata", instant)).toEqual({ date: "2026-11-29", hour: 2 });
    expect(localNow("UTC", instant)).toEqual({ date: "2026-11-28", hour: 20 });
  });

  it("plans today before 6 PM, tomorrow after, and honours a requested day", () => {
    const dates = ["2026-11-28", "2026-11-29", "2026-11-30"];
    expect(pickDate(dates, { date: "2026-11-28", hour: 9 })).toBe("2026-11-28");
    expect(pickDate(dates, { date: "2026-11-28", hour: 19 })).toBe("2026-11-29");
    expect(pickDate(dates, { date: "2026-11-28", hour: 9 }, "2026-11-30")).toBe("2026-11-30");
    expect(pickDate(dates, { date: "2026-11-28", hour: 9 }, "2027-01-01")).toBe("2026-11-28");
    expect(pickDate(dates, { date: "2026-12-05", hour: 9 })).toBe("2026-11-30");
    expect(pickDate([], { date: "2026-12-05", hour: 9 })).toBeNull();
  });
});

describe("provider", () => {
  afterEach(() => {
    clearProviderCaches();
    vi.unstubAllEnvs();
  });

  it("requests hourly PM2.5 in local time with rounded coordinates", () => {
    const url = new URL(forecastUrl(28.613_94, 77.209_01));
    expect(url.searchParams.get("latitude")).toBe("28.61");
    expect(url.searchParams.get("hourly")).toBe("pm2_5,pm10,us_aqi");
    expect(url.searchParams.get("timezone")).toBe("auto");
  });

  it("fetches once and serves repeats from the cache", async () => {
    const fetcher = vi.fn().mockResolvedValue(json(DELHI_RAW));
    const first = await fetchForecast(28.61, 77.21, fetcher);
    const second = await fetchForecast(28.61, 77.21, fetcher);
    expect(second).toBe(first);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("turns network failures, error statuses and bad bodies into ProviderError", async () => {
    await expect(
      fetchForecast(1, 1, vi.fn().mockRejectedValue(new TypeError("offline"))),
    ).rejects.toBeInstanceOf(ProviderError);
    await expect(fetchForecast(2, 2, vi.fn().mockResolvedValue(json({}, 500)))).rejects.toThrow(
      /returned an error/,
    );
    await expect(
      fetchForecast(3, 3, vi.fn().mockResolvedValue(json({ nope: true }))),
    ).rejects.toThrow(/incomplete/);
    await expect(
      fetchForecast(4, 4, vi.fn().mockResolvedValue(new Response("not json"))),
    ).rejects.toThrow(/incomplete/);
  });

  it("serves the bundled sample in end-to-end sample mode without the network", async () => {
    vi.stubEnv("AIR_SAMPLE_MODE", "1");
    const fetcher = vi.fn();
    const forecast = await fetchForecast(51.5, -0.1, fetcher);
    expect(fetcher).not.toHaveBeenCalled();
    expect(forecast.timezone).toBe("Asia/Kolkata");
  });

  it("searches places, formats names and caches by query", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      json({
        results: [
          {
            name: "Delhi",
            admin1: "Delhi",
            country: "India",
            country_code: "IN",
            latitude: 28.65,
            longitude: 77.23,
          },
          { name: "Atlantis", latitude: 1, longitude: 2, country_code: "zz" },
        ],
      }),
    );
    const places = await searchPlaces("  Delhi ", fetcher);
    expect(places).toEqual([
      { name: "Delhi, Delhi, India", latitude: 28.65, longitude: 77.23, countryCode: "IN" },
      { name: "Atlantis", latitude: 1, longitude: 2 },
    ]);
    await searchPlaces("delhi", fetcher);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(String(fetcher.mock.calls[0]?.[0])).toContain("name=delhi");
    expect(await searchPlaces("nowhere", vi.fn().mockResolvedValue(json({})))).toEqual([]);
  });
});

describe("emissions", () => {
  it("multiplies the DESNZ factor by a return trip and shares cars", () => {
    expect(weeklyKg("bus", 10, 5)).toBeCloseTo(0.10385 * 10 * 2 * 5);
    expect(weeklyKg("car", 10, 5, 2)).toBeCloseTo((0.16272 * 100) / 2);
    expect(weeklyKg("walk", 10, 5)).toBe(0);
    expect(isRealistic("walk", 3)).toBe(true);
    expect(isRealistic("walk", 3.5)).toBe(false);
    expect(isRealistic("cycle", 11)).toBe(false);
  });

  it("ranks only lower-emission realistic alternatives", () => {
    const report = emissionsReport(makeHousehold());
    expect(report?.current.mode).toBe("two-wheeler");
    expect(report?.alternatives.map((option) => option.mode)).toEqual(["cycle", "metro", "bus"]);
    expect(report?.alternatives[0]?.savedYearlyKg).toBeCloseTo(report?.current.yearlyKg ?? 0);
    expect(emissionsReport(makeHousehold({ commute: null }))).toBeNull();
    const walker = emissionsReport(
      makeHousehold({ commute: { ...HOUSEHOLD_INPUT.commute!, mode: "walk", km: 1 } }),
    );
    expect(walker?.alternatives).toEqual([]);
  });
});

describe("tips", () => {
  const facts: DayFacts = {
    worstBand: "severe",
    ventilateAt: 900,
    ventilatePm25: 77.5,
    peakAt: 1_380,
    peakPm25: 256.1,
    outdoorInPoorAir: true,
  };

  it("matches indoor tips to the home and the day", () => {
    const ids = indoorTips(makeHousehold(), facts).map((tip) => tip.id);
    expect(ids).toEqual(["ventilate", "purifier-buy", "diy-box", "cooking", "wet-clean", "n95"]);
    const smoky = makeHousehold({
      conditions: ["asthma"],
      home: { windowsOpen: false, purifier: true, cookingFuel: "biomass", incense: true },
    });
    const smokyIds = indoorTips(smoky, facts).map((tip) => tip.id);
    expect(smokyIds).toEqual([
      "ventilate",
      "purifier-use",
      "incense",
      "cooking-biomass",
      "wet-clean",
      "n95",
      "asthma",
    ]);
    expect(indoorTips(makeHousehold(), facts)[0]?.impact).toMatch(
      /78 µg\/m³ then.*256 µg\/m³ at 11 PM/,
    );
  });

  it("skips mask advice on cleaner days for healthy adults", () => {
    const calm: DayFacts = { ...facts, worstBand: "moderate", outdoorInPoorAir: false };
    expect(indoorTips(makeHousehold(), calm).some((tip) => tip.id === "n95")).toBe(false);
    expect(
      indoorTips(makeHousehold({ children: true }), calm).some((tip) => tip.id === "n95"),
    ).toBe(true);
  });

  it("adds carpooling only for car commuters", () => {
    expect(communityActions(makeHousehold()).map((tip) => tip.id)).toEqual([
      "no-burning",
      "no-idling",
    ]);
    const car = makeHousehold({ commute: { ...HOUSEHOLD_INPUT.commute!, mode: "car" } });
    expect(communityActions(car).map((tip) => tip.id)).toContain("carpool");
  });
});

describe("clean and dirty windows", () => {
  const hourly: number[] = Array.from({ length: 24 }, (_, hour) =>
    hour >= 14 && hour < 17 ? 40 : 200,
  );
  hourly[22] = 400;

  it("finds the cleanest waking stretch and the worst stretch of the day", () => {
    expect(cleanestWindow(hourly)).toEqual({ start: 14, length: 2, mean: 40 });
    expect(worstWindow(hourly)?.start).toBe(20);
    expect(worstWindow(hourly)?.mean).toBeCloseTo((200 + 400 + 200) / 3);
  });

  it("keeps the cleanest window inside waking hours even if the night is cleaner", () => {
    const night = Array.from({ length: 24 }, (_, hour) => (hour < 5 ? 5 : 100));
    expect(cleanestWindow(night)?.start).toBeGreaterThanOrEqual(6);
  });

  it("labels windows in plain clock words", () => {
    expect(windowLabel({ start: 14, length: 2, mean: 0 })).toBe("2 PM to 4 PM");
    expect(windowLabel({ start: 21, length: 3, mean: 0 })).toBe("9 PM to midnight");
    expect(windowLabel({ start: 10, length: 2, mean: 0 })).toBe("10 AM to noon");
    expect(windowLabel({ start: 0, length: 1, mean: 0 })).toBe("midnight to 1 AM");
  });

  it("returns null when the range is too short for the window", () => {
    expect(cleanestWindow(hourly, 3, 20, 22)).toBeNull();
  });
});

describe("household form", () => {
  it("requires a place and explains each field in plain words", () => {
    const result = validateForm({
      ...DEFAULT_FORM,
      commuteKm: "",
      leaveAt: "25:00",
      exerciseMinutes: "5",
    });
    expect(result.ok).toBe(false);
    const errors = result.ok ? {} : result.errors;
    expect(errors.place).toBe("Choose a place from the list, or use your location.");
    expect(errors["commute.km"]).toMatch(/0.5 and 100 km/);
    expect(errors["commute.leaveAt"]).toMatch(/time you leave/);
    expect(errors["exercise.minutes"]).toMatch(/10 to 120/);
    expect(orderedErrors(errors).map(([key]) => key)).toEqual([
      "place",
      "exercise.minutes",
      "commute.km",
      "commute.leaveAt",
    ]);
    expect(fieldId("commute.km")).toBe("field-commute-km");
  });

  it("rejects returning before leaving", () => {
    const result = validateForm({
      ...DEFAULT_FORM,
      place: HOUSEHOLD_INPUT.place,
      returnAt: "08:00",
    });
    expect(result.ok ? {} : result.errors).toEqual({
      "commute.returnAt": "Enter a return time after you leave.",
    });
  });

  it("round-trips a household through the form", () => {
    const household = makeHousehold({
      commute: { ...HOUSEHOLD_INPUT.commute!, mode: "car", carOccupants: 3 },
    });
    const result = validateForm(toFormState(household));
    expect(result.ok && result.household).toEqual(household);
    const minimal = householdSchema.parse({ ...HOUSEHOLD_INPUT, commute: null, exercise: null });
    expect(toFormState(minimal).commutes).toBe(false);
    expect(validateForm(toFormState(minimal)).ok).toBe(true);
  });

  it("cleans control characters from free text and caps length", () => {
    const household = householdSchema.safeParse({
      ...HOUSEHOLD_INPUT,
      notes: "line1\u0000\n\tline2   ",
    });
    expect(household.success && household.data.notes).toBe("line1 line2");
    expect(householdSchema.safeParse({ ...HOUSEHOLD_INPUT, notes: "x".repeat(301) }).success).toBe(
      false,
    );
  });
});

describe("reverse geocoding", () => {
  afterEach(() => {
    clearProviderCaches();
    vi.unstubAllEnvs();
  });

  it("names the town at a point, identifies itself and caches by rounded point", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      json({
        address: {
          city: "Hyderabad",
          state: "Telangana",
          country: "India",
          country_code: "in",
        },
      }),
    );
    const place = await reversePlace(17.385, 78.4867, fetcher);
    expect(place).toEqual({
      name: "Hyderabad, Telangana, India",
      latitude: 17.385,
      longitude: 78.4867,
      countryCode: "IN",
    });
    await reversePlace(17.3851, 78.4868, fetcher);
    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("lat=17.39");
    expect(url).toContain("zoom=10");
    expect((init.headers as Record<string, string>)["User-Agent"]).toMatch(/^AirShift/);
  });

  it("uses a town or county when there is no city", async () => {
    const town = vi.fn().mockResolvedValue(json({ address: { town: "Leh", country: "India" } }));
    expect((await reversePlace(34.16, 77.58, town)).name).toBe("Leh, India");
    const county = vi.fn().mockResolvedValue(json({ address: { county: "Nowhere County" } }));
    expect((await reversePlace(10, 10, county)).name).toBe("Nowhere County");
  });

  it("falls back to a coordinate name when the service fails or knows nothing", async () => {
    const down = vi.fn().mockRejectedValue(new TypeError("offline"));
    expect((await reversePlace(12.345, 67.891, down)).name).toBe("Near 12.35°, 67.89°");
    const empty = vi.fn().mockResolvedValue(json({ error: "Unable to geocode" }));
    expect((await reversePlace(-1, -1, empty)).name).toBe("Near -1.00°, -1.00°");
    vi.stubEnv("AIR_SAMPLE_MODE", "1");
    const unused = vi.fn();
    expect((await reversePlace(5, 5, unused)).name).toBe("Near 5.00°, 5.00°");
    expect(unused).not.toHaveBeenCalled();
  });
});

describe("approximate location from the platform", () => {
  const headers = (values: Record<string, string>): Headers => new Headers(values);

  it("reads Vercel's city headers into a place", () => {
    expect(
      approximatePlace(
        headers({
          "x-vercel-ip-city": "S%C3%A3o%20Paulo",
          "x-vercel-ip-country": "BR",
          "x-vercel-ip-latitude": "-23.55",
          "x-vercel-ip-longitude": "-46.63",
        }),
      ),
    ).toEqual({
      name: "São Paulo, Brazil",
      latitude: -23.55,
      longitude: -46.63,
      countryCode: "BR",
      approximate: true,
    });
  });

  it("returns null off the platform or with unusable values", () => {
    expect(approximatePlace(headers({}))).toBeNull();
    expect(
      approximatePlace(
        headers({
          "x-vercel-ip-latitude": "91",
          "x-vercel-ip-longitude": "0",
          "x-vercel-ip-city": "X",
        }),
      ),
    ).toBeNull();
    expect(
      approximatePlace(headers({ "x-vercel-ip-latitude": "10", "x-vercel-ip-longitude": "10" })),
    ).toBeNull();
    expect(
      approximatePlace(
        headers({
          "x-vercel-ip-latitude": "10",
          "x-vercel-ip-longitude": "10",
          "x-vercel-ip-city": "%E0%A4",
        }),
      ),
    ).toBeNull();
  });

  it("names the city alone when the country code is not usable", () => {
    expect(
      approximatePlace(
        headers({
          "x-vercel-ip-latitude": "1",
          "x-vercel-ip-longitude": "2",
          "x-vercel-ip-city": "Atlantis",
          "x-vercel-ip-country": "??",
        }),
      )?.name,
    ).toBe("Atlantis");
  });
});
