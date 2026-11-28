import { bandFor, isAtLeast, PM25_BANDS } from "@/lib/air/categories";
import { buildDay, commuteSetting, fillDay, isCommuteDay, legMinutes } from "@/lib/air/day";
import { type Activity, blockExposure, dayExposure } from "@/lib/air/exposure";
import { bestStart, commuteAs, type OptimiseContext } from "@/lib/air/optimize";
import { buildPlan, describeSaving } from "@/lib/air/plan";
import {
  CIGARETTE_EQUIVALENT_UG_M3_DAY,
  CLOSED_INFILTRATION,
  exposureFactor,
  inhalationRate,
  PURIFIER_REDUCTION,
} from "@/lib/air/science";
import { clock, friendlyTime, overlaps, parseClock, weekdayName } from "@/lib/air/time";
import { DELHI_DATE, delhiDay, flatDay, makeHousehold } from "../fixtures";

const MONDAY = "2026-11-30";
const SUNDAY = "2026-11-29";

const block = (overrides: Partial<Activity> = {}): Activity => ({
  id: "b",
  kind: "exercise",
  label: "Workout outdoors",
  start: 360,
  duration: 60,
  intensity: "moderate",
  setting: "outdoor",
  purifier: false,
  ...overrides,
});

describe("weekdayName", () => {
  it("names the planned day without depending on the server time zone", () => {
    expect(weekdayName("2026-11-29")).toBe("Sunday");
    expect(weekdayName("2026-11-30")).toBe("Monday");
  });
});

describe("science constants", () => {
  it("converts EPA Table 6-2 rates to cubic metres per hour", () => {
    expect(inhalationRate("adult", "moderate")).toBeCloseTo(1.56);
    expect(inhalationRate("adult", "sleep")).toBeCloseTo(0.258);
    expect(inhalationRate("child", "high")).toBeCloseTo(2.52);
    expect(inhalationRate("older", "light")).toBeCloseTo(0.72);
  });

  it("lets in outdoor air fully outdoors, 55% indoors shut, less with a purifier", () => {
    expect(exposureFactor("outdoor", true)).toBe(1);
    expect(exposureFactor("indoor-open", true)).toBe(1);
    expect(exposureFactor("indoor-closed", false)).toBe(CLOSED_INFILTRATION);
    expect(exposureFactor("vehicle-closed", true)).toBe(CLOSED_INFILTRATION);
    expect(exposureFactor("indoor-closed", true)).toBeCloseTo(
      CLOSED_INFILTRATION * (1 - PURIFIER_REDUCTION),
    );
  });
});

describe("NAQI bands", () => {
  it.each([
    [0, "good"],
    [30, "good"],
    [30.4, "good"],
    [30.6, "satisfactory"],
    [60, "satisfactory"],
    [61, "moderate"],
    [90, "moderate"],
    [91, "poor"],
    [120, "poor"],
    [121, "very-poor"],
    [250, "very-poor"],
    [251, "severe"],
    [900, "severe"],
  ])("%d µg/m³ is %s", (pm25, band) => {
    expect(bandFor(pm25).band).toBe(band);
  });

  it("treats negatives as clean, NaN as worst, and compares thresholds", () => {
    expect(bandFor(-5).band).toBe("good");
    expect(bandFor(Number.NaN).band).toBe("severe");
    expect(isAtLeast(95, "poor")).toBe(true);
    expect(isAtLeast(85, "poor")).toBe(false);
    expect(PM25_BANDS).toHaveLength(6);
  });
});

describe("time helpers", () => {
  it("formats and parses clock times", () => {
    expect(clock(0)).toBe("00:00");
    expect(clock(1_440)).toBe("24:00");
    expect(clock(390)).toBe("06:30");
    expect(friendlyTime(0)).toBe("12 AM");
    expect(friendlyTime(390)).toBe("6:30 AM");
    expect(friendlyTime(720)).toBe("12 PM");
    expect(friendlyTime(900)).toBe("3 PM");
    expect(parseClock("18:05")).toBe(1_085);
    expect(parseClock("24:00")).toBeNull();
    expect(parseClock("7:00")).toBeNull();
    expect(overlaps([0, 60], [60, 120])).toBe(false);
    expect(overlaps([0, 61], [60, 120])).toBe(true);
  });
});

