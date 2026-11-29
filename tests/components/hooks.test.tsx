// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import type { KeyboardEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { liveAnnouncement, recentHistory, useAssistantChat } from "@/hooks/use-assistant-chat";
import { useCombobox } from "@/hooks/use-combobox";
import { useGeolocation } from "@/hooks/use-geolocation";
import { usePersistentState } from "@/hooks/use-persistent-state";
import { usePlaceSearch } from "@/hooks/use-place-search";
import { STORAGE_KEY, useAirShift } from "@/hooks/use-airshift";
import { type ChatTurn, LIMITS } from "@/lib/air/profile";
import { DELHI_DATE, makeHousehold } from "../fixtures";
import {
  jsonResponse,
  LAHORE,
  mockFetch,
  NEW_DELHI,
  pendingUntilAborted,
  planResponse,
  sentBody,
} from "./helpers";

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "geolocation");
});

function keyEvent(key: string) {
  const event = { key, preventDefault: vi.fn() };
  return { event, typed: event as unknown as KeyboardEvent<HTMLInputElement> };
}

describe("usePersistentState", () => {
  const validate = (value: unknown): number | null => (typeof value === "number" ? value : null);

  it("restores a valid stored value after mount", () => {
    window.localStorage.setItem("k", "7");
    const { result } = renderHook(() => usePersistentState("k", 0, validate));
    expect(result.current[0]).toBe(7);
    expect(result.current[2]).toBe(true);
  });

  it("keeps the initial value when storage is empty, invalid JSON or rejected", () => {
    for (const raw of [null, "{not json", '"seven"']) {
      window.localStorage.clear();
      if (raw !== null) window.localStorage.setItem("k", raw);
      const { result, unmount } = renderHook(() => usePersistentState("k", 3, validate));
      expect(result.current[0]).toBe(3);
      expect(result.current[2]).toBe(true);
      unmount();
    }
  });

  it("writes values and updater results to storage", () => {
    const { result } = renderHook(() => usePersistentState("k", 1, validate));
    act(() => result.current[1](5));
    expect(result.current[0]).toBe(5);
    expect(window.localStorage.getItem("k")).toBe("5");
    act(() => result.current[1]((previous) => previous * 2));
    expect(result.current[0]).toBe(10);
    expect(window.localStorage.getItem("k")).toBe("10");
  });

  it("removes the key when set to null", () => {
    window.localStorage.setItem("k", "4");
    const { result } = renderHook(() =>
      usePersistentState<number | null>("k", null, (value) => validate(value)),
    );
    expect(result.current[0]).toBe(4);
    act(() => result.current[1](null));
    expect(result.current[0]).toBeNull();
    expect(window.localStorage.getItem("k")).toBeNull();
  });

  it("keeps working when storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    const { result } = renderHook(() => usePersistentState("k", 2, validate));
    expect(result.current[0]).toBe(2);
    expect(result.current[2]).toBe(true);
    act(() => result.current[1](9));
    expect(result.current[0]).toBe(9);
  });
});

