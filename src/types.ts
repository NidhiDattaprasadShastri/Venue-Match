export type DayKey = "weekday" | "friday" | "saturday";

export interface Space {
  name: string;
  seatedCapacity: number;
  standingCapacity: number;
}

export interface Venue {
  id: string;
  name: string;
  neighborhood: string;
  spaces: Space[];
  minimums: Record<DayKey, number>;
  serviceChargePct: number;
  taxPct: number;
  tags: string[];
  cuisine: string;
}

export interface RawBrief {
  id?: unknown;
  occasion?: unknown;
  guests?: unknown;
  day?: unknown;
  budget?: unknown;
  mustHaves?: unknown;
  style?: unknown;
}

export interface Brief {
  id: string | null;
  occasion: string | null;
  guestsMin: number;
  guestsMax: number;
  day: DayKey;
  budget: number | null; 
  mustHaves: string[];
  layout: "seated" | "standing";
}

export interface Estimate {
  minimum: number;
  serviceCharge: number;
  tax: number;
  total: number;
}

export interface Match {
  rank: number;
  venueId: string;
  venueName: string;
  neighborhood: string;
  space: string;
  capacity: number;
  estimate: Estimate;
  withinBudget: boolean | null; 
  budgetDifference: number | null; 
  reason: string;
}
