import { type Band, BANDS } from "./categories";
import type { Household } from "./profile";
import { PURIFIER_REDUCTION } from "./science";
import { friendlyTime } from "./time";

/** How strong the evidence behind a tip is. */
export type Evidence = "measured" | "guidance";

export interface Tip {
  id: string;
  title: string;
  /** What to do, concretely. */
  how: string;
  /** The direct effect of doing it. */
  impact: string;
  evidence: Evidence;
  source: string;
}

/** What the day looks like, as far as the tips need to know. */
export interface DayFacts {
  worstBand: Band;
  ventilateAt: number;
  ventilatePm25: number;
  peakAt: number;
  peakPm25: number;
  /** Whether any planned outdoor time falls in a Poor or worse hour. */
  outdoorInPoorAir: boolean;
}

const atLeast = (band: Band, threshold: Band): boolean =>
  BANDS.indexOf(band) >= BANDS.indexOf(threshold);

const isSensitive = (household: Household): boolean =>
  household.conditions.length > 0 ||
  household.children ||
  household.olderAdults ||
  household.age !== "adult";

function ventilationTip(facts: DayFacts): Tip {
  return {
    id: "ventilate",
    title: `Air out the home at ${friendlyTime(facts.ventilateAt)}`,
    how: "Open windows wide for 10 to 15 minutes, then close them again.",
    impact: `PM2.5 is forecast at ${String(Math.round(facts.ventilatePm25))} µg/m³ then, the cleanest hour between 7 AM and 9 PM, against a peak of ${String(Math.round(facts.peakPm25))} µg/m³ at ${friendlyTime(facts.peakAt)}. You refresh the air without letting the worst of it in.`,
    evidence: "measured",
    source: "Open-Meteo forecast (CAMS)",
  };
}

function purifierTips(household: Household): Tip[] {
  if (household.home.purifier) {
    return [
      {
        id: "purifier-use",
        title: "Run your purifier where you sleep, door closed",
        how: "Keep it on auto or high in the bedroom overnight. Its clean-air delivery rate (CADR, in cubic feet per minute) should be at least two-thirds of the room's floor area in square feet.",
        impact: `Sleep is your longest block indoors. In homes with windows shut, HEPA purifiers cut indoor PM2.5 by ${String(Math.round(PURIFIER_REDUCTION * 100))}% to 78%.`,
        evidence: "measured",
        source: "Xiang et al. 2021; AHAM two-thirds sizing rule",
      },
    ];
  }
  return [
    {
      id: "purifier-buy",
      title: "If you can, add one HEPA purifier for the bedroom",
      how: "Pick a true-HEPA unit whose CADR (cubic feet per minute) is at least two-thirds of the bedroom's area in square feet. Run it overnight with the door closed.",
      impact: `In homes with windows shut, HEPA purifiers cut indoor PM2.5 by ${String(Math.round(PURIFIER_REDUCTION * 100))}% to 78%. AirShift counts only the low end.`,
      evidence: "measured",
      source: "Xiang et al. 2021; AHAM two-thirds sizing rule",
    },
    {
      id: "diy-box",
      title: "No budget? Build a box-fan air cleaner",
      how: "Tape a MERV 13 filter (or four, as a cube) to the intake side of a box fan, airflow arrow pointing into the fan.",
      impact:
        "The US EPA lists DIY box-fan cleaners as a low-cost temporary option for smoky days. They are not a substitute for a certified purifier.",
      evidence: "guidance",
      source: "US EPA, DIY air cleaners research",
    },
  ];
}