describe("useCombobox", () => {
  const options = ["a", "b", "c"] as const;

  it("opens and moves down with wrapping, and up with wrapping", () => {
    const choose = vi.fn();
    const { result } = renderHook(() => useCombobox(options, choose));
    expect(result.current).toMatchObject({ open: false, active: -1 });

    const down = keyEvent("ArrowDown");
    act(() => result.current.onKeyDown(down.typed));
    expect(down.event.preventDefault).toHaveBeenCalled();
    expect(result.current).toMatchObject({ open: true, active: 0 });
    act(() => result.current.onKeyDown(keyEvent("ArrowDown").typed));
    act(() => result.current.onKeyDown(keyEvent("ArrowDown").typed));
    expect(result.current.active).toBe(2);
    act(() => result.current.onKeyDown(keyEvent("ArrowDown").typed));
    expect(result.current.active).toBe(0);
    act(() => result.current.onKeyDown(keyEvent("ArrowUp").typed));
    expect(result.current.active).toBe(2);
    act(() => result.current.onKeyDown(keyEvent("ArrowUp").typed));
    expect(result.current.active).toBe(1);
  });

  it("ArrowUp from nothing active goes to the last option", () => {
    const { result } = renderHook(() => useCombobox(options, vi.fn()));
    act(() => result.current.onKeyDown(keyEvent("ArrowUp").typed));
    expect(result.current.active).toBe(2);
  });

  it("Enter chooses the active option only while open", () => {
    const choose = vi.fn();
    const { result } = renderHook(() => useCombobox(options, choose));
    act(() => result.current.setActive(1));
    const closedEnter = keyEvent("Enter");
    act(() => result.current.onKeyDown(closedEnter.typed));
    expect(choose).not.toHaveBeenCalled();

    act(() => result.current.setOpen(true));
    act(() => result.current.onKeyDown(keyEvent("Enter").typed));
    expect(choose).toHaveBeenCalledWith("b");
    expect(result.current.open).toBe(false);
  });

  it("Enter with nothing active does nothing", () => {
    const choose = vi.fn();
    const { result } = renderHook(() => useCombobox(options, choose));
    act(() => result.current.setOpen(true));
    act(() => result.current.onKeyDown(keyEvent("Enter").typed));
    expect(choose).not.toHaveBeenCalled();
    expect(result.current.open).toBe(true);
  });

  it("Escape closes without preventing the default", () => {
    const { result } = renderHook(() => useCombobox(options, vi.fn()));
    act(() => result.current.setOpen(true));
    const escape = keyEvent("Escape");
    act(() => result.current.onKeyDown(escape.typed));
    expect(result.current.open).toBe(false);
    expect(escape.event.preventDefault).not.toHaveBeenCalled();
  });

  it("ignores navigation keys with no options and unrelated keys always", () => {
    const { result } = renderHook(() => useCombobox<string>([], vi.fn()));
    for (const key of ["ArrowDown", "ArrowUp", "Enter", "a", "Tab"]) {
      const event = keyEvent(key);
      act(() => result.current.onKeyDown(event.typed));
      expect(event.event.preventDefault).not.toHaveBeenCalled();
    }
    expect(result.current).toMatchObject({ open: false, active: -1 });
    act(() => result.current.setOpen(true));
    act(() => result.current.onKeyDown(keyEvent("Escape").typed));
    expect(result.current.open).toBe(false);
  });
});

describe("useGeolocation", () => {
  function stub(impl: (ok: PositionCallback, fail: PositionErrorCallback) => void) {
    const getCurrentPosition = vi.fn(impl);
    Object.defineProperty(navigator, "geolocation", {
      value: { getCurrentPosition },
      configurable: true,
    });
    return getCurrentPosition;
  }

  it("names the town at the rounded coordinates", async () => {
    let succeed: PositionCallback = () => undefined;
    const getCurrentPosition = stub((ok) => {
      succeed = ok;
    });
    const named = { name: "Lahore, Punjab, Pakistan", latitude: 31.5497, longitude: -74.3436 };
    const fake = mockFetch({ "/api/places/reverse": () => jsonResponse({ place: named }) });
    const onPlace = vi.fn();
    const { result } = renderHook(() => useGeolocation(onPlace));
    act(() => result.current.locate());
    expect(result.current.locating).toBe(true);
    expect(getCurrentPosition).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), {
      timeout: 10_000,
      maximumAge: 600_000,
    });
    const position = { coords: { latitude: 31.549_74, longitude: -74.343_61 } };
    act(() => succeed(position as unknown as GeolocationPosition));
    await waitFor(() => expect(result.current.locating).toBe(false));
    expect(onPlace).toHaveBeenCalledWith(named);
    expect(String(fake.mock.calls[0]?.[0])).toBe("/api/places/reverse?lat=31.5497&lon=-74.3436");
  });

  it("explains a refusal and clears the error on retry", () => {
    let attempt = 0;
    stub((ok, fail) => {
      attempt += 1;
      if (attempt === 1) fail({ code: 1 } as unknown as GeolocationPositionError);
    });
    const { result } = renderHook(() => useGeolocation(vi.fn()));
    act(() => result.current.locate());
    expect(result.current).toMatchObject({
      locating: false,
      error: "Location was not shared. Type your city instead.",
    });
    act(() => result.current.locate());
    expect(result.current).toMatchObject({ locating: true, error: "" });
  });

  it("explains when the browser has no geolocation", () => {
    const { result } = renderHook(() => useGeolocation(vi.fn()));
    act(() => result.current.locate());
    expect(result.current.error).toBe(
      "This browser cannot share a location. Type your city instead.",
    );
    expect(result.current.locating).toBe(false);
  });
});

