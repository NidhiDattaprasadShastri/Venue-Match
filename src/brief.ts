import type { Brief, DayKey, RawBrief } from "./types";
export class ValidationError extends Error {}

const DAY_ALIASES: Record<string, DayKey> = {
  weekday: "weekday",
  monday: "weekday",
  tuesday: "weekday",
  wednesday: "weekday",
  thursday: "weekday",
  friday: "friday",
  saturday: "saturday",
};

export function parseGuests(value: unknown): [number, number] {
  if (typeof value === "number") {
    if (!Number.isInteger(value) || value < 1) {
      throw new ValidationError("guests must be a positive whole number");
    }
    return [value, value];
  }
  if (typeof value === "string") {
    const match = value.trim().match(/^(\d+)\s*(?:to|-|–)\s*(\d+)$/i);
    if (match) {
      const min = Number(match[1]);
      const max = Number(match[2]);
      if (min < 1 || min > max) {
        throw new ValidationError("guest range must look like '12 to 16' with min <= max");
      }
      return [min, max];
    }
    if (/^\d+$/.test(value.trim())) return parseGuests(Number(value.trim()));
  }
  throw new ValidationError("guests must be a number or a range like '12 to 16'");
}

export function parseDay(value: unknown): DayKey {
  if (typeof value !== "string") throw new ValidationError("day is required");
  const day = DAY_ALIASES[value.trim().toLowerCase()];
  if (!day) {
    throw new ValidationError(
      `day '${value}' is not supported; use weekday, friday or saturday (venues publish no Sunday minimums)`,
    );
  }
  return day;
}

export function parseBudget(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new ValidationError("budget must be a positive number or null");
  }
  return value;
}

export function parseMustHaves(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || !value.every((t) => typeof t === "string")) {
    throw new ValidationError("mustHaves must be an array of strings");
  }
  return [...new Set(value.map((t) => t.trim().toLowerCase()).filter(Boolean))];
}

export function parseLayout(value: unknown): "seated" | "standing" {
  if (value === undefined || value === null) return "seated";
  if (typeof value !== "string") throw new ValidationError("style must be a string");
  return /stand|reception|cocktail|mingle/i.test(value) ? "standing" : "seated";
}

export function parseBrief(raw: RawBrief): Brief {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
    throw new ValidationError("request body must be a JSON object");
  }
  const [guestsMin, guestsMax] = parseGuests(raw.guests);
  return {
    id: typeof raw.id === "string" ? raw.id : null,
    occasion: typeof raw.occasion === "string" ? raw.occasion : null,
    guestsMin,
    guestsMax,
    day: parseDay(raw.day),
    budget: parseBudget(raw.budget),
    mustHaves: parseMustHaves(raw.mustHaves),
    layout: parseLayout(raw.style),
  };
}
