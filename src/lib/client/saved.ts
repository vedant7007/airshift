import { z } from "zod";
import { householdSchema, type Household, type Place, placeSchema } from "@/lib/air/profile";
import { planResponseSchema, type PlanResponse } from "./api";

/** What survives a page reload: the household and the last forecast day. */
export interface Saved {
  household: Household;
  response: PlanResponse;
}

const savedSchema = z.object({ household: householdSchema, response: planResponseSchema });

/**
 * Restores saved state from untrusted storage. Everything is re-validated with the same schemas
 * the API uses, so tampered storage can never crash the page.
 * @param value - untrusted JSON.
 */
export function restoreSaved(value: unknown): Saved | null {
  const parsed = savedSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * Restores the last chosen place from untrusted storage.
 * @param value - untrusted JSON.
 */
export function restorePlace(value: unknown): Place | null {
  const parsed = placeSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
