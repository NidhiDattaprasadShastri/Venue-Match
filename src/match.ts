import { estimateForVenue, formatUsd } from "./cost";
import type { Brief, Estimate, Match, Venue } from "./types";

export const TOP_N = 5;
const FULL_BUYOUT = "full-buyout";

interface Candidate {
  venue: Venue;
  space: string;
  capacity: number;
  estimate: Estimate;
}

export function hasMustHaves(venue: Venue, mustHaves: string[]): boolean {
  return mustHaves.every((tag) => venue.tags.includes(tag));
}

export function pickSpace(
  venue: Venue,
  brief: Brief,
): { space: string; capacity: number } | null {
  const capOf = (s: Venue["spaces"][number]) =>
    brief.layout === "seated" ? s.seatedCapacity : s.standingCapacity;

  if (brief.mustHaves.includes(FULL_BUYOUT)) {
    const total = venue.spaces.reduce((sum, s) => sum + capOf(s), 0);
    return total >= brief.guestsMax ? { space: "Full buyout (all spaces)", capacity: total } : null;
  }

  const fitting = venue.spaces
    .filter((s) => capOf(s) >= brief.guestsMax)
    .sort((a, b) => capOf(a) - capOf(b));
  if (fitting.length === 0) return null;
  return { space: fitting[0].name, capacity: capOf(fitting[0]) };
}
export function filterVenues(venues: Venue[], brief: Brief): Candidate[] {
  const out: Candidate[] = [];
  for (const venue of venues) {
    if (!hasMustHaves(venue, brief.mustHaves)) continue;
    const pick = pickSpace(venue, brief);
    if (!pick) continue;
    out.push({ venue, ...pick, estimate: estimateForVenue(venue, brief.day) });
  }
  return out;
}

const fill = (c: Candidate, brief: Brief) => brief.guestsMax / c.capacity;

export const COMFORTABLE_FILL = 0.5;
const isComfortable = (c: Candidate, brief: Brief) => fill(c, brief) >= COMFORTABLE_FILL;

export function rank(candidates: Candidate[], brief: Brief): Candidate[] {
  const snugger = (a: Candidate, b: Candidate) => fill(b, brief) - fill(a, brief);
  const byComfortThenCost = (a: Candidate, b: Candidate) =>
    Number(isComfortable(b, brief)) - Number(isComfortable(a, brief)) ||
    a.estimate.total - b.estimate.total ||
    snugger(a, b);

  if (brief.budget === null) return [...candidates].sort(byComfortThenCost);

  const budget = brief.budget;
  const within = candidates.filter((c) => c.estimate.total <= budget).sort(byComfortThenCost);
  const over = candidates
    .filter((c) => c.estimate.total > budget)
    .sort((a, b) => a.estimate.total - b.estimate.total || snugger(a, b));
  return [...within, ...over];
}

export function reasonFor(c: Candidate, brief: Brief, withinCount: number): string {
  const guests =
    brief.guestsMin === brief.guestsMax
      ? `${brief.guestsMax} guests`
      : `up to ${brief.guestsMax} guests`;
  const roomy = isComfortable(c, brief) ? "" : " (large for your group)";
  const room = `${c.space} holds ${c.capacity} ${brief.layout}${roomy}, fits ${guests}`;
  const tags = brief.mustHaves.length ? `, has ${brief.mustHaves.join(" + ")}` : "";
  const total = formatUsd(c.estimate.total);

  if (brief.budget === null) {
    return `${room}${tags}; ${total} all-in (no budget given, ranked by room fit, then price).`;
  }
  const diff = brief.budget - c.estimate.total;
  if (diff >= 0) {
    return `${room}${tags}; ${total} all-in, ${formatUsd(diff)} under budget.`;
  }
  const why = withinCount === 0 ? "no venue meets all requirements within budget" : `only ${withinCount} fit within budget`;
  return `${room}${tags}; ${total} all-in, ${formatUsd(-diff)} over budget (shown because ${why}).`;
}

export interface MatchResult {
  interpreted: {
    guestsMin: number;
    guestsMax: number;
    capacityCheckedAgainst: number;
    layout: Brief["layout"];
    day: Brief["day"];
    budget: number | null;
    mustHaves: string[];
  };
  totalCandidates: number;
  withinBudgetCount: number | null;
  results: Match[];
  notes: string[];
}

export function matchVenues(venues: Venue[], brief: Brief, knownTags: Set<string>): MatchResult {
  const candidates = filterVenues(venues, brief);
  const ranked = rank(candidates, brief).slice(0, TOP_N);
  const budget = brief.budget;
  const withinCount = budget === null ? null : candidates.filter((c) => c.estimate.total <= budget).length;

  const notes: string[] = [];
  if (brief.guestsMin !== brief.guestsMax) {
    notes.push(`Guest range ${brief.guestsMin}–${brief.guestsMax}: capacity checked against ${brief.guestsMax}. Minimums are flat, so cost does not change with headcount.`);
  }
  if (budget === null) notes.push("No budget given: no venue excluded on cost. Rooms your group fills at least half of come first, cheapest first.");
  const unknown = brief.mustHaves.filter((t) => !knownTags.has(t));
  if (unknown.length) notes.push(`No venue has these tags, so nothing can match: ${unknown.join(", ")}.`);
  if (candidates.length === 0) notes.push("No venue meets the capacity and must-have requirements.");
  notes.push("Estimates are the food and beverage minimum plus service and tax. Actual spend can be higher.");

  return {
    interpreted: {
      guestsMin: brief.guestsMin,
      guestsMax: brief.guestsMax,
      capacityCheckedAgainst: brief.guestsMax,
      layout: brief.layout,
      day: brief.day,
      budget,
      mustHaves: brief.mustHaves,
    },
    totalCandidates: candidates.length,
    withinBudgetCount: withinCount,
    results: ranked.map((c, i) => ({
      rank: i + 1,
      venueId: c.venue.id,
      venueName: c.venue.name,
      neighborhood: c.venue.neighborhood,
      space: c.space,
      capacity: c.capacity,
      estimate: c.estimate,
      withinBudget: budget === null ? null : c.estimate.total <= budget,
      budgetDifference: budget === null ? null : Math.round((budget - c.estimate.total) * 100) / 100,
      reason: reasonFor(c, brief, withinCount ?? 0),
    })),
    notes,
  };
}
