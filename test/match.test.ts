import { describe, expect, it } from "vitest";
import { parseBrief } from "../src/brief";
import { loadSampleBriefs, loadVenues } from "../src/data";
import { filterVenues, hasMustHaves, matchVenues, pickSpace } from "../src/match";
import type { RawBrief, Venue } from "../src/types";

const venues = loadVenues();
const tags = new Set(venues.flatMap((v) => v.tags));
const samples = loadSampleBriefs() as (RawBrief & { id: string })[];
const sample = (id: string) => parseBrief(samples.find((b) => b.id === id)!);
const venue = (id: string) => venues.find((v) => v.id === id)!;
const run = (id: string) => matchVenues(venues, sample(id), tags);

describe("filtering", () => {
  it("does not treat semi-private as private-room", () => {
    expect(hasMustHaves(venue("v05"), ["private-room"])).toBe(false); 
    expect(hasMustHaves(venue("v01"), ["private-room"])).toBe(true);
  });

  it("requires every must-have", () => {
    const ids = filterVenues(venues, sample("b5")).map((c) => c.venue.id);
    for (const id of ids) {
      expect(venue(id).tags).toEqual(expect.arrayContaining(["full-buyout", "parking"]));
    }
  });

  it("uses seated capacity for a seated dinner and standing for a reception", () => {
    const loft = venue("v08"); 
    const base = { guests: 30, day: "friday", mustHaves: [] };
    expect(pickSpace(loft, parseBrief({ ...base, style: "seated dinner" }))).toBeNull();
    expect(pickSpace(loft, parseBrief({ ...base, style: "standing reception" }))?.capacity).toBe(36);
  });

  it("picks the smallest single space that fits", () => {
    const harvard = venue("v21");
    expect(pickSpace(harvard, sample("b1"))).toEqual({ space: "Bar Lounge", capacity: 40 });
  });

  it("checks a guest range against its upper bound", () => {
    const fortPoint = venue("v04"); 
    const b3 = sample("b3"); 
    expect(pickSpace(fortPoint, b3)?.capacity).toBe(16);
    expect(pickSpace(fortPoint, { ...b3, guestsMax: 17 })).toBeNull();
  });

  it("sums all spaces when a full buyout is required", () => {
    const rossa = venue("v06"); 
    expect(pickSpace(rossa, sample("b5"))).toEqual({ space: "Full buyout (all spaces)", capacity: 126 });
    expect(filterVenues(venues, sample("b5")).map((c) => c.venue.id)).toContain("v06");
  });
});

describe("ranking and results", () => {
  it("returns at most five results", () => {
    for (const b of samples) expect(run(b.id).results.length).toBeLessThanOrEqual(5);
  });

  it("puts within-budget venues before over-budget ones", () => {
    for (const b of samples) {
      const flags = run(b.id).results.map((r) => r.withinBudget);
      const firstOver = flags.indexOf(false);
      if (firstOver >= 0) expect(flags.slice(firstOver)).not.toContain(true);
    }
  });

  it("orders over-budget venues by smallest overage", () => {
    const over = run("b3").results.filter((r) => r.withinBudget === false);
    const totals = over.map((r) => r.estimate.total);
    expect(totals).toEqual([...totals].sort((a, b) => a - b));
  });

  it("still returns options when nothing is within budget (b2, b3)", () => {
    for (const id of ["b2", "b3"]) {
      const r = run(id);
      expect(r.withinBudgetCount).toBe(0);
      expect(r.results.length).toBeGreaterThan(0);
      expect(r.results[0].reason).toMatch(/over budget/);
    }
  });

  it("b1: within-budget venues come first, cheapest first", () => {
    const r = run("b1");
    expect(r.withinBudgetCount).toBe(2);
    expect(r.results.slice(0, 2).map((x) => x.venueId)).toEqual(["v11", "v21"]);
  });

  it("b4: an oversized room ranks after comfortable ones even when cheaper", () => {
    const ids = run("b4").results.map((x) => x.venueId);
    expect(ids[0]).toBe("v21");
    expect(ids.at(-1)).toBe("v09");
    expect(run("b4").results.at(-1)!.reason).toMatch(/large for your group/);
  });

  it("b4: no budget excludes nothing on cost and says so", () => {
    const r = run("b4");
    expect(r.withinBudgetCount).toBeNull();
    expect(r.results.every((x) => x.withinBudget === null && x.budgetDifference === null)).toBe(true);
    expect(r.notes.join(" ")).toMatch(/No budget/);
  });

  it("b3: notes the guest range", () => {
    expect(run("b3").notes.join(" ")).toMatch(/12–16/);
  });

  it("reports unknown must-have tags instead of silently returning nothing", () => {
    const r = matchVenues(venues, parseBrief({ guests: 10, day: "friday", mustHaves: ["helipad"] }), tags);
    expect(r.results).toEqual([]);
    expect(r.notes.join(" ")).toMatch(/helipad/);
  });

  it("every result has a reason and a consistent estimate", () => {
    for (const b of samples) {
      for (const m of run(b.id).results) {
        expect(m.reason.length).toBeGreaterThan(0);
        const sum = m.estimate.minimum + m.estimate.serviceCharge + m.estimate.tax;
        expect(m.estimate.total).toBeCloseTo(sum, 2);
      }
    }
  });
});

it("fixture sanity: 25 venues", () => expect((venues as Venue[]).length).toBe(25));
