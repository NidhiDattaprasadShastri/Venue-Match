import { describe, expect, it } from "vitest";
import { estimateCost, estimateForVenue } from "../src/cost";
import { loadVenues } from "../src/data";

describe("estimateCost", () => {
  it("applies service to the minimum and tax to minimum + service", () => {
    expect(estimateCost(1000, 18, 7)).toEqual({
      minimum: 1000,
      serviceCharge: 180,
      tax: 82.6,
      total: 1262.6,
    });
  });

  it("rounds each line to the cent, like a bill", () => {
    expect(estimateCost(1250, 20, 7).total).toBe(1605);
    expect(estimateCost(3125, 20, 7).total).toBe(4012.5);
    const e = estimateCost(333.33, 18, 7);
    expect(e.serviceCharge).toBe(60);
    expect(e.total).toBe(Math.round((e.minimum + e.serviceCharge + e.tax) * 100) / 100);
  });

  it("handles zero percentages", () => {
    expect(estimateCost(500, 0, 0).total).toBe(500);
  });

  it("rejects negative or non-numeric input", () => {
    expect(() => estimateCost(-1, 18, 7)).toThrow(RangeError);
    expect(() => estimateCost(1000, NaN, 7)).toThrow(RangeError);
  });

  it("uses the right day's minimum for a real venue", () => {
    const copper = loadVenues().find((v) => v.id === "v01")!;
    expect(estimateForVenue(copper, "weekday").total).toBe(1262.6);
    expect(estimateForVenue(copper, "friday").total).toBe(1893.9);
    expect(estimateForVenue(copper, "saturday").total).toBe(2525.2);
  });
});
