// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type JSX, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlaceSearch } from "@/components/household/place-search";
import type { Place } from "@/lib/air/profile";
import { axeViolations } from "./a11y";
import { jsonResponse, LAHORE, mockFetch, NEW_DELHI } from "./helpers";

type PositionCallback = (position: { coords: { latitude: number; longitude: number } }) => void;
type GeoMock = (success: PositionCallback, failure: () => void) => void;

function stubGeolocation(getCurrentPosition: GeoMock): ReturnType<typeof vi.fn> {
  const spy = vi.fn(getCurrentPosition);
  Object.defineProperty(navigator, "geolocation", {
    value: { getCurrentPosition: spy },
    configurable: true,
  });
  return spy;
}

/** A parent that owns the value, like HouseholdForm does. */
function Harness({
  onChange,
  initial = null,
  error,
}: {
  onChange: (place: Place | null) => void;
  initial?: Place | null;
  error?: string;
}): JSX.Element {
  const [value, setValue] = useState<Place | null>(initial);
  return (
    <>
      <label htmlFor="field-place">Where are you breathing?</label>
      <PlaceSearch
        id="field-place"
        value={value}
        error={error}
        onChange={(place) => {
          setValue(place);
          onChange(place);
        }}
      />
      {error && <p id="field-place-error">{error}</p>}
    </>
  );
}

function setup(props: { initial?: Place | null; error?: string } = {}) {
  const onChange = vi.fn<(place: Place | null) => void>();
  const view = render(<Harness onChange={onChange} {...props} />);
  const input = screen.getByRole("combobox", { name: "Where are you breathing?" });
  return { ...view, onChange, input, user: userEvent.setup() };
}

const listbox = () => screen.getByRole("listbox", { hidden: true });

beforeEach(() => {
  mockFetch({ "/api/places": () => jsonResponse({ places: [NEW_DELHI, LAHORE] }) });
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "geolocation");
});

describe("PlaceSearch combobox", () => {
  it("searches the places API and lists matches", async () => {
    const { input, user } = setup();
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(listbox()).not.toBeVisible();
    await user.type(input, "de");
    expect(screen.getByText("Searching…")).toBeInTheDocument();
    expect(await screen.findAllByRole("option")).toHaveLength(2);
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(input).toHaveAttribute("aria-controls", listbox().id);
    expect(vi.mocked(fetch)).toHaveBeenCalledWith("/api/places?q=de", expect.anything());
  });

  it("moves with ArrowDown and ArrowUp, wrapping, and chooses with Enter", async () => {
    const { input, user, onChange } = setup();
    await user.type(input, "de");
    const [delhi, lahore] = await screen.findAllByRole("option");
    expect(input).not.toHaveAttribute("aria-activedescendant");

    await user.keyboard("{ArrowDown}");
    expect(input).toHaveAttribute("aria-activedescendant", delhi?.id);
    expect(delhi).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowDown}");
    expect(input).toHaveAttribute("aria-activedescendant", lahore?.id);
    await user.keyboard("{ArrowDown}");
    expect(input).toHaveAttribute("aria-activedescendant", delhi?.id);
    await user.keyboard("{ArrowUp}");
    expect(input).toHaveAttribute("aria-activedescendant", lahore?.id);
    expect(lahore).toHaveAttribute("aria-selected", "true");
    expect(delhi).toHaveAttribute("aria-selected", "false");

    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenLastCalledWith(LAHORE);
    expect(input).toHaveValue(LAHORE.name);
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText(`Using ${LAHORE.name}.`)).toBeInTheDocument();
  });

  it("closes the list with Escape and reopens it with ArrowDown", async () => {
    const { input, user } = setup();
    await user.type(input, "de");
    await screen.findAllByRole("option");
    await user.keyboard("{Escape}");
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(listbox()).not.toBeVisible();
    await user.keyboard("{ArrowDown}");
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByRole("option")[0]).toHaveAttribute("aria-selected", "true");
  });

  it("chooses an option with the pointer", async () => {
    const { input, user, onChange } = setup();
    await user.type(input, "new");
    await user.click(await screen.findByRole("option", { name: NEW_DELHI.name }));
    expect(onChange).toHaveBeenLastCalledWith(NEW_DELHI);
    expect(input).toHaveValue(NEW_DELHI.name);
    expect(input).toHaveAccessibleDescription(`Using ${NEW_DELHI.name}.`);
  });

  it("clears the chosen place when the user types again", async () => {
    const { input, user, onChange } = setup({ initial: NEW_DELHI });
    expect(screen.getByText(/^Using New Delhi/)).toBeInTheDocument();
    await user.type(input, "x");
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(screen.queryByText(/^Using New Delhi/)).not.toBeInTheDocument();
  });

  it("closes the list shortly after the input loses focus", async () => {
    const { input, user } = setup();
    await user.type(input, "de");
    await screen.findAllByRole("option");
    await user.tab();
    await waitFor(() => expect(input).toHaveAttribute("aria-expanded", "false"));
  });
});

