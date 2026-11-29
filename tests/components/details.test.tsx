// @vitest-environment jsdom
import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AirNowCard } from "@/components/air/air-now-card";
import { Logo } from "@/components/brand/logo";
import { HouseholdForm } from "@/components/household/household-form";
import { LocationPicker } from "@/components/location/location-picker";
import { ChatComposer } from "@/components/plan/assistant/chat-composer";
import { useCountUp } from "@/hooks/use-count-up";
import type { Household } from "@/lib/air/profile";
import { airResponse, NEW_DELHI } from "./helpers";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Logo", () => {
  it("is decorative, so the link text names the site", () => {
    const { container } = render(<Logo />);
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("AirNowCard edges", () => {
  it("falls back to a plain message when the error has no text", () => {
    render(<AirNowCard place={NEW_DELHI} live={{ air: null, loading: false, error: "" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Live air is unavailable right now. You can still plan your day below.",
    );
  });

  it("describes a flat clean day without inventing a dirty window", () => {
    const air = {
      ...airResponse(),
      hourly: Array.from({ length: 24 }, () => 10),
      hour: null,
      current: null,
    };
    render(<AirNowCard place={NEW_DELHI} live={{ air, loading: false, error: "" }} />);
    expect(
      screen.getByRole("img", {
        name: /^PM2.5 for each hour of today, cleanest from 6 AM to 8 AM, worst from midnight to 3 AM$/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Good")).toBeInTheDocument();
  });
});

describe("LocationPicker", () => {
  it("shows a place error under the search box", () => {
    render(
      <LocationPicker
        place={null}
        approximate={false}
        error="Choose a place."
        onChoose={vi.fn()}
      />,
    );
    expect(
      screen.getByRole("combobox", { name: "Where do you live?" }),
    ).toHaveAccessibleDescription(/Choose a place\./);
  });
});

describe("ChatComposer", () => {
  it("ignores blank questions and anything sent while busy", async () => {
    const onAsk = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(<ChatComposer busy={false} onAsk={onAsk} />);
    await user.type(screen.getByRole("textbox", { name: "Your question" }), "   {Enter}");
    expect(onAsk).not.toHaveBeenCalled();
    rerender(<ChatComposer busy onAsk={onAsk} />);
    await user.type(screen.getByRole("textbox", { name: "Your question" }), "Masks?{Enter}");
    expect(onAsk).not.toHaveBeenCalled();
  });
});

describe("useCountUp without animation support", () => {
  it("shows the target at once when requestAnimationFrame or matchMedia is missing", () => {
    vi.stubGlobal("requestAnimationFrame", undefined);
    expect(renderHook(() => useCountUp(9, 0)).result.current).toBe(9);
    vi.unstubAllGlobals();
    vi.stubGlobal("matchMedia", undefined);
    vi.stubGlobal("requestAnimationFrame", vi.fn());
    expect(renderHook(() => useCountUp(7, 0)).result.current).toBe(7);
  });
});

describe("car commute details", () => {
  it("asks how many share the car only for car commutes, and sends it", async () => {
    const onSubmit = vi.fn<(household: Household) => void>();
    const user = userEvent.setup();
    render(
      <HouseholdForm
        initial={null}
        place={NEW_DELHI}
        editing={false}
        busy={false}
        serverErrors={{}}
        onSubmit={onSubmit}
      />,
    );
    expect(screen.queryByRole("spinbutton", { name: "People in the car" })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByRole("combobox", { name: "How you travel" }), "car");
    const people = screen.getByRole("spinbutton", { name: "People in the car" });
    await user.clear(people);
    await user.type(people, "3");
    await user.click(screen.getByRole("button", { name: /plan my cleaner day/i }));
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      commute: { mode: "car", carOccupants: 3 },
    });
  });
});

describe("every routine field reaches the household", () => {
  it("sends edited times, distance and days", async () => {
    const onSubmit = vi.fn<(household: Household) => void>();
    const user = userEvent.setup();
    render(
      <HouseholdForm
        initial={null}
        place={NEW_DELHI}
        editing={false}
        busy={false}
        serverErrors={{}}
        onSubmit={onSubmit}
      />,
    );
    fireEvent.change(screen.getByLabelText("Usual start time"), { target: { value: "17:15" } });
    fireEvent.change(screen.getByLabelText("Leave home at"), { target: { value: "08:30" } });
    fireEvent.change(screen.getByLabelText("Head home at"), { target: { value: "19:45" } });
    const km = screen.getByRole("spinbutton", { name: "Distance one way (km)" });
    await user.clear(km);
    await user.type(km, "14.5");
    const days = screen.getByRole("spinbutton", { name: "Days a week" });
    await user.clear(days);
    await user.type(days, "6");
    await user.click(screen.getByRole("button", { name: /plan my cleaner day/i }));
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      exercise: { at: 17 * 60 + 15 },
      commute: { km: 14.5, leaveAt: 8 * 60 + 30, returnAt: 19 * 60 + 45, daysPerWeek: 6 },
    });
  });
});