describe("exposure", () => {
  it("integrates exactly over a flat day", () => {
    const result = blockExposure(block(), flatDay(100), "adult");
    expect(result.outdoorMean).toBe(100);
    expect(result.exposure).toBe(100);
    expect(result.doseUg).toBeCloseTo(100 * 1.56);
  });

  it("splits a block across hours by minutes", () => {
    const profile = flatDay(0);
    profile[6] = 100;
    profile[7] = 200;
    const result = blockExposure(block({ start: 390, duration: 60 }), profile, "adult");
    expect(result.outdoorMean).toBe(150);
  });

  it("returns zero for an empty block", () => {
    expect(blockExposure(block({ duration: 0 }), flatDay(80), "adult").breathedMean).toBe(0);
  });

  it("converts a 24-hour day at 22 µg/m³ to one cigarette", () => {
    const day = [block({ start: 0, duration: 1_440, intensity: "sedentary" })];
    const total = dayExposure(day, flatDay(CIGARETTE_EQUIVALENT_UG_M3_DAY), "adult");
    expect(total.cigarettes).toBeCloseTo(1);
    expect(total.breathedMean).toBeCloseTo(22);
    expect(dayExposure([], flatDay(10), "adult").breathedMean).toBe(0);
  });
});

describe("building the day", () => {
  it("counts commuting days from Monday", () => {
    expect(isCommuteDay(MONDAY, 5)).toBe(true);
    expect(isCommuteDay(SUNDAY, 5)).toBe(false);
    expect(isCommuteDay(SUNDAY, 7)).toBe(true);
    expect(isCommuteDay("2026-12-05", 5)).toBe(false);
  });

  it("estimates leg time at urban speeds, never under 5 minutes", () => {
    expect(legMinutes("two-wheeler", 8)).toBe(20);
    expect(legMinutes("walk", 0.2)).toBe(5);
    expect(commuteSetting("cycle")).toBe("outdoor");
    expect(commuteSetting("metro")).toBe("vehicle-closed");
  });

  it("covers exactly 24 hours without overlaps on a commuting day", () => {
    const { activities, conflicts } = buildDay(makeHousehold(), MONDAY);
    expect(conflicts).toEqual([]);
    expect(activities.reduce((sum, activity) => sum + activity.duration, 0)).toBe(1_440);
    for (let index = 1; index < activities.length; index += 1) {
      const previous = activities[index - 1];
      const current = activities[index];
      expect(current?.start).toBe((previous?.start ?? 0) + (previous?.duration ?? 0));
    }
    expect(activities.map((activity) => activity.id)).toEqual(
      expect.arrayContaining([
        "commute-out",
        "work",
        "commute-back",
        "exercise",
        "walk",
        "cooking",
        "sleep-night",
      ]),
    );
  });

  it("skips the commute and school run at the weekend", () => {
    const ids = buildDay(makeHousehold({ schoolRun: true }), SUNDAY).activities.map((a) => a.id);
    expect(ids).not.toContain("commute-out");
    expect(ids).not.toContain("school-run");
    const weekday = buildDay(makeHousehold({ schoolRun: true }), MONDAY).activities.map(
      (a) => a.id,
    );
    expect(weekday).toContain("school-run");
  });

  it("reports clashes instead of silently dropping blocks", () => {
    const household = makeHousehold({ exercise: { at: 545, minutes: 30 } });
    const { conflicts, activities } = buildDay(household, MONDAY);
    expect(conflicts[0]).toMatch(/Workout outdoors at 09:05 clashes with commute out/);
    expect(activities.some((activity) => activity.id === "exercise")).toBe(false);
  });

  it("schedules outdoor work without a commute and wakes early for an early commute", () => {
    const outdoor = buildDay(makeHousehold({ commute: null, worksOutdoors: true }), MONDAY);
    expect(outdoor.activities.find((a) => a.id === "work")?.setting).toBe("outdoor");
    const early = buildDay(
      makeHousehold({
        commute: {
          mode: "metro",
          km: 10,
          daysPerWeek: 5,
          leaveAt: 300,
          returnAt: 900,
          flexible: true,
          carOccupants: 1,
        },
        exercise: null,
      }),
      MONDAY,
    );
    expect(early.activities.find((a) => a.id === "sleep-night")?.duration).toBe(300);
    expect(early.activities.find((a) => a.id === "commute-out")?.window).toEqual({
      earliest: 240,
      latest: 360,
    });
  });

  it("applies the home's windows and purifier to home blocks only", () => {
    const shut = buildDay(
      makeHousehold({
        home: { windowsOpen: false, purifier: true, cookingFuel: "lpg", incense: false },
      }),
      SUNDAY,
    );
    const home = shut.activities.filter((a) => a.kind === "home" || a.kind === "sleep");
    expect(home.every((a) => a.setting === "indoor-closed" && a.purifier)).toBe(true);
    expect(shut.activities.find((a) => a.id === "exercise")?.purifier).toBe(false);
    expect(fillDay(makeHousehold(), [])).toHaveLength(1);
  });
});

