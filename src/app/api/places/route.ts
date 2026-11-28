import { createPlacesHandler } from "@/lib/http/handlers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = createPlacesHandler({});
