// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Hero } from "@/components/hero/hero";
import { HeroClock } from "@/components/hero/hero-clock";
import { samplePlan } from "@/lib/air/sample";
import { axeViolations } from "./a11y";
import { stubMatchMedia } from "./helpers";

const CYCLE_MS = 3_200;
const caption = () => screen.getByRole("figure").querySelector("figcaption");
const clockName = () => screen.getByRole("img", { name: /^Smog clock/ });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Hero", () => {
  it("renders the headline, facts and the worked example", async () => {
    stubMatchMedia(false);
    const { container } = render(<Hero />);
    expect(
      screen.getByRole("heading", { level: 1, name: /Breathe less\s*of it\./ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /Breathe less/ })).toBeInTheDocument();
    // Each fact label is both the sr-only term and the visible description.
    expect(screen.getAllByText("numbers written by the AI")).toHaveLength(2);
    expect(clockName()).toBeInTheDocument();
    vi.useRealTimers();
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe("HeroClock", () => {
  it("alternates between the usual and the shifted day", () => {
    stubMatchMedia(false);
    const plan = samplePlan();
    if (!plan) throw new Error("bundled sample did not build");
    render(<HeroClock />);
    const usual = Math.round(plan.baseline.total.doseUg).toLocaleString("en-IN");
    const better = Math.round(plan.improved.total.doseUg).toLocaleString("en-IN");

    expect(caption()).toHaveTextContent(/^Usual day/);
    expect(caption()).toHaveTextContent(`Same routine: ${usual} µg → ${better} µg breathed in.`);
    expect(clockName()).toHaveAccessibleName(/^Smog clock, the usual day/);

    act(() => {
      vi.advanceTimersByTime(CYCLE_MS - 1);
    });
    expect(caption()).toHaveTextContent(/^Usual day/);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(caption()).toHaveTextContent(/^Shifted day/);
    expect(clockName()).toHaveAccessibleName(/^Smog clock, the shifted day/);
    act(() => {
      vi.advanceTimersByTime(CYCLE_MS);
    });
    expect(caption()).toHaveTextContent(/^Usual day/);
  });

  it("holds still when the user prefers reduced motion", () => {
    const matchMedia = stubMatchMedia(true);
    render(<HeroClock />);
    expect(matchMedia).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");
    act(() => {
      vi.advanceTimersByTime(CYCLE_MS * 5);
    });
    expect(caption()).toHaveTextContent(/^Usual day/);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops its timer on unmount", () => {
    stubMatchMedia(false);
    const { unmount } = render(<HeroClock />);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
