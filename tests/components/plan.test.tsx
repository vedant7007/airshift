// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AssistantChat } from "@/components/plan/assistant-chat";
import { ChangesList } from "@/components/plan/changes-list";
import { CoachingCard } from "@/components/plan/coaching-card";
import { DayPicker } from "@/components/plan/day-picker";
import { EmissionsPanel } from "@/components/plan/emissions-panel";
import { HourlyTable } from "@/components/plan/hourly-table";
import { PlanView } from "@/components/plan/plan-view";
import { DayTimeline } from "@/components/plan/day-timeline";
import { TipsList } from "@/components/plan/tips-list";
import { emissionsReport } from "@/lib/air/emissions";
import { buildPlan } from "@/lib/air/plan";
import type { Household } from "@/lib/air/profile";
import { DELHI_DATE, delhiDay, flatDay, HOUSEHOLD_INPUT, makeHousehold } from "../fixtures";
import { axeViolations } from "./a11y";
import {
  FORECAST_DATES,
  jsonResponse,
  LAHORE,
  mockFetch,
  pendingUntilAborted,
  planResponse,
  sentBody,
} from "./helpers";

const ug = (value: number): string => Math.round(value).toLocaleString("en-IN");

const scrollIntoView = vi.fn();

beforeAll(() => {
  // jsdom does not implement scrolling; ChatLog scrolls the newest turn into view.
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderPlan(household: Household = makeHousehold()) {
  const plan = buildPlan(household, DELHI_DATE, delhiDay());
  const actions = { onPlace: vi.fn(), onDate: vi.fn(), onEdit: vi.fn(), onReset: vi.fn() };
  const view = render(
    <PlanView
      plan={plan}
      household={household}
      response={planResponse()}
      busy={false}
      message=""
      {...actions}
    />,
  );
  return { ...view, plan, actions, user: userEvent.setup() };
}

const ledger = () => screen.getByRole("region", { name: "The numbers, activity by activity" });
const ledgerTotal = () =>
  within(ledger()).getByRole("rowheader", { name: "Total breathed in" }).nextElementSibling;

describe("PlanView", () => {
  it("renders the place, the day, the three answers and the main sections", () => {
    const { plan } = renderPlan();
    expect(screen.getByRole("heading", { level: 1, name: "New Delhi" })).toHaveAttribute(
      "id",
      "plan-title",
    );
    expect(screen.getByText("Your cleaner day · Sunday 29 November")).toBeInTheDocument();
    expect(screen.getByText(/the WHO daily limit/)).toHaveTextContent(
      `${plan.day.whoMultiple.toFixed(1)}× the WHO daily limit`,
    );
    expect(screen.getByText("Best time to be outside")).toBeInTheDocument();
    expect(
      screen.getByText(`${String(Math.round(plan.saved.share * 100))}% less`),
    ).toBeInTheDocument();
    for (const name of [
      "Your day, before and after",
      "The numbers, activity by activity",
      "What to change, and why",
      "Cleaner air at home",
      "Help cut the smog itself",
      "Your commute’s smoke",
      "Ask AirShift",
      "How AirShift counts",
    ]) {
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    }
  });

  it("shows the shifted day in the ledger, with each original crossed out", () => {
    const { plan } = renderPlan();
    expect(plan.improved.total.doseUg).toBeLessThan(plan.baseline.total.doseUg);
    expect(ledgerTotal()).toHaveTextContent(`${ug(plan.improved.total.doseUg)} µg`);
    const struck = ledger().querySelectorAll("th.struck");
    expect(struck.length).toBeGreaterThan(0);
    expect(within(ledger()).getAllByText("Was:", { exact: false })).toHaveLength(struck.length);
    expect(within(ledger()).getByRole("table")).toHaveAccessibleName(/crossed-out originals/);
  });

  it("shows an error from a failed change of place", () => {
    const plan = buildPlan(makeHousehold(), DELHI_DATE, delhiDay());
    render(
      <PlanView
        plan={plan}
        household={makeHousehold()}
        response={planResponse()}
        busy
        message="The air quality service could not be reached."
        onPlace={vi.fn()}
        onDate={vi.fn()}
        onEdit={vi.fn()}
        onReset={vi.fn()}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The air quality service could not be reached.",
    );
    expect(screen.getByRole("status")).toHaveTextContent("Updating the plan…");
    expect(screen.getByRole("button", { name: "Change location" })).toBeDisabled();
  });

  it("lets keyboard users focus the sideways-scrolling ledger", async () => {
    const { user } = renderPlan();
    expect(ledger()).toHaveAttribute("tabindex", "0");
    ledger().focus();
    expect(ledger()).toHaveFocus();
    await user.tab({ shift: true });
    expect(ledger()).not.toHaveFocus();
  });

  it("wires the header actions", async () => {
    const { actions, user } = renderPlan();
    await user.click(screen.getByRole("button", { name: "Edit routine" }));
    await user.click(screen.getByRole("button", { name: "Start over" }));
    await user.click(screen.getByRole("button", { name: "Mon 30" }));
    expect(actions.onEdit).toHaveBeenCalledTimes(1);
    expect(actions.onReset).toHaveBeenCalledTimes(1);
    expect(actions.onDate).toHaveBeenCalledWith("2026-11-30");
  });

  it("lists notes about the routine when the plan has conflicts", () => {
    const household = makeHousehold({
      exercise: { at: 540, minutes: 45 },
      commute: { ...HOUSEHOLD_INPUT.commute!, daysPerWeek: 7 },
    });
    const { plan } = renderPlan(household);
    if (plan.conflicts.length === 0) throw new Error("expected this routine to conflict");
    const notes = screen.getByRole("list", { name: "Notes about your routine" });
    expect(within(notes).getAllByRole("listitem")).toHaveLength(plan.conflicts.length);
  });

  it("leaves out the emissions panel for a household that does not commute", () => {
    renderPlan(makeHousehold({ commute: null }));
    expect(screen.queryByRole("heading", { name: "Your commute’s smoke" })).not.toBeInTheDocument();
  });

  it("changes the place from the plan header", async () => {
    const { actions, user } = renderPlan();
    mockFetch({ "/api/places": () => jsonResponse({ places: [LAHORE] }) });
    await user.click(screen.getByRole("button", { name: "Change location" }));
    const input = screen.getByRole("combobox", { name: "Where do you live?" });
    expect(input).toHaveFocus();
    await user.type(input, "Lah");
    await user.click(await screen.findByRole("option", { name: LAHORE.name }));
    expect(actions.onPlace).toHaveBeenCalledWith(LAHORE);
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("can cancel a change of place", async () => {
    const { actions, user } = renderPlan();
    await user.click(screen.getByRole("button", { name: "Change location" }));
    await user.click(screen.getByRole("button", { name: "Keep New Delhi" }));
    expect(screen.getByRole("button", { name: "Change location" })).toBeInTheDocument();
    expect(actions.onPlace).not.toHaveBeenCalled();
  });

  it("has no axe violations", async () => {
    const { container } = renderPlan();
    expect(await axeViolations(container)).toEqual([]);
  });
});

describe("DayPicker", () => {
  it("marks the selected day and calls onSelect", async () => {
    const onSelect = vi.fn();
    render(
      <DayPicker dates={FORECAST_DATES} selected="2026-11-29" busy={false} onSelect={onSelect} />,
    );
    const group = screen.getByRole("group", { name: "Forecast day" });
    const buttons = within(group).getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual(["Sat 28", "Sun 29", "Mon 30"]);
    expect(buttons.map((button) => button.getAttribute("aria-pressed"))).toEqual([
      "false",
      "true",
      "false",
    ]);
    await userEvent.click(screen.getByRole("button", { name: "Sat 28" }));
    expect(onSelect).toHaveBeenCalledWith("2026-11-28");
  });

  it("disables every day while busy", () => {
    render(<DayPicker dates={FORECAST_DATES} selected="2026-11-29" busy onSelect={vi.fn()} />);
    for (const button of screen.getAllByRole("button")) expect(button).toBeDisabled();
  });
});

describe("ChangesList", () => {
  it("shows an empty state when the routine is already clean", () => {
    render(<ChangesList changes={[]} whys={{}} />);
    expect(screen.getByRole("heading", { name: "Changes" })).toBeInTheDocument();
    expect(screen.getByText(/already sits in the cleanest hours/)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("shows each change, preferring the coaching's why", () => {
    const plan = buildPlan(makeHousehold(), DELHI_DATE, delhiDay());
    const [first, ...rest] = plan.changes;
    if (!first) throw new Error("expected changes for the Delhi fixture");
    render(
      <ChangesList changes={plan.changes} whys={{ [first.id]: "Because the air is cleaner." }} />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(plan.changes.length);
    expect(within(items[0]!).getByText("Because the air is cleaner.")).toBeInTheDocument();
    expect(within(items[0]!).getByRole("heading", { name: first.title })).toBeInTheDocument();
    const share = Math.round(((first.doseBeforeUg - first.doseAfterUg) / first.doseBeforeUg) * 100);
    expect(within(items[0]!).getByText(`−${String(share)}%`)).toBeInTheDocument();
    rest.forEach((change, index) => {
      expect(within(items[index + 1]!).getByText(change.reason)).toBeInTheDocument();
    });
  });
});

describe("EmissionsPanel", () => {
  it("names the best switch and what it saves", () => {
    const report = emissionsReport(makeHousehold());
    const best = report?.alternatives[0];
    if (!report || !best) throw new Error("expected alternatives for a two-wheeler commute");
    render(<EmissionsPanel report={report} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(report.alternatives.length + 1);
    expect(screen.getByText("(your commute)")).toBeInTheDocument();
    const sentence = screen.getByText(/^Switching to/);
    expect(sentence).toHaveTextContent(
      `Switching to ${best.mode} saves ${Math.round(best.savedYearlyKg).toLocaleString("en-IN")} kg CO₂e a year.`,
    );
  });

  it("thanks a household that already commutes the lowest-emission way", () => {
    const report = emissionsReport(
      makeHousehold({ commute: { ...HOUSEHOLD_INPUT.commute!, mode: "cycle" } }),
    );
    if (!report) throw new Error("expected a report");
    expect(report.alternatives).toEqual([]);
    render(<EmissionsPanel report={report} />);
    expect(
      screen.getByText(/already commute the lowest-emission realistic way/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Switching to/)).not.toBeInTheDocument();
  });
});

describe("TipsList", () => {
  it("renders each tip with its evidence label", () => {
    const plan = buildPlan(makeHousehold(), DELHI_DATE, delhiDay());
    render(<TipsList id="tips" title="Cleaner air at home" intro="Matched." tips={plan.tips} />);
    const section = screen.getByRole("region", { name: "Cleaner air at home" });
    const items = within(section).getAllByRole("listitem");
    expect(items).toHaveLength(plan.tips.length);
    plan.tips.forEach((tip, index) => {
      const item = items[index]!;
      expect(within(item).getByRole("heading", { name: tip.title })).toBeInTheDocument();
      const label = tip.evidence === "measured" ? "Measured" : "Expert guidance";
      expect(within(item).getByText(`${label} · ${tip.source}`)).toBeInTheDocument();
    });
  });
});

describe("HourlyTable", () => {
  it("has one row per hour with its band", () => {
    render(<HourlyTable hourly={flatDay(40)} />);
    const table = screen.getByRole("table", { hidden: true });
    const body = within(table).getAllByRole("rowgroup", { hidden: true })[1]!;
    const rows = within(body).getAllByRole("row", { hidden: true });
    expect(rows).toHaveLength(24);
    expect(rows[0]).toHaveTextContent("00:00");
    expect(rows[23]).toHaveTextContent("23:00");
    expect(rows[5]).toHaveTextContent("40");
    expect(screen.getByText("Hour-by-hour forecast table")).toBeInTheDocument();
  });
});

describe("DayTimeline", () => {
  it("lists every non-home block of both days with its time and setting", () => {
    const plan = buildPlan(makeHousehold(), DELHI_DATE, delhiDay());
    render(
      <DayTimeline
        hourly={plan.hourly}
        usual={plan.baseline}
        shifted={plan.improved}
        summary="PM2.5 forecast for each hour"
      />,
    );
    const usual = screen.getByRole("list", { name: "Usual day" });
    const shifted = screen.getByRole("list", { name: "Shifted day" });
    const count = (blocks: typeof plan.baseline.blocks) =>
      blocks.filter((block) => block.kind !== "home" && block.kind !== "sleep").length;
    expect(within(usual).getAllByRole("listitem")).toHaveLength(count(plan.baseline.blocks));
    expect(within(shifted).getAllByRole("listitem")).toHaveLength(count(plan.improved.blocks));
    expect(
      within(usual).getByText(/^Workout outdoors, 6:30 AM to 7:15 AM, outdoors$/),
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "PM2.5 forecast for each hour" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Block colours" })).toHaveTextContent("Closed vehicle");
  });
});

describe("CoachingCard", () => {
  it("credits the AI model for the words when it wrote them", () => {
    const response = planResponse(DELHI_DATE, "ai");
    render(<CoachingCard coaching={response.coaching} status={response.ai} />);
    expect(screen.getByText("Words by Claude Haiku 5.5 · numbers by AirShift")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Move the workout to the afternoon" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("credits the engine otherwise", () => {
    const response = planResponse(DELHI_DATE, "engine");
    render(<CoachingCard coaching={response.coaching} status={response.ai} />);
    expect(screen.getByText("Written by the AirShift engine")).toBeInTheDocument();
    expect(screen.queryByText(/Words by/)).not.toBeInTheDocument();
  });

  it("tells users plainly when the AI allowance is used up or the AI failed", () => {
    const exhausted = planResponse(DELHI_DATE, "engine", "exhausted");
    const { rerender } = render(<CoachingCard coaching={exhausted.coaching} status="exhausted" />);
    expect(screen.getByRole("status")).toHaveTextContent(/today's AI allowance is used up/);
    rerender(<CoachingCard coaching={exhausted.coaching} status="error" />);
    expect(screen.getByRole("status")).toHaveTextContent(/did not respond/);
  });
});

describe("AssistantChat", () => {
  const household = makeHousehold();
  const input = () => screen.getByRole("textbox", { name: "Your question" });
  const send = () => screen.getByRole("button", { name: "Send" });

  it("sends a question and announces the reply", async () => {
    const fake = mockFetch({
      "/api/assistant": () =>
        jsonResponse({ reply: "Open the windows at 3 PM.", source: "engine" }),
    });
    const user = userEvent.setup();
    render(<AssistantChat household={household} />);
    expect(send()).toBeDisabled();
    await user.type(input(), "  When should I air the flat?  ");
    await user.click(send());

    const log = screen.getByRole("list", { name: "Conversation" });
    expect(await within(log).findByText("Open the windows at 3 PM.")).toBeInTheDocument();
    expect(within(log).getByText("When should I air the flat?")).toBeInTheDocument();
    expect(within(log).getByText("You said:", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("AirShift replied: Open the windows at 3 PM.")).toBeInTheDocument();
    expect(input()).toHaveValue("");
    expect(fake).toHaveBeenCalledWith(
      "/api/assistant",
      expect.objectContaining({ method: "POST" }),
    );
    expect(sentBody(fake)).toEqual({
      household,
      history: [],
      message: "When should I air the flat?",
    });
    expect(screen.queryByRole("group", { name: "Suggested questions" })).not.toBeInTheDocument();
    expect(scrollIntoView).toHaveBeenCalled();
  });

  it("explains when the AI allowance is used up", async () => {
    mockFetch({
      "/api/assistant": () =>
        jsonResponse({ reply: "Use an N95.", source: "engine", notice: "AI answers are resting." }),
    });
    const user = userEvent.setup();
    render(<AssistantChat household={household} />);
    await user.type(input(), "Masks?");
    await user.click(send());
    expect(await screen.findByText("AI answers are resting.")).toHaveAttribute("role", "status");
  });

  it("sends earlier turns as history on the next question", async () => {
    const replies = ["First answer.", "Second answer."];
    const fake = mockFetch({
      "/api/assistant": () => jsonResponse({ reply: replies.shift(), source: "ai" }),
    });
    const user = userEvent.setup();
    render(<AssistantChat household={household} />);
    await user.click(screen.getByRole("button", { name: /safe for my kids/ }));
    await screen.findByText("First answer.");
    await user.type(input(), "And tomorrow?{Enter}");
    await screen.findByText("Second answer.");
    expect(sentBody(fake, 1)).toMatchObject({
      message: "And tomorrow?",
      history: [
        { role: "user", content: "Is it safe for my kids to play outside this evening?" },
        { role: "assistant", content: "First answer." },
      ],
    });
  });

  it("shows that AirShift is thinking and blocks sending until the reply arrives", async () => {
    mockFetch({ "/api/assistant": (_url, init) => pendingUntilAborted(init) });
    const user = userEvent.setup();
    const { unmount } = render(<AssistantChat household={household} />);
    await user.type(input(), "Masks?{Enter}");
    expect(screen.getByText("AirShift is thinking...")).toBeInTheDocument();
    expect(screen.getByText("AirShift is thinking.")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Conversation" })).toHaveAttribute("aria-busy", "true");
    await user.type(input(), "More?");
    expect(send()).toBeDisabled();
    unmount();
  });

  it("shows an error alert when the assistant fails", async () => {
    mockFetch({
      "/api/assistant": () =>
        jsonResponse({ error: { message: "Too many requests. Try again in 30 seconds." } }, 429),
    });
    const user = userEvent.setup();
    render(<AssistantChat household={household} />);
    await user.type(input(), "Hello{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many requests. Try again in 30 seconds.",
    );
    await waitFor(() =>
      expect(screen.queryByText("AirShift is thinking...")).not.toBeInTheDocument(),
    );
  });

  it("has no axe violations after a conversation", async () => {
    mockFetch({ "/api/assistant": () => jsonResponse({ reply: "Yes.", source: "engine" }) });
    const user = userEvent.setup();
    const { container } = render(<AssistantChat household={household} />);
    await user.type(input(), "Is it safe?{Enter}");
    await screen.findByText("Yes.");
    expect(await axeViolations(container)).toEqual([]);
  });
});