function sourceTips(household: Household): Tip[] {
  const tips: Tip[] = [];
  if (household.home.incense) {
    tips.push({
      id: "incense",
      title: "Skip incense, mosquito coils and candles on smog days",
      how: "Use a plug-in or net instead of a coil, and light diyas or incense only with a window open in the cleanest hour.",
      impact:
        "Burning them releases fine particles straight into the air you are trying to keep clean, on top of what leaks in from outside.",
      evidence: "guidance",
      source: "US EPA indoor particulate matter guidance",
    });
  }
  tips.push(
    household.home.cookingFuel === "biomass"
      ? {
          id: "cooking-biomass",
          title: "Cook on LPG or electric whenever you can",
          how: "If wood, dung or crop waste is the only option, cook outdoors or under a chimney, never in a closed room.",
          impact:
            "The WHO names cooking with solid fuels as a leading cause of household air pollution and disease.",
          evidence: "guidance",
          source: "WHO household air pollution fact sheet",
        }
      : {
          id: "cooking",
          title: "Run the chimney or exhaust while you cook",
          how: "Switch it on before you start, use lids, and keep it running 10 minutes after.",
          impact:
            "Frying and high-heat cooking make fine particles indoors. Venting them out matters more when windows stay shut.",
          evidence: "guidance",
          source: "US EPA indoor particulate matter guidance",
        },
  );
  tips.push({
    id: "wet-clean",
    title: "Wet-mop instead of sweeping",
    how: "Mop floors and damp-dust surfaces; avoid dry brooms and dusters on smog days.",
    impact: "Sweeping lifts settled dust and particles back into the air you breathe.",
    evidence: "guidance",
    source: "US EPA indoor particulate matter guidance",
  });
  return tips;
}

function protectionTips(household: Household, facts: DayFacts): Tip[] {
  if (
    !facts.outdoorInPoorAir &&
    !(isSensitive(household) && atLeast(facts.worstBand, "moderate"))
  ) {
    return [];
  }
  const tips: Tip[] = [
    {
      id: "n95",
      title: "Wear a well-fitted N95 or FFP2 outdoors",
      how: "It must seal around nose and chin; check by breathing out sharply. Cloth and loose surgical masks leak at the sides.",
      impact:
        "An N95 is certified to filter at least 95% of the most penetrating particle size, but only if it seals. Most are not made to fit young children, so keep children's outdoor time short instead.",
      evidence: "measured",
      source: "NIOSH 42 CFR Part 84",
    },
  ];
  if (household.conditions.includes("asthma")) {
    tips.push({
      id: "asthma",
      title: "Keep your reliever inhaler with you",
      how: "Follow your asthma action plan and talk to your doctor if you need your reliever more often than usual.",
      impact:
        "Fine particles are a known asthma trigger; being prepared turns a bad hour into a manageable one.",
      evidence: "guidance",
      source: "CPCB NAQI health statements",
    });
  }
  return tips;
}

/**
 * Indoor and personal tips for this household and day. Every tip says what to do, what it
 * changes, and how strong the evidence is.
 * @param household - validated household.
 * @param facts - the day's forecast highlights.
 */
export function indoorTips(household: Household, facts: DayFacts): Tip[] {
  return [
    ventilationTip(facts),
    ...purifierTips(household),
    ...sourceTips(household),
    ...protectionTips(household, facts),
  ];
}

/** Choices that cut the smog itself, for the whole neighbourhood. */
export function communityActions(household: Household): Tip[] {
  const actions: Tip[] = [
    {
      id: "no-burning",
      title: "Never burn leaves, garbage or crop waste",
      how: "Compost leaves and hand waste to collection; report open burning to your municipal helpline.",
      impact:
        "Open burning puts smoke at street level where people breathe, and it is a major winter smog source in Indian cities.",
      evidence: "guidance",
      source: "CPCB Graded Response Action Plan (GRAP)",
    },
    {
      id: "no-idling",
      title: "Switch the engine off when you wait",
      how: "At long signals, school gates and pickups, turn the engine off instead of idling.",
      impact:
        "An idling engine burns fuel for zero distance and adds exhaust right where people are standing.",
      evidence: "guidance",
      source: "US EPA, idling reduction",
    },
  ];
  if (household.commute?.mode === "car") {
    actions.push({
      id: "carpool",
      title: "Share the car or switch two days a week",
      how: "Carpool with a colleague or take the metro or bus on two commuting days.",
      impact:
        "Sharing a car halves each person's share of its emissions; the numbers for your commute are below.",
      evidence: "measured",
      source: "DESNZ/DEFRA 2025 conversion factors",
    });
  }
  return actions;
}
