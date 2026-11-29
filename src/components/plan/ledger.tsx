import type { JSX } from "react";
import type { AirPlan, ScheduledBlock } from "@/lib/air/plan";
import { clock } from "@/lib/air/time";
import { SETTING_STYLE } from "./settings";

type DayView = "usual" | "shifted";

const ug = (value: number): string => Math.round(value).toLocaleString("en-IN");

interface Row {
  block: ScheduledBlock;
  /** The usual-day version when this block changed in the shifted day. */
  was?: ScheduledBlock;
}

function rows(plan: AirPlan, view: DayView): Row[] {
  const usual = new Map(plan.baseline.blocks.map((block) => [block.id, block]));
  const blocks = (view === "usual" ? plan.baseline : plan.improved).blocks.filter(
    (block) => block.kind !== "home",
  );
  return blocks.map((block) => {
    const original = usual.get(block.id);
    const changed =
      view === "shifted" &&
      original &&
      (original.start !== block.start || original.setting !== block.setting);
    return changed ? { block, was: original } : { block };
  });
}

function homeTotal(plan: AirPlan, view: DayView): number {
  return (view === "usual" ? plan.baseline : plan.improved).blocks
    .filter((block) => block.kind === "home")
    .reduce((sum, block) => sum + block.exposure.doseUg, 0);
}

function Line({ block, struck }: { block: ScheduledBlock; struck?: boolean }): JSX.Element {
  const cls = struck ? "struck" : "";
  return (
    <tr className={struck ? "" : "border-b border-line"}>
      <td className={`num py-2 pr-3 whitespace-nowrap ${cls}`}>
        {clock(block.start)}–{clock(block.start + block.duration)}
      </td>
      <th scope="row" className={`py-2 pr-3 text-left font-medium ${cls}`}>
        {struck && <span className="sr-only">Was: </span>}
        {block.label}
        <span className="block text-xs font-normal text-muted">
          {SETTING_STYLE[block.setting].label}
        </span>
      </th>
      <td className={`num py-2 pr-3 text-right ${cls}`}>
        {Math.round(block.exposure.breathedMean)}
      </td>
      <td className={`num py-2 text-right ${cls}`}>{ug(block.exposure.doseUg)}</td>
    </tr>
  );
}

/** The day as a receipt: every block, the air breathed and the dose, with changes marked. */
export function Ledger({ plan, view = "shifted" }: { plan: AirPlan; view?: DayView }): JSX.Element {
  const total = view === "usual" ? plan.baseline.total : plan.improved.total;
  return (
    // On narrow screens the table scrolls sideways; keyboard users must be able to focus the
    // scroll container to reach it (WCAG 2.1.1, axe scrollable-region-focusable).
    <section aria-labelledby="ledger-title" tabIndex={0} className="card overflow-x-auto p-5">
      <h2 id="ledger-title" className="text-2xl">
        The numbers, activity by activity
      </h2>
      <p className="hint mt-1">
        Crossed-out lines are your usual times; the line under each is the shifted version.
      </p>
      <table className="mt-3 w-full min-w-[520px] text-sm">
        <caption className="sr-only">
          {view === "usual"
            ? "Your usual day"
            : "Your shifted day, with changed blocks shown after their crossed-out originals"}
          : time, activity, PM2.5 breathed and dose inhaled.
        </caption>
        <thead>
          <tr className="hint font-semibold border-b border-ink text-left">
            <th scope="col" className="py-2 pr-3">
              Time
            </th>
            <th scope="col" className="py-2 pr-3">
              Activity
            </th>
            <th scope="col" className="py-2 pr-3 text-right">
              Breathed <span className="normal-case">µg/m³</span>
            </th>
            <th scope="col" className="py-2 text-right">
              Inhaled <span className="normal-case">µg</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows(plan, view).map(({ block, was }) => (
            <LedgerRows key={block.id} block={block} was={was} />
          ))}
          <tr className="border-b border-line">
            <td className="num py-2 pr-3">rest</td>
            <th scope="row" className="py-2 pr-3 text-left font-medium">
              At home
            </th>
            <td className="py-2 pr-3" />
            <td className="num py-2 text-right">{ug(homeTotal(plan, view))}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr className="font-semibold">
            <th scope="row" colSpan={3} className="py-3 text-left">
              Total breathed in
            </th>
            <td className="num py-3 text-right text-lg">{ug(total.doseUg)} µg</td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}

function LedgerRows({ block, was }: Row): JSX.Element {
  return (
    <>
      {was && <Line block={was} struck />}
      <Line block={block} />
    </>
  );
}