describe("optimising", () => {
  const context = (profile: number[], household = makeHousehold()): OptimiseContext => ({
    household,
    profile,
    age: "adult",
    sensitive: false,
  });

  it("moves a flexible block to its cleanest allowed slot, avoiding other blocks", () => {
    const profile = flatDay(200);
    profile[14] = 40;
    profile[15] = 40;
    const workout = block({ start: 360, duration: 45, window: { earliest: 300, latest: 1_215 } });
    expect(bestStart(context(profile), workout, [])).toBe(840);
    const meeting = block({ id: "m", start: 830, duration: 120 });
    expect(bestStart(context(profile), workout, [meeting])).not.toBe(840);
    expect(bestStart(context(profile), block({ window: undefined }), [])).toBe(360);
  });

  it("keeps the original time on ties", () => {
    const workout = block({ start: 600, duration: 30, window: { earliest: 300, latest: 900 } });
    expect(bestStart(context(flatDay(100)), workout, [])).toBe(600);
  });

  it("recomputes commute legs for another mode", () => {
    const legs = [block({ kind: "commute", setting: "outdoor", duration: 20 })];
    const metro = commuteAs(legs, "metro", 8);
    expect(metro[0]?.setting).toBe("vehicle-closed");
    expect(metro[0]?.duration).toBe(legMinutes("metro", 8));
    expect(metro[0]?.intensity).toBe("sedentary");
  });
});

describe("buildPlan on a real Delhi forecast", () => {
  const plan = buildPlan(makeHousehold(), DELHI_DATE, delhiDay());

  it("re-times the Sunday workout into the afternoon dip and saves dose", () => {
    const retime = plan.changes.find((change) => change.id === "retime-exercise");
    expect(retime?.title).toBe("Move workout outdoors from 6:30 AM to 3 PM");
    expect(retime?.reason).toMatch(/PM2.5 averages 78 µg\/m³ then, against 196 µg\/m³ at 6:30 AM/);
    expect(plan.improved.total.doseUg).toBeLessThan(plan.baseline.total.doseUg);
    expect(plan.saved.share).toBeGreaterThan(0.3);
    expect(plan.saved.cigarettes).toBeGreaterThan(0);
  });

  it("only counts applied changes in the improved day", () => {
    const optional = plan.changes.filter((change) => !change.applied).map((change) => change.id);
    expect(optional).toContain("purifier");
    expect(plan.improved.blocks.some((b) => b.purifier)).toBe(false);
  });

  it("summarises the day against WHO and NAQI", () => {
    expect(plan.day.mean).toBeCloseTo(173.475, 2);
    expect(plan.day.whoMultiple).toBeCloseTo(173.475 / 15, 2);
    expect(plan.day.worst.band).toBe("severe");
    expect(plan.day.facts.ventilateAt).toBe(900);
    expect(plan.day.facts.peakAt).toBe(1_380);
    expect(plan.bands).toHaveLength(24);
    expect(plan.tips.map((tip) => tip.id)).toContain("ventilate");
    expect(describeSaving(plan.changes[0] ?? plan.changes[1]!)).toMatch(/µg less PM2.5 inhaled/);
  });

  it("moves exercise indoors when even the best slot is poor", () => {
    const smoggy = buildPlan(makeHousehold(), MONDAY, flatDay(180));
    expect(smoggy.changes.some((change) => change.kind === "indoors")).toBe(true);
    const indoors = smoggy.improved.blocks.find((b) => b.id === "exercise");
    expect(indoors?.setting).toBe("indoor-closed");
    expect(indoors?.label).toBe("Workout indoors");
  });

  it("suggests an enclosed commute only for open-air commuting in poor air", () => {
    const smoggy = buildPlan(makeHousehold(), MONDAY, flatDay(150));
    expect(smoggy.changes.find((c) => c.id === "commute-mode")?.title).toBe(
      "On smog days, take the metro instead",
    );
    const clean = buildPlan(makeHousehold(), MONDAY, flatDay(20));
    expect(clean.changes.some((c) => c.id === "commute-mode")).toBe(false);
    expect(clean.changes.some((c) => c.kind === "indoors")).toBe(false);
  });

  it("lowers the outdoor threshold for sensitive groups", () => {
    const moderate = flatDay(75);
    const adult = buildPlan(makeHousehold(), SUNDAY, moderate);
    const asthma = buildPlan(makeHousehold({ conditions: ["asthma"] }), SUNDAY, moderate);
    expect(adult.changes.some((c) => c.kind === "indoors")).toBe(false);
    expect(asthma.changes.some((c) => c.kind === "indoors")).toBe(true);
  });

  it("skips window and purifier advice that the home already follows", () => {
    const ready = buildPlan(
      makeHousehold({
        home: { windowsOpen: false, purifier: true, cookingFuel: "electric", incense: false },
      }),
      SUNDAY,
      delhiDay(),
    );
    expect(ready.changes.some((c) => c.id === "windows" || c.id === "purifier")).toBe(false);
  });
});
