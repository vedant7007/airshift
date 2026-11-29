// @vitest-environment jsdom
import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HourStrip, hourReadout } from "@/components/air/hour-strip";
import { HouseholdForm } from "@/components/household/household-form";
import { DayTimeline } from "@/components/plan/day-timeline";
import { PLAN_SECTIONS, SectionNav } from "@/components/plan/section-nav";
import { CountUp } from "@/components/ui/count-up";
import { useCountUp } from "@/hooks/use-count-up";
import { useInView } from "@/hooks/use-in-view";
import { applyPreset, DEFAULT_FORM, FORM_PRESETS, validateForm } from "@/lib/air/form";
import { buildPlan } from "@/lib/air/plan";
import type { Household } from "@/lib/air/profile";
import { DELHI_DATE, delhiDay, makeHousehold } from "../fixtures";
import { axeViolations } from "./a11y";
import { NEW_DELHI, stubMatchMedia } from "./helpers";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("HourStrip exploring", () => {
  const hourly = delhiDay();

  it("starts on the hour now and reads out any hour picked with the slider", () => {
    render(<HourStrip hourly={hourly} nowHour={10} label="Today" explorable />);
    const slider = screen.getByRole("slider", { name: "Check any hour" });
    expect(slider).toHaveValue("10");
    expect(slider).toHaveAttribute("aria-valuetext", hourReadout(hourly, 10));
    expect(screen.getByRole("status")).toHaveTextContent(hourReadout(hourly, 10));
    fireEvent.change(slider, { target: { value: "15" } });
    expect(screen.getByRole("status")).toHaveTextContent(hourReadout(hourly, 15));
    expect(hourReadout(hourly, 15)).toBe("3 PM: 78 µg/m³, Moderate");
  });

  it("follows the pointer across the bars", () => {
    render(<HourStrip hourly={hourly} label="Today" explorable initialHour={2} />);
    const chart = screen.getByRole("img", { name: "Today" });
    chart.getBoundingClientRect = () => new DOMRect(0, 0, 240, 72);
    fireEvent.pointerMove(chart, { clientX: 125 });
    expect(screen.getByRole("slider")).toHaveValue("12");
    fireEvent.pointerDown(chart, { clientX: 9_999 });
    expect(screen.getByRole("slider")).toHaveValue("23");
  });

  it("starts on the cleanest hour when there is no 'now', and stays static unless explorable", () => {
    const flat = Array.from({ length: 24 }, (_, hour) => (hour === 14 ? 20 : 100));
    const { rerender } = render(<HourStrip hourly={flat} label="Day" explorable />);
    expect(screen.getByRole("slider")).toHaveValue("14");
    rerender(<HourStrip hourly={flat} label="Day" />);
    expect(screen.queryByRole("slider")).not.toBeInTheDocument();
    fireEvent.pointerMove(screen.getByRole("img", { name: "Day" }), { clientX: 10 });
  });
});

describe("CountUp", () => {
  it("shows the value at once without animation support", () => {
    render(<CountUp value={1372} from={0} />);
    expect(screen.getByText("1,372")).toBeInTheDocument();
  });

  it("animates from the start value to the target, then settles on one label", () => {
    stubMatchMedia(false);
    let now = 0;
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.spyOn(performance, "now").mockReturnValue(0);
    const { result } = renderHook(() => useCountUp(100, 0));
    expect(result.current).toBe(0);
    const run = (time: number): void => {
      now = time;
      act(() => frames.shift()?.(now));
    };
    run(400);
    expect(result.current).toBeGreaterThan(50);
    expect(result.current).toBeLessThan(100);
    run(800);
    expect(result.current).toBe(100);
    expect(frames).toHaveLength(0);
  });

  it("keeps screen readers on the final value while the number moves", () => {
    stubMatchMedia(false);
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn(() => 1),
    );
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    render(<CountUp value={47} from={0} format={(value) => `${String(Math.round(value))}%`} />);
    expect(screen.getByText("47%")).toHaveClass("sr-only");
    expect(screen.getByText("0%")).toHaveAttribute("aria-hidden", "true");
  });

  it("skips motion for people who ask for reduced motion", () => {
    stubMatchMedia(true);
    vi.stubGlobal("requestAnimationFrame", vi.fn());
    const { result } = renderHook(() => useCountUp(42, 0));
    expect(result.current).toBe(42);
    expect(requestAnimationFrame).not.toHaveBeenCalled();
  });
});

