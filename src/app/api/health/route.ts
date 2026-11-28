import { NextResponse } from "next/server";
import { getModel } from "@/lib/ai/registry";

export const dynamic = "force-dynamic";

/** Liveness probe. Reports which AI is configured, by name only, without exposing any secret. */
export function GET(): NextResponse {
  return NextResponse.json(
    { status: "ok", ai: getModel()?.label ?? "offline" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
