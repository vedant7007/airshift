// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AirShiftApp } from "@/components/airshift-app";
import { PLACE_KEY, STORAGE_KEY } from "@/hooks/use-airshift";
import type { Household } from "@/lib/air/profile";
import { makeHousehold } from "../fixtures";
import { axeViolations } from "./a11y";
import {
  airResponse,
  jsonResponse,
  LAHORE,
  mockFetch,
  NEW_DELHI,
  planResponse,
  sentBody,
  stubMatchMedia,
} from "./helpers";

beforeAll(() => {
  // jsdom does not implement scrolling; ChatLog scrolls the newest turn into view.
  Element.prototype.scrollIntoView = vi.fn();
});

beforeEach(() => {
  window.localStorage.clear();
  stubMatchMedia(true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Answers /api/plan with the fixture day and place the request asked for. */
function planRoute(_url: string, init?: RequestInit): Response {
  const body = JSON.parse(String(init?.body)) as { date?: string };
  return jsonResponse(planResponse(body.date));
}

function mockApi() {
  return mockFetch({
    "/api/air": () => jsonResponse(airResponse()),
    "/api/places": () => jsonResponse({ places: [NEW_DELHI, LAHORE] }),
    "/api/plan": planRoute,
  });
}

/** Index of the last /api/plan call. */
const planCallIndex = (fake: ReturnType<typeof mockFetch>): number =>
  fake.mock.calls.findLastIndex(([url]) => url === "/api/plan");

const planTitle = (name = "New Delhi") => screen.findByRole("heading", { level: 1, name });
const submitButton = () => screen.getByRole("button", { name: /plan my cleaner day/i });

async function choose(user: ReturnType<typeof userEvent.setup>, place = NEW_DELHI): Promise<void> {
  await user.type(screen.getByRole("combobox", { name: "Where do you live?" }), "La");
  await user.click(await screen.findByRole("option", { name: place.name }));
}

function savedState(household: Household = makeHousehold()): string {
  return JSON.stringify({
    household: { ...household, date: "2026-11-29" },
    response: planResponse(),
  });
}

describe("AirShiftApp landing", () => {
  it("explains itself and asks for a place when none is known", async () => {
    mockApi();
    const { container } = render(<AirShiftApp />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Know when the air is safe to step out." }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "How it works" })).toBeInTheDocument();
    expect(screen.getByText(/Choose your city to see the air there/)).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Where do you live?" })).toHaveValue("");
    expect(fetch).not.toHaveBeenCalled();
    expect(await axeViolations(container)).toEqual([]);
  });

  it("shows live air for the network's guess, marked as approximate", async () => {
    const fake = mockApi();
    const { container } = render(<AirShiftApp guess={NEW_DELHI} />);
    expect(screen.getByText(/Approximate, from your internet connection/)).toBeInTheDocument();
    const card = screen.getByRole("region", { name: "Air right now" });
    expect(await within(card).findByText("190")).toBeInTheDocument();
    expect(within(card).getByText("Very Poor")).toBeInTheDocument();
    expect(within(card).getByText(/US AQI now: 254/)).toBeInTheDocument();
    expect(within(card).getByText("Best time to be outside")).toBeInTheDocument();
    expect(String(fake.mock.calls[0]?.[0])).toBe("/api/air?lat=28.6139&lon=77.2090");
    expect(await axeViolations(container)).toEqual([]);
  });

  it("switches the live air to a place the visitor picks and remembers it", async () => {
    const fake = mockApi();
    const user = userEvent.setup();
    render(<AirShiftApp guess={NEW_DELHI} />);
    await user.click(screen.getByRole("button", { name: "Change location" }));
    await choose(user, LAHORE);
    expect(screen.getByText(LAHORE.name, { selector: "span" })).toBeInTheDocument();
    expect(screen.queryByText(/Approximate/)).not.toBeInTheDocument();
    await waitFor(() =>
      expect(fake.mock.calls.some(([url]) => String(url).startsWith("/api/air?lat=31.5497"))).toBe(
        true,
      ),
    );
    expect(JSON.parse(window.localStorage.getItem(PLACE_KEY) ?? "null")).toEqual(LAHORE);
  });

  it("shows a placeholder while live air loads, then reads the forecast hour without a live reading", async () => {
    let release: (response: Response) => void = () => undefined;
    mockFetch({
      "/api/air": () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    });
    render(<AirShiftApp guess={NEW_DELHI} />);
    const card = screen.getByRole("region", { name: "Air right now" });
    expect(card).toHaveAttribute("aria-busy", "true");
    expect(within(card).getByText(`Reading the air over ${NEW_DELHI.name}…`)).toBeInTheDocument();
    const air = { ...airResponse(), current: null };
    release(jsonResponse(air));
    expect(
      await within(card).findByText(String(Math.round(air.hourly[10] ?? 0))),
    ).toBeInTheDocument();
    expect(within(card).queryByText(/US AQI/)).not.toBeInTheDocument();
  });

  it("says plainly when live air cannot load", async () => {
    mockFetch({
      "/api/air": () =>
        jsonResponse({ error: { message: "The air quality service could not be reached." } }, 502),
    });
    render(<AirShiftApp guess={NEW_DELHI} />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The air quality service could not be reached. You can still plan your day below.",
    );
  });
});

describe("AirShiftApp journey", () => {
  it("plans a day for the chosen place and moves focus to the plan title", async () => {
    const fake = mockApi();
    const user = userEvent.setup();
    const { container } = render(<AirShiftApp />);
    await choose(user);
    await user.click(submitButton());
    const title = await planTitle();
    await waitFor(() => expect(title).toHaveFocus());
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    expect(screen.getByText("Written by the AirShift engine")).toBeInTheDocument();

    const planCall = fake.mock.calls.findIndex(([url]) => url === "/api/plan");
    expect(sentBody(fake, planCall)).toMatchObject({ place: NEW_DELHI, age: "adult" });
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    expect(stored.household).toMatchObject({ place: NEW_DELHI, date: "2026-11-29" });
    expect(await axeViolations(container)).toEqual([]);
  });

  it("asks for a place first when none is chosen", async () => {
    mockApi();
    const user = userEvent.setup();
    render(<AirShiftApp />);
    await user.click(submitButton());
    const summary = await screen.findByRole("alert");
    const link = within(summary).getByRole("link", {
      name: "Choose a place from the list, or use your location.",
    });
    expect(document.querySelector(link.getAttribute("href") ?? "")).toBe(
      screen.getByRole("combobox", { name: "Where do you live?" }),
    );
  });

  it("re-plans for another forecast day", async () => {
    const fake = mockApi();
    window.localStorage.setItem(STORAGE_KEY, savedState());
    const user = userEvent.setup();
    render(<AirShiftApp />);
    await planTitle();
    await user.click(screen.getByRole("button", { name: "Mon 30" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Mon 30" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
    expect(screen.getByText("Your cleaner day · Monday 30 November")).toBeInTheDocument();
    expect(sentBody(fake, planCallIndex(fake))).toMatchObject({ date: "2026-11-30" });
  });

  it("re-plans the same routine for a new place picked on the plan", async () => {
    const fake = mockFetch({
      "/api/places": () => jsonResponse({ places: [LAHORE] }),
      "/api/plan": planRoute,
    });
    window.localStorage.setItem(STORAGE_KEY, savedState(makeHousehold({ notes: "Third floor" })));
    const user = userEvent.setup();
    render(<AirShiftApp />);
    await planTitle();
    await user.click(screen.getByRole("button", { name: "Change location" }));
    await choose(user, LAHORE);
    expect(await planTitle("Lahore")).toBeInTheDocument();
    const body = sentBody(fake, planCallIndex(fake)) as {
      place: unknown;
      notes: string;
      date?: string;
    };
    expect(body.place).toEqual(LAHORE);
    expect(body.notes).toBe("Third floor");
    expect(body.date).toBeUndefined();
  });

  it("shows the server's message and field errors when planning fails", async () => {
    mockFetch({
      "/api/air": () => jsonResponse(airResponse()),
      "/api/plan": () =>
        jsonResponse(
          {
            error: {
              code: "validation_failed",
              message: "Some details need fixing.",
              fields: { "commute.km": "Too far." },
            },
          },
          422,
        ),
    });
    const user = userEvent.setup();
    render(<AirShiftApp guess={NEW_DELHI} />);
    await user.click(submitButton());
    const alerts = await screen.findAllByRole("alert");
    expect(alerts.map((alert) => alert.textContent)).toEqual(
      expect.arrayContaining(["Some details need fixing."]),
    );
    expect(screen.getByRole("link", { name: "Too far." })).toHaveAttribute(
      "href",
      "#field-commute-km",
    );
    expect(submitButton()).toBeEnabled();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("shows a generic message when the network fails", async () => {
    mockFetch({
      "/api/air": () => jsonResponse(airResponse()),
      "/api/plan": () => {
        throw new TypeError("Failed to fetch");
      },
    });
    const user = userEvent.setup();
    render(<AirShiftApp guess={NEW_DELHI} />);
    await user.click(submitButton());
    expect(await screen.findByText("Failed to fetch")).toHaveAttribute("role", "alert");
  });
});

describe("AirShiftApp saved state", () => {
  it("restores a saved plan on load without stealing focus or fetching", async () => {
    mockApi();
    window.localStorage.setItem(STORAGE_KEY, savedState());
    render(<AirShiftApp />);
    const title = await planTitle();
    expect(title).not.toHaveFocus();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("ignores tampered storage", () => {
    mockApi();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ household: { age: "robot" } }));
    window.localStorage.setItem(PLACE_KEY, JSON.stringify({ name: 5 }));
    render(<AirShiftApp />);
    expect(screen.getByRole("form", { name: "Tell us about a usual day" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "New Delhi" })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Where do you live?" })).toBeInTheDocument();
  });

  it("edits the household and goes back to the plan", async () => {
    mockApi();
    window.localStorage.setItem(STORAGE_KEY, savedState(makeHousehold({ notes: "Third floor" })));
    const user = userEvent.setup();
    render(<AirShiftApp />);
    await user.click(await screen.findByRole("button", { name: "Edit routine" }));

    const form = screen.getByRole("form", { name: "Edit your usual day" });
    expect(screen.getByText(NEW_DELHI.name, { selector: "span" })).toBeInTheDocument();
    expect(within(form).getByRole("textbox", { name: /anything else/i })).toHaveValue(
      "Third floor",
    );
    await user.click(screen.getByRole("button", { name: "← Back to my plan" }));
    expect(await planTitle()).toBeInTheDocument();
  });

  it("resubmits an edited household for the same day", async () => {
    const fake = mockApi();
    window.localStorage.setItem(STORAGE_KEY, savedState());
    const user = userEvent.setup();
    render(<AirShiftApp />);
    await user.click(await screen.findByRole("button", { name: "Edit routine" }));
    await user.click(screen.getByRole("checkbox", { name: "Evening walk" }));
    await user.click(submitButton());
    await waitFor(async () => expect(await planTitle()).toHaveFocus());
    expect(sentBody(fake, planCallIndex(fake))).toMatchObject({
      eveningWalk: false,
      date: "2026-11-29",
    });
  });

  it("starts over: forgets the plan and the place", async () => {
    mockApi();
    window.localStorage.setItem(STORAGE_KEY, savedState());
    const user = userEvent.setup();
    render(<AirShiftApp />);
    await user.click(await screen.findByRole("button", { name: "Start over" }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Know when the air is safe to step out." }),
    ).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Where do you live?" })).toHaveValue("");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(PLACE_KEY)).toBeNull();
  });
});