describe("PlaceSearch status text", () => {
  it("says when nothing matched", async () => {
    mockFetch({ "/api/places": () => jsonResponse({ places: [] }) });
    const { input, user } = setup();
    await user.type(input, "zzz");
    expect(await screen.findByText("No places found.")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}{Enter}");
    expect(input).toHaveAttribute("aria-expanded", "false");
  });

  it("shows the server's error message when search fails", async () => {
    mockFetch({
      "/api/places": () =>
        jsonResponse({ error: { message: "The air quality service could not be reached." } }, 502),
    });
    const { input, user } = setup();
    await user.type(input, "de");
    expect(
      await screen.findByText("The air quality service could not be reached."),
    ).toBeInTheDocument();
  });

  it("does not search for a single character", async () => {
    const { input, user } = setup();
    await user.type(input, "d");
    expect(screen.queryByText("Searching…")).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("links an error message to the input", () => {
    const { input } = setup({ error: "Choose a place from the list, or use your location." });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", expect.stringContaining("field-place-error"));
    expect(input).toHaveAccessibleDescription(
      /Choose a place from the list, or use your location\.$/,
    );
  });
});

describe("PlaceSearch use my location", () => {
  it("names the town at the rounded browser coordinates", async () => {
    const geo = stubGeolocation((success) =>
      success({ coords: { latitude: 28.613_912_3, longitude: 77.209_012_9 } }),
    );
    const fake = mockFetch({
      "/api/places/reverse": () =>
        jsonResponse({ place: { ...NEW_DELHI, latitude: 28.6139, longitude: 77.209 } }),
    });
    const { input, user, onChange } = setup();
    await user.click(screen.getByRole("button", { name: "Use my location" }));
    expect(geo).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith({
        ...NEW_DELHI,
        latitude: 28.6139,
        longitude: 77.209,
      }),
    );
    expect(String(fake.mock.calls[0]?.[0])).toBe("/api/places/reverse?lat=28.6139&lon=77.2090");
    expect(input).toHaveValue(NEW_DELHI.name);
    expect(screen.getByText(`Using ${NEW_DELHI.name}.`)).toBeInTheDocument();
  });

  it("still uses the position when the town cannot be named", async () => {
    stubGeolocation((success) => success({ coords: { latitude: 10, longitude: 20 } }));
    mockFetch({ "/api/places/reverse": () => jsonResponse({ error: { message: "down" } }, 502) });
    const { user, onChange } = setup();
    await user.click(screen.getByRole("button", { name: "Use my location" }));
    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith({
        name: "Your location",
        latitude: 10,
        longitude: 20,
      }),
    );
    expect(screen.getByRole("button", { name: "Use my location" })).toBeEnabled();
  });

  it("explains when the location was not shared", async () => {
    stubGeolocation((_success, failure) => failure());
    const { user, onChange } = setup();
    await user.click(screen.getByRole("button", { name: "Use my location" }));
    expect(
      screen.getByText("Location was not shared. Type your city instead."),
    ).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Use my location" })).toBeEnabled();
  });

  it("shows that it is locating while the browser decides", async () => {
    stubGeolocation(() => undefined);
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Use my location" }));
    expect(screen.getByRole("button", { name: "Finding you…" })).toBeDisabled();
  });

  it("explains when the browser has no geolocation", async () => {
    const { user } = setup();
    expect("geolocation" in navigator).toBe(false);
    await user.click(screen.getByRole("button", { name: "Use my location" }));
    expect(
      screen.getByText("This browser cannot share a location. Type your city instead."),
    ).toBeInTheDocument();
  });

  it("has no axe violations with the list open", async () => {
    const { container, input, user } = setup();
    await user.type(input, "de");
    await screen.findAllByRole("option");
    await user.keyboard("{ArrowDown}");
    expect(await axeViolations(container)).toEqual([]);
  });
});