describe("usePlaceSearch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("does nothing below the minimum query length", async () => {
    const fake = mockFetch({ "/api/places": () => jsonResponse({ places: [NEW_DELHI] }) });
    const { result } = renderHook(() => usePlaceSearch(" d "));
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(result.current).toEqual({ results: [], loading: false, error: "" });
    expect(fake).not.toHaveBeenCalled();
  });

  it("debounces typing and searches once for the final query", async () => {
    const fake = mockFetch({ "/api/places": () => jsonResponse({ places: [NEW_DELHI] }) });
    const { result, rerender } = renderHook(({ query }) => usePlaceSearch(query), {
      initialProps: { query: "de" },
    });
    expect(result.current.loading).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(200));
    rerender({ query: "del" });
    await act(() => vi.advanceTimersByTimeAsync(299));
    expect(fake).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(fake).toHaveBeenCalledTimes(1);
    expect(fake.mock.calls[0]?.[0]).toBe("/api/places?q=del");
    // The debounce has fired; the rest is promises, which waitFor polls with real timers.
    vi.useRealTimers();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toEqual({ results: [NEW_DELHI], loading: false, error: "" });
  });

  it("trims and encodes the query", async () => {
    const fake = mockFetch({ "/api/places": () => jsonResponse({ places: [] }) });
    renderHook(() => usePlaceSearch("  São Paulo & co "));
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(fake.mock.calls[0]?.[0]).toBe(`/api/places?q=${encodeURIComponent("São Paulo & co")}`);
  });

  it("aborts the previous request when the query changes", async () => {
    const signals: AbortSignal[] = [];
    mockFetch({
      "/api/places": (url, init) => {
        if (init?.signal) signals.push(init.signal);
        return url.endsWith("q=de")
          ? pendingUntilAborted(init)
          : jsonResponse({ places: [LAHORE] });
      },
    });
    const { result, rerender } = renderHook(({ query }) => usePlaceSearch(query), {
      initialProps: { query: "de" },
    });
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(signals).toHaveLength(1);
    rerender({ query: "la" });
    expect(signals[0]?.aborted).toBe(true);
    expect(result.current.loading).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(300));
    // The debounce has fired; the rest is promises, which waitFor polls with real timers.
    vi.useRealTimers();
    await waitFor(() => expect(result.current.results).toEqual([LAHORE]));
    expect(signals[1]?.aborted).toBe(false);
    expect(result.current.error).toBe("");
  });

  it("aborts on unmount", async () => {
    let signal: AbortSignal | undefined;
    mockFetch({
      "/api/places": (_url, init) => {
        signal = init?.signal ?? undefined;
        return pendingUntilAborted(init);
      },
    });
    const { unmount } = renderHook(() => usePlaceSearch("delhi"));
    await act(() => vi.advanceTimersByTimeAsync(300));
    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it("reports a failed search", async () => {
    mockFetch({
      "/api/places": () => jsonResponse({ error: { message: "Type 2 to 80 characters." } }, 422),
    });
    const { result } = renderHook(() => usePlaceSearch("delhi"));
    await act(() => vi.advanceTimersByTimeAsync(300));
    // The debounce has fired; the rest is promises, which waitFor polls with real timers.
    vi.useRealTimers();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toEqual({
      results: [],
      loading: false,
      error: "Type 2 to 80 characters.",
    });
  });

  it("uses the generic message for a malformed response", async () => {
    mockFetch({ "/api/places": () => jsonResponse({ nope: true }) });
    const { result } = renderHook(() => usePlaceSearch("delhi"));
    await act(() => vi.advanceTimersByTimeAsync(300));
    // The debounce has fired; the rest is promises, which waitFor polls with real timers.
    vi.useRealTimers();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe("Something went wrong. Please try again.");
  });
});

