// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HouseholdForm } from "@/components/household/household-form";
import type { Household } from "@/lib/air/profile";
import { makeHousehold } from "../fixtures";
import { axeViolations } from "./a11y";
import { NEW_DELHI } from "./helpers";

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderForm(props: Partial<Parameters<typeof HouseholdForm>[0]> = {}) {
  const onSubmit = vi.fn<(household: Household) => void>();
  const view = render(
    <HouseholdForm
      initial={null}
      place={NEW_DELHI}
      editing={false}
      busy={false}
      serverErrors={{}}
      onSubmit={onSubmit}
      {...props}
    />,
  );
  return { ...view, onSubmit, user: userEvent.setup() };
}

const submitButton = () => screen.getByRole("button", { name: /plan my cleaner day/i });

describe("HouseholdForm validation", () => {
  it("focuses an error summary that links to each invalid field", async () => {
    const { user, onSubmit } = renderForm({ place: null });
    expect(screen.getByText(/choose your city above first/i)).toBeVisible();
    await user.clear(screen.getByRole("spinbutton", { name: "How long (minutes)" }));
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
    // The place field lives in the location picker above the form; the rest are in the form.
    expect(document.querySelector("#field-exercise-minutes")).not.toBeNull();
    expect(screen.getByRole("spinbutton", { name: "How long (minutes)" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(
      screen.getByRole("spinbutton", { name: "How long (minutes)" }),
    ).toHaveAccessibleDescription("Enter 10 to 120 minutes.");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("uses singular wording for one error and refocuses the summary on every failed submit", async () => {
    const { user } = renderForm({ place: null });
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
    const { container, user } = renderForm({ place: null });
    expect(await axeViolations(container)).toEqual([]);
    await user.click(submitButton());
    await screen.findByRole("alert");
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe("HouseholdForm submit", () => {
  it("calls onSubmit with a validated household", async () => {
    const { user, onSubmit } = renderForm();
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
    const { user, onSubmit } = renderForm({ initial, place: initial.place, editing: true });
    expect(screen.getByRole("heading", { name: "Edit your usual day" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "An older adult (65+)" })).toBeChecked();
    expect(screen.getByRole("textbox", { name: /anything else/i })).toHaveValue(
      "Near a building site",
    );
    await user.click(submitButton());
    expect(onSubmit).toHaveBeenCalledWith({ ...initial, date: "2026-11-30" });
  });

  it("shows a busy state while a request is pending", () => {
    renderForm({ busy: true });
    expect(screen.getByRole("button", { name: /planning your day/i })).toBeDisabled();
    expect(screen.getByText("Fetching the live forecast and planning your day.")).toBeVisible();
    expect(screen.getByRole("form", { name: "Tell us about a usual day" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });
});

describe("HouseholdForm fields", () => {
  it("hides the commute and workout details when they are turned off", async () => {
    const { user, onSubmit } = renderForm();
    expect(screen.getByRole("spinbutton", { name: "Distance one way (km)" })).toBeVisible();
    await user.click(screen.getByRole("checkbox", { name: "I commute to work or college" }));
    expect(
      screen.queryByRole("spinbutton", { name: "Distance one way (km)" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Leave home at")).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "How you travel" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: /I work out outdoors/ }));
    expect(screen.queryByLabelText("Usual start time")).not.toBeInTheDocument();

    await user.click(submitButton());
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ commute: null, exercise: null });
  });

  it("asks how many people share the car only for car commutes", async () => {
    const { user, onSubmit } = renderForm();
    expect(screen.queryByRole("spinbutton", { name: "People in the car" })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByRole("combobox", { name: "How you travel" }), "car");
    const occupants = screen.getByRole("spinbutton", { name: "People in the car" });
    await user.clear(occupants);
    await user.type(occupants, "3");

    await user.click(submitButton());
    expect(onSubmit.mock.calls[0]?.[0].commute).toMatchObject({ mode: "car", carOccupants: 3 });
  });

  it("rejects an impossible car share", async () => {
    const { user } = renderForm();
    await user.selectOptions(screen.getByRole("combobox", { name: "How you travel" }), "car");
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
    const children = screen.getByRole("checkbox", { name: "Children live here" });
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

    await user.click(screen.getByRole("checkbox", { name: "My hours can shift by up to an hour" }));
    await user.click(screen.getByRole("radio", { name: "A child" }));
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Windows are usually" }),
      "closed",
    );
    await user.click(screen.getByRole("checkbox", { name: "We have an air purifier" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "We cook on" }), "biomass");

    await user.click(submitButton());
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      age: "child",
      commute: { flexible: true },
      eveningWalk: false,
      children: true,
      conditions: ["asthma"],
      home: { windowsOpen: false, purifier: true, cookingFuel: "biomass", incense: true },
    });
  });

  it("records other time outside and who else lives at home", async () => {
    const { user, onSubmit } = renderForm();
    await user.click(screen.getByRole("checkbox", { name: "School run on weekdays" }));
    await user.click(screen.getByRole("checkbox", { name: "I work outdoors" }));
    await user.click(screen.getByRole("checkbox", { name: "Older adults live here" }));
    await user.click(screen.getByRole("checkbox", { name: "Heart condition" }));
    await user.click(screen.getByRole("radio", { name: "An adult" }));
    await user.click(submitButton());
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      age: "adult",
      schoolRun: true,
      worksOutdoors: true,
      olderAdults: true,
      conditions: ["heart"],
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
