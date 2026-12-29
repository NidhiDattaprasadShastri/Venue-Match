import type { DayKey, Estimate, Venue } from "./types";

const toCents = (dollars: number): number => Math.round(dollars * 100);
const toDollars = (cents: number): number => cents / 100;

export function estimateCost(
  minimum: number,
  serviceChargePct: number,
  taxPct: number,
): Estimate {
  if (![minimum, serviceChargePct, taxPct].every((n) => Number.isFinite(n) && n >= 0)) {
    throw new RangeError("minimum and percentages must be non-negative numbers");
  }
  const minCents = toCents(minimum);
  const serviceCents = Math.round((minCents * serviceChargePct) / 100);
  const taxCents = Math.round(((minCents + serviceCents) * taxPct) / 100);
  return {
    minimum: toDollars(minCents),
    serviceCharge: toDollars(serviceCents),
    tax: toDollars(taxCents),
    total: toDollars(minCents + serviceCents + taxCents),
  };
}

export function estimateForVenue(venue: Venue, day: DayKey): Estimate {
  return estimateCost(venue.minimums[day], venue.serviceChargePct, venue.taxPct);
}

export function formatUsd(amount: number): string {
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD" });
}
