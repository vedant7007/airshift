// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HouseholdForm } from "@/components/household/household-form";
import type { Household } from "@/lib/air/profile";
import { makeHousehold } from "../fixtures";
import { axeViolations } from "./a11y";
import { jsonResponse, mockFetch, NEW_DELHI } from "./helpers";

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderForm(props: Partial<Parameters<typeof HouseholdForm>[0]> = {}) {
  const onSubmit = vi.fn<(household: Household) => void>();
  const view = render(
    <HouseholdForm initial={null} busy={false} serverErrors={{}} onSubmit={onSubmit} {...props} />,
  );
  return { ...view, onSubmit, user: userEvent.setup() };
}

async function choosePlace(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  mockFetch({ "/api/places": () => jsonResponse({ places: [NEW_DELHI] }) });
  await user.type(placeInput(), "New");
  await user.click(await screen.findByRole("option", { name: NEW_DELHI.name }));
}

const placeInput = () => screen.getByRole("combobox", { name: /where are you breathing/i });
const submitButton = () => screen.getByRole("button", { name: /read my air/i });

describe("HouseholdForm validation", () => {
  it("focuses an error summary that links to each invalid field", async () => {
    const { user, onSubmit } = renderForm();
    await user.clear(screen.getByRole("spinbutton", { name: "Workout length in minutes" }));
    await user.click(submitButton());

    const summary = await screen.findByRole("alert");
    expect(summary).toHaveAccessibleName("2 details need fixing");
    await waitFor(() => expect(summary).toHaveFocus());
    const links = within(summary).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "#field-place",
      "#field-exercise-minutes",
    ]);
    expect(links[0]).toHaveTextContent("Choose a place from the list, or use your location.");
    expect(links[1]).toHaveTextContent("Enter 10 to 120 minutes.");
    for (const link of links) {
      const target = document.querySelector(link.getAttribute("href") ?? "");
      expect(target).not.toBeNull();
    }
    expect(placeInput()).toHaveAttribute("aria-invalid", "true");
    expect(
      screen.getByRole("spinbutton", { name: "Workout length in minutes" }),
    ).toHaveAccessibleDescription("Enter 10 to 120 minutes.");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("uses singular wording for one error and refocuses the summary on every failed submit", async () => {
    const { user } = renderForm();
    await user.click(submitButton());
    const summary = await screen.findByRole("alert");
    expect(summary).toHaveAccessibleName("One detail needs fixing");
    await waitFor(() => expect(summary).toHaveFocus());

    await user.click(screen.getByRole("checkbox", { name: "Evening walk" }));
    expect(summary).not.toHaveFocus();
    await user.click(submitButton());
    await waitFor(() => expect(screen.getByRole("alert")).toHaveFocus());
  });

  it("shows server errors in the summary", () => {
    renderForm({ serverErrors: { notes: "Notes are too long." } });
    const summary = screen.getByRole("alert");
    expect(within(summary).getByRole("link", { name: "Notes are too long." })).toHaveAttribute(
      "href",
      "#field-notes",
    );
    expect(screen.getByText("Notes are too long.", { selector: "p" })).toHaveAttribute(
      "id",
      "field-notes-error",
    );
  });

  it("has no axe violations, with and without errors", async () => {
    const { container, user } = renderForm();
    expect(await axeViolations(container)).toEqual([]);
    await user.click(submitButton());
    await screen.findByRole("alert");
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe("HouseholdForm submit", () => {
  it("calls onSubmit with a validated household", async () => {
    const { user, onSubmit } = renderForm();
    await choosePlace(user);
    await user.click(submitButton());

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({
      place: NEW_DELHI,
      age: "adult",
      conditions: [],
      children: false,
      olderAdults: false,
      home: { windowsOpen: true, purifier: false, cookingFuel: "lpg", incense: false },
      commute: {
        mode: "two-wheeler",
        km: 8,
        daysPerWeek: 5,
        leaveAt: 540,
        returnAt: 1_080,
        flexible: false,
        carOccupants: 1,
      },
      exercise: { at: 390, minutes: 45 },
      eveningWalk: true,
      schoolRun: false,
      worksOutdoors: false,
      notes: "",
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("prefills from a saved household and keeps its date", async () => {
    const initial = {
      ...makeHousehold({ age: "older", notes: "Near a building site" }),
      date: "2026-11-30",
    };
    const { user, onSubmit } = renderForm({ initial });
    expect(placeInput()).toHaveValue(initial.place.name);
    expect(screen.getByRole("combobox", { name: "Who the plan is for" })).toHaveValue("older");
    expect(screen.getByRole("textbox", { name: /anything else/i })).toHaveValue(
      "Near a building site",
    );
    await user.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith({ ...initial, date: "2026-11-30" });
  });

  it("shows a busy state while a request is pending", () => {
    renderForm({ busy: true });
    expect(screen.getByRole("button", { name: /reading the air/i })).toBeDisabled();
    expect(screen.getByText("Fetching the live forecast and planning your day.")).toBeVisible();
    expect(screen.getByRole("form", { name: "Your household" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });
});

describe("HouseholdForm fields", () => {
  it("hides the commute and workout details when they are turned off", async () => {
    const { user, onSubmit } = renderForm();
    expect(
      screen.getByRole("spinbutton", { name: "One-way distance in kilometres" }),
    ).toBeVisible();
    await user.selectOptions(screen.getByRole("combobox", { name: "Do you commute" }), "no");
    expect(
      screen.queryByRole("spinbutton", { name: "One-way distance in kilometres" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Time you leave")).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "How you commute" })).not.toBeInTheDocument();

    await user.selectOptions(
      screen.getByRole("combobox", { name: "Do you work out outdoors" }),
      "no",
    );
    expect(screen.queryByLabelText("Workout start time")).not.toBeInTheDocument();

    await choosePlace(user);
    await user.click(submitButton());
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ commute: null, exercise: null });
  });

  it("asks how many people share the car only for car commutes", async () => {
    const { user, onSubmit } = renderForm();
    expect(screen.queryByRole("spinbutton", { name: "People in the car" })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByRole("combobox", { name: "How you commute" }), "car");
    const occupants = screen.getByRole("spinbutton", { name: "People in the car" });
    await user.clear(occupants);
    await user.type(occupants, "3");

    await choosePlace(user);
    await user.click(submitButton());
    expect(onSubmit.mock.calls[0]?.[0].commute).toMatchObject({ mode: "car", carOccupants: 3 });
  });

  it("rejects an impossible car share", async () => {
    const { user } = renderForm();
    await user.selectOptions(screen.getByRole("combobox", { name: "How you commute" }), "car");
    await user.clear(screen.getByRole("spinbutton", { name: "People in the car" }));
    await user.type(screen.getByRole("spinbutton", { name: "People in the car" }), "9");
    await user.click(submitButton());
    const summary = await screen.findByRole("alert");
    expect(within(summary).getByRole("link", { name: "Enter 1 to 7 people." })).toHaveAttribute(
      "href",
      "#field-commute-carOccupants",
    );
  });

  it("toggles chips and conditions", async () => {
    const { user, onSubmit } = renderForm();
    const walk = screen.getByRole("checkbox", { name: "Evening walk" });
    const asthma = screen.getByRole("checkbox", { name: "Asthma or COPD" });
    const children = screen.getByRole("checkbox", { name: "Children at home" });
    expect(walk).toBeChecked();
    expect(asthma).not.toBeChecked();

    await user.click(walk);
    await user.click(asthma);
    await user.click(children);
    await user.click(screen.getByRole("checkbox", { name: "Pregnancy" }));
    await user.click(screen.getByRole("checkbox", { name: "Pregnancy" }));
    await user.click(screen.getByRole("checkbox", { name: /incense/i }));
    expect(walk).not.toBeChecked();
    expect(asthma).toBeChecked();

    await user.selectOptions(screen.getByRole("combobox", { name: "Windows at home" }), "closed");
    await user.selectOptions(screen.getByRole("combobox", { name: "Air purifier at home" }), "yes");
    await user.selectOptions(screen.getByRole("combobox", { name: "Cooking fuel" }), "biomass");

    await choosePlace(user);
    await user.click(submitButton());
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      eveningWalk: false,
      children: true,
      conditions: ["asthma"],
      home: { windowsOpen: false, purifier: true, cookingFuel: "biomass", incense: true },
    });
  });

  it("counts note characters as you type", async () => {
    const { user } = renderForm();
    const notes = screen.getByRole("textbox", { name: /anything else/i });
    expect(notes).toHaveAccessibleDescription(/^0\/300 characters/);
    await user.type(notes, "Construction next door");
    expect(screen.getByText(/^22\/300 characters/)).toBeVisible();
    expect(notes).toHaveAttribute("maxLength", "300");
  });
});