describe("recentHistory and liveAnnouncement", () => {
  const turn = (index: number): ChatTurn => ({
    role: index % 2 === 0 ? "user" : "assistant",
    content: `turn ${String(index)}`,
  });

  it("keeps only the most recent turns", () => {
    const turns = Array.from({ length: 10 }, (_, index) => turn(index));
    const recent = recentHistory(turns);
    expect(recent).toHaveLength(LIMITS.chatHistoryMax);
    expect(recent[0]?.content).toBe("turn 4");
    expect(recent.at(-1)?.content).toBe("turn 9");
    expect(recentHistory([])).toEqual([]);
  });

  it("truncates long turns without changing the originals", () => {
    const long: ChatTurn = { role: "assistant", content: "x".repeat(LIMITS.chatReplyMax + 50) };
    const [trimmed] = recentHistory([long]);
    expect(trimmed?.content).toHaveLength(LIMITS.chatReplyMax);
    expect(long.content).toHaveLength(LIMITS.chatReplyMax + 50);
  });

  it("announces thinking, then only the newest assistant reply", () => {
    expect(liveAnnouncement([], true)).toBe("AirShift is thinking.");
    expect(liveAnnouncement([], false)).toBe("");
    expect(liveAnnouncement([turn(0)], false)).toBe("");
    expect(liveAnnouncement([turn(0), turn(1)], false)).toBe("AirShift replied: turn 1");
    expect(liveAnnouncement([turn(0), turn(1)], true)).toBe("AirShift is thinking.");
  });
});

describe("useAssistantChat", () => {
  const household = makeHousehold();

  it("ignores blank messages", async () => {
    const fake = mockFetch({
      "/api/assistant": () => jsonResponse({ reply: "x", source: "engine" }),
    });
    const { result } = renderHook(() => useAssistantChat(household));
    await act(() => result.current.send("   "));
    expect(fake).not.toHaveBeenCalled();
    expect(result.current.turns).toEqual([]);
  });

  it("adds the question and the reply, and announces the reply", async () => {
    const fake = mockFetch({
      "/api/assistant": () => jsonResponse({ reply: "Yes, after 2 PM.", source: "ai" }),
    });
    const { result } = renderHook(() => useAssistantChat(household));
    await act(() => result.current.send("  Can we walk?  "));
    expect(result.current.turns).toEqual([
      { role: "user", content: "Can we walk?" },
      { role: "assistant", content: "Yes, after 2 PM." },
    ]);
    expect(result.current.busy).toBe(false);
    expect(result.current.announcement).toBe("AirShift replied: Yes, after 2 PM.");
    expect(sentBody(fake)).toEqual({ household, history: [], message: "Can we walk?" });
  });

  it("refuses a second question while busy", async () => {
    const fake = mockFetch({ "/api/assistant": (_url, init) => pendingUntilAborted(init) });
    const { result } = renderHook(() => useAssistantChat(household));
    act(() => void result.current.send("First"));
    expect(result.current.busy).toBe(true);
    expect(result.current.announcement).toBe("AirShift is thinking.");
    await act(() => result.current.send("Second"));
    expect(fake).toHaveBeenCalledTimes(1);
    expect(result.current.turns).toEqual([{ role: "user", content: "First" }]);
  });

  it("shows an error and keeps the question", async () => {
    mockFetch({
      "/api/assistant": () => jsonResponse({ error: { message: "Service down." } }, 502),
    });
    const { result } = renderHook(() => useAssistantChat(household));
    await act(() => result.current.send("Hello"));
    expect(result.current.error).toBe("Service down.");
    expect(result.current.turns).toEqual([{ role: "user", content: "Hello" }]);
    expect(result.current.busy).toBe(false);
  });

  it("uses a fallback message for non-Error failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error(""))),
    );
    const { result } = renderHook(() => useAssistantChat(household));
    await act(() => result.current.send("Hello"));
    expect(result.current.error).toBe("AirShift could not answer. Try again.");
  });

  it("aborts a pending question on unmount without showing an error", async () => {
    let signal: AbortSignal | undefined;
    mockFetch({
      "/api/assistant": (_url, init) => {
        signal = init?.signal ?? undefined;
        return pendingUntilAborted(init);
      },
    });
    const { result, unmount } = renderHook(() => useAssistantChat(household));
    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.send("Hello");
    });
    await waitFor(() => expect(signal).toBeDefined());
    unmount();
    expect(signal?.aborted).toBe(true);
    await expect(pending).resolves.toBeUndefined();
  });
});

