import { describe, expect, it } from "vitest";
import { parseBrief, parseDay, parseGuests, parseLayout, ValidationError } from "../src/brief";

describe("parseGuests", () => {
  it("accepts a number", () => expect(parseGuests(40)).toEqual([40, 40]));
  it("accepts ranges in several spellings", () => {
    expect(parseGuests("12 to 16")).toEqual([12, 16]);
    expect(parseGuests("12-16")).toEqual([12, 16]);
    expect(parseGuests("12 – 16")).toEqual([12, 16]);
    expect(parseGuests("40")).toEqual([40, 40]);
  });
  it("rejects bad values", () => {
    for (const bad of [0, -5, 2.5, "16 to 12", "lots", null, undefined]) {
      expect(() => parseGuests(bad)).toThrow(ValidationError);
    }
  });
});

describe("parseDay", () => {
  it("maps Monday-Thursday to weekday", () => expect(parseDay("Tuesday")).toBe("weekday"));
  it("rejects Sunday, which has no published minimum", () =>
    expect(() => parseDay("sunday")).toThrow(/Sunday/));
});

describe("parseLayout", () => {
  it("reads the style field", () => {
    expect(parseLayout("seated dinner")).toBe("seated");
    expect(parseLayout("standing reception")).toBe("standing");
  });
  it("defaults to seated (the stricter capacity) when style is missing", () =>
    expect(parseLayout(undefined)).toBe("seated"));
});

describe("parseBrief", () => {
  it("treats a null budget as no budget", () => {
    const b = parseBrief({ guests: 60, day: "friday", budget: null, mustHaves: ["Rooftop"] });
    expect(b.budget).toBeNull();
    expect(b.mustHaves).toEqual(["rooftop"]);
  });
  it("rejects a non-object body", () => {
    expect(() => parseBrief([] as never)).toThrow(ValidationError);
  });
  it("rejects a negative budget", () => {
    expect(() => parseBrief({ guests: 10, day: "friday", budget: -1 })).toThrow(ValidationError);
  });
});