describe("useInView", () => {
  it("reports true at once without IntersectionObserver", () => {
    const { result } = renderHook(() => useInView());
    expect(result.current[1]).toBe(true);
  });

  it("turns true when the element intersects, then stops observing", () => {
    let fire: (entries: { isIntersecting: boolean }[]) => void = () => undefined;
    const disconnect = vi.fn();
    const observe = vi.fn();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: typeof fire) {
          fire = callback;
        }
        observe = observe;
        disconnect = disconnect;
      },
    );
    function Probe(): React.JSX.Element {
      const [ref, seen] = useInView<HTMLDivElement>();
      return <div ref={ref}>{seen ? "seen" : "waiting"}</div>;
    }
    render(<Probe />);
    expect(screen.getByText("waiting")).toBeInTheDocument();
    expect(observe).toHaveBeenCalledTimes(1);
    act(() => fire([{ isIntersecting: false }]));
    expect(screen.getByText("waiting")).toBeInTheDocument();
    act(() => fire([{ isIntersecting: true }]));
    expect(screen.getByText("seen")).toBeInTheDocument();
    expect(disconnect).toHaveBeenCalled();
  });
});

describe("DayTimeline motion", () => {
  const plan = buildPlan(makeHousehold(), DELHI_DATE, delhiDay());

  it("slides each moved block in from its usual time and can replay it", async () => {
    render(
      <DayTimeline
        hourly={plan.hourly}
        usual={plan.baseline}
        shifted={plan.improved}
        summary="Forecast"
      />,
    );
    const shifted = screen.getByRole("list", { name: "Shifted day" });
    const sliding = shifted.querySelectorAll<HTMLElement>(".slide-in");
    expect(sliding.length).toBeGreaterThan(0);
    for (const block of sliding) expect(block.style.getPropertyValue("--from")).toMatch(/%$/);
    const before = sliding[0];
    await userEvent.click(screen.getByRole("button", { name: "Replay the move" }));
    const after = screen.getByRole("list", { name: "Shifted day" }).querySelector(".slide-in");
    expect(after).not.toBe(before);
  });

  it("offers no replay when nothing moved", () => {
    render(
      <DayTimeline
        hourly={plan.hourly}
        usual={plan.baseline}
        shifted={plan.baseline}
        summary="Forecast"
      />,
    );
    expect(screen.queryByRole("button", { name: "Replay the move" })).not.toBeInTheDocument();
    expect(document.querySelectorAll(".slide-in")).toHaveLength(0);
  });
});

describe("SectionNav", () => {
  it("links to every section of the plan", () => {
    render(<SectionNav />);
    const nav = screen.getByRole("navigation", { name: "Plan sections" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(
      PLAN_SECTIONS.map(([id]) => `#${id}`),
    );
  });
});

describe("form presets", () => {
  it("fills the form from a preset, keeping the notes, and marks it pressed", async () => {
    const onSubmit = vi.fn<(household: Household) => void>();
    const user = userEvent.setup();
    const { container } = render(
      <HouseholdForm
        initial={null}
        place={NEW_DELHI}
        editing={false}
        busy={false}
        serverErrors={{}}
        onSubmit={onSubmit}
      />,
    );
    await user.type(screen.getByRole("textbox", { name: /anything else/i }), "Third floor");
    const elder = screen.getByRole("button", { name: "Older parent at home" });
    await user.click(elder);
    expect(elder).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("radio", { name: "An older adult (65+)" })).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "I commute to work or college" }),
    ).not.toBeChecked();
    await user.click(screen.getByRole("button", { name: /plan my cleaner day/i }));
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      age: "older",
      olderAdults: true,
      commute: null,
      exercise: { at: 420, minutes: 30 },
      notes: "Third floor",
    });
    expect(await axeViolations(container)).toEqual([]);
  });

  it("every preset produces a valid household", () => {
    for (const preset of FORM_PRESETS) {
      const form = applyPreset(preset, { ...DEFAULT_FORM, place: NEW_DELHI });
      expect(form.place).toEqual(NEW_DELHI);
      expect(validateForm(form).ok).toBe(true);
    }
    expect(new Set(FORM_PRESETS.map((preset) => preset.id)).size).toBe(FORM_PRESETS.length);
  });
});