describe("useAirShift", () => {
  const household = makeHousehold();

  it("starts empty and hydrated", () => {
    const { result } = renderHook(() => useAirShift());
    expect(result.current).toMatchObject({
      saved: null,
      plan: null,
      hydrated: true,
      editing: false,
      busy: false,
      message: "",
      serverErrors: {},
    });
  });

  it("submits, stores the server's date and builds the plan locally", async () => {
    const fake = mockFetch({ "/api/plan": () => jsonResponse(planResponse()) });
    const { result } = renderHook(() => useAirShift());
    await act(() => result.current.submit(household));
    expect(sentBody(fake)).toEqual(household);
    expect(result.current.saved?.household).toEqual({ ...household, date: DELHI_DATE });
    expect(result.current.plan?.date).toBe(DELHI_DATE);
    expect(result.current.plan?.hourly).toEqual(planResponse().hourly);
    expect(result.current.busy).toBe(false);
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    expect(stored.household.date).toBe(DELHI_DATE);
  });

  it("focuses the plan title after a new plan renders", async () => {
    mockFetch({ "/api/plan": () => jsonResponse(planResponse()) });
    const title = document.createElement("h1");
    title.id = "plan-title";
    title.tabIndex = -1;
    document.body.append(title);
    const { result } = renderHook(() => useAirShift());
    await act(() => result.current.submit(household));
    expect(title).toHaveFocus();
    title.remove();
  });

  it("changes the date by resubmitting the saved household", async () => {
    const fake = mockFetch({
      "/api/plan": (_url, init) => {
        const body = JSON.parse(String(init?.body)) as { date?: string };
        return jsonResponse(planResponse(body.date));
      },
    });
    const { result } = renderHook(() => useAirShift());
    await act(() => result.current.changeDate("2026-11-30"));
    expect(fake).not.toHaveBeenCalled();

    await act(() => result.current.submit(household));
    await act(() => result.current.changeDate("2026-11-30"));
    expect(sentBody(fake, 1)).toMatchObject({ date: "2026-11-30" });
    expect(result.current.plan?.date).toBe("2026-11-30");
  });

  it("keeps field errors and the message from a failed request", async () => {
    mockFetch({
      "/api/plan": () =>
        jsonResponse(
          { error: { message: "Some details need fixing.", fields: { notes: "Too long." } } },
          422,
        ),
    });
    const { result } = renderHook(() => useAirShift());
    await act(() => result.current.submit(household));
    expect(result.current.message).toBe("Some details need fixing.");
    expect(result.current.serverErrors).toEqual({ notes: "Too long." });
    expect(result.current.saved).toBeNull();
    expect(result.current.busy).toBe(false);
  });

  it("uses a fallback message when the error has none", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error(""))),
    );
    const { result } = renderHook(() => useAirShift());
    await act(() => result.current.submit(household));
    expect(result.current.message).toBe("Could not read the air. Please try again.");
    expect(result.current.serverErrors).toEqual({});
  });

  it("cancels an earlier request when a new one starts", async () => {
    const signals: AbortSignal[] = [];
    mockFetch({
      "/api/plan": (_url, init) => {
        if (init?.signal) signals.push(init.signal);
        return signals.length === 1 ? pendingUntilAborted(init) : jsonResponse(planResponse());
      },
    });
    const { result } = renderHook(() => useAirShift());
    let first: Promise<void> = Promise.resolve();
    act(() => {
      first = result.current.submit(household);
    });
    expect(result.current.busy).toBe(true);
    await act(() => result.current.submit(makeHousehold({ eveningWalk: false })));
    await act(() => first);
    expect(signals[0]?.aborted).toBe(true);
    expect(result.current.message).toBe("");
    expect(result.current.busy).toBe(false);
    expect(result.current.saved?.household.eveningWalk).toBe(false);
  });

  it("toggles editing and resets", async () => {
    mockFetch({ "/api/plan": () => jsonResponse(planResponse()) });
    const { result } = renderHook(() => useAirShift());
    await act(() => result.current.submit(household));
    act(() => result.current.startEditing());
    expect(result.current.editing).toBe(true);
    act(() => result.current.stopEditing());
    expect(result.current.editing).toBe(false);
    act(() => result.current.startEditing());
    act(() => result.current.reset());
    expect(result.current).toMatchObject({ saved: null, plan: null, editing: false });
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("restores a saved plan from storage", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ household: { ...household, date: DELHI_DATE }, response: planResponse() }),
    );
    const { result } = renderHook(() => useAirShift());
    expect(result.current.plan?.place.name).toBe(household.place.name);
  });
});
