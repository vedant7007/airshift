import { describeSaving } from "@/lib/air/plan";
import { fieldErrors } from "@/lib/air/profile";
import { grouped, mean, percentOf, shareSaved, whole } from "@/lib/format";
import { z } from "zod";

describe("number formatting", () => {
  it("rounds, groups Indian-style and turns shares into percentages", () => {
    expect(whole(153.4)).toBe("153");
    expect(whole(-0.4)).toBe("0");
    expect(grouped(1372.4)).toBe("1,372");
    expect(grouped(1234567)).toBe("12,34,567");
    expect(percentOf(0.466)).toBe(47);
  });

  it("measures the share a change saves, guarding an empty dose", () => {
    expect(shareSaved(1372, 732)).toBeCloseTo(0.4665, 3);
    expect(shareSaved(0, 0)).toBe(0);
    expect(shareSaved(100, 100)).toBe(0);
  });

  it("averages a list and treats an empty list as zero", () => {
    expect(mean([10, 20, 30])).toBe(20);
    expect(mean([])).toBe(0);
  });

  it("describes a change's saving in words, even for a zero dose", () => {
    const change = { doseBeforeUg: 200, doseAfterUg: 50 };
    expect(
      describeSaving({ ...change, id: "x", kind: "retime", title: "", reason: "", applied: true }),
    ).toBe("150 µg less PM2.5 inhaled (75% lower)");
    expect(
      describeSaving({
        id: "y",
        kind: "purifier",
        title: "",
        reason: "",
        applied: false,
        doseBeforeUg: 0,
        doseAfterUg: 0,
      }),
    ).toBe("0 µg less PM2.5 inhaled (0% lower)");
  });
});

describe("validation errors", () => {
  it("keys each issue by its path, keeps the first message and names root issues 'form'", () => {
    const schema = z
      .object({ km: z.number().min(1, "Too short").max(2, "Too long") })
      .refine(() => false, "Whole form is wrong");
    const result = schema.safeParse({ km: 0 });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrors(result.error)).toEqual({ km: "Too short", form: "Whole form is wrong" });
    }
    const root = z.string().safeParse(5);
    if (!root.success) expect(Object.keys(fieldErrors(root.error))).toEqual(["form"]);
  });
});
