// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AirShiftApp } from "@/components/airshift-app";
import { STORAGE_KEY } from "@/hooks/use-airshift";
import type { Household } from "@/lib/air/profile";
import { makeHousehold } from "../fixtures";
import { axeViolations } from "./a11y";
import {
  jsonResponse,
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

/** Answers /api/plan with the fixture day the request asked for (or the default day). */
function planRoute(_url: string, init?: RequestInit): Response {
  const body = JSON.parse(String(init?.body)) as { date?: string };
  return jsonResponse(planResponse(body.date));
}

function mockApi() {
  return mockFetch({
    "/api/places": () => jsonResponse({ places: [NEW_DELHI] }),
    "/api/plan": planRoute,
  });
}

const planTitle = () => screen.findByRole("heading", { level: 1, name: "New Delhi" });

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(screen.getByRole("combobox", { name: /where are you breathing/i }), "New");
  await user.click(await screen.findByRole("option", { name: NEW_DELHI.name }));
  await user.click(screen.getByRole("button", { name: /read my air/i }));
}

function savedState(household: Household = makeHousehold()): string {
  return JSON.stringify({
    household: { ...household, date: "2026-11-29" },
    response: planResponse(),
  });
}

describe("AirShiftApp journey", () => {
  it("plans a day from the form and moves focus to the plan title", async () => {
    const fake = mockApi();
    const user = userEvent.setup();
    const { container } = render(<AirShiftApp />);
    expect(screen.getByRole("heading", { level: 1, name: /Breathe less/ })).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);

    await fillAndSubmit(user);
    const title = await planTitle();
    await waitFor(() => expect(title).toHaveFocus());
    expect(screen.queryByRole("form", { name: "Your household" })).not.toBeInTheDocument();
    expect(screen.getByText("Written by the AirShift engine")).toBeInTheDocument();

    const planCall = fake.mock.calls.findIndex(([url]) => url === "/api/plan");
    expect(sentBody(fake, planCall)).toMatchObject({ place: NEW_DELHI, age: "adult" });
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    expect(stored.household).toMatchObject({ place: NEW_DELHI, date: "2026-11-29" });
    expect(stored.response.date).toBe("2026-11-29");
    expect(await axeViolations(container)).toEqual([]);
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
    expect(screen.getByText("Air ledger · Monday 30 November")).toBeInTheDocument();
    expect(sentBody(fake)).toMatchObject({ date: "2026-11-30" });
  });

  it("shows the server's message and field errors when planning fails", async () => {
    mockFetch({
      "/api/places": () => jsonResponse({ places: [NEW_DELHI] }),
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
    render(<AirShiftApp />);
    await fillAndSubmit(user);
    const alerts = await screen.findAllByRole("alert");
    expect(alerts.map((alert) => alert.textContent)).toEqual(
      expect.arrayContaining(["Some details need fixing."]),
    );
    expect(screen.getByRole("link", { name: "Too far." })).toHaveAttribute(
      "href",
      "#field-commute-km",
    );
    expect(screen.getByRole("button", { name: /read my air/i })).toBeEnabled();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("shows a generic message when the network fails", async () => {
    mockFetch({
      "/api/places": () => jsonResponse({ places: [NEW_DELHI] }),
      "/api/plan": () => {
        throw new TypeError("Failed to fetch");
      },
    });
    const user = userEvent.setup();
    render(<AirShiftApp />);
    await fillAndSubmit(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to fetch");
  });
});

describe("AirShiftApp saved state", () => {
  it("restores a saved plan on load without stealing focus", async () => {
    mockApi();
    window.localStorage.setItem(STORAGE_KEY, savedState());
    render(<AirShiftApp />);
    const title = await planTitle();
    expect(title).not.toHaveFocus();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("ignores tampered storage", () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ household: { age: "robot" } }));
    render(<AirShiftApp />);
    expect(screen.getByRole("form", { name: "Your household" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "New Delhi" })).not.toBeInTheDocument();
  });

  it("edits the household and goes back to the plan", async () => {
    window.localStorage.setItem(STORAGE_KEY, savedState(makeHousehold({ notes: "Third floor" })));
    const user = userEvent.setup();
    render(<AirShiftApp />);
    await user.click(await screen.findByRole("button", { name: "Edit household" }));

    const form = screen.getByRole("form", { name: "Your household" });
    expect(within(form).getByRole("combobox", { name: /where are you breathing/i })).toHaveValue(
      NEW_DELHI.name,
    );
    expect(within(form).getByRole("textbox", { name: /anything else/i })).toHaveValue(
      "Third floor",
    );
    await user.click(screen.getByRole("button", { name: "Back to my plan" }));
    expect(await planTitle()).toBeInTheDocument();
  });

  it("resubmits an edited household for the same day", async () => {
    const fake = mockApi();
    window.localStorage.setItem(STORAGE_KEY, savedState());
    const user = userEvent.setup();
    render(<AirShiftApp />);
    await user.click(await screen.findByRole("button", { name: "Edit household" }));
    await user.click(screen.getByRole("checkbox", { name: "Evening walk" }));
    await user.click(screen.getByRole("button", { name: /read my air/i }));
    await waitFor(async () => expect(await planTitle()).toHaveFocus());
    expect(sentBody(fake)).toMatchObject({ eveningWalk: false, date: "2026-11-29" });
  });

  it("resets to an empty form and forgets the saved plan", async () => {
    window.localStorage.setItem(STORAGE_KEY, savedState());
    const user = userEvent.setup();
    render(<AirShiftApp />);
    await user.click(await screen.findByRole("button", { name: "New place" }));
    expect(screen.getByRole("heading", { level: 1, name: /Breathe less/ })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: /where are you breathing/i })).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Back to my plan" })).not.toBeInTheDocument();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});
