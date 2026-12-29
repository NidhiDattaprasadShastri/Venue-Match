import { readFileSync } from "node:fs";
import path from "node:path";
import type { Venue } from "./types";

const DATA_DIR = process.env.DATA_DIR ?? path.join(__dirname, "..", "data");

export function loadVenues(file = path.join(DATA_DIR, "venues.json")): Venue[] {
  const parsed = JSON.parse(readFileSync(file, "utf8"));
  const venues: unknown = parsed.venues;
  if (!Array.isArray(venues) || venues.length === 0) {
    throw new Error(`${file}: expected a non-empty "venues" array`);
  }
  for (const v of venues as Venue[]) {
    const ok =
      typeof v.id === "string" &&
      Array.isArray(v.spaces) &&
      v.spaces.length > 0 &&
      ["weekday", "friday", "saturday"].every((d) => Number.isFinite(v.minimums?.[d as keyof Venue["minimums"]])) &&
      Number.isFinite(v.serviceChargePct) &&
      Number.isFinite(v.taxPct) &&
      Array.isArray(v.tags);
    if (!ok) throw new Error(`${file}: venue ${v?.id ?? "(no id)"} is malformed`);
  }
  return venues as Venue[];
}

export function loadSampleBriefs(file = path.join(DATA_DIR, "briefs.json")): unknown[] {
  try {
    return JSON.parse(readFileSync(file, "utf8")).briefs ?? [];
  } catch {
    return [];
  }
}
