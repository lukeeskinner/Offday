import { opportunities, profile, type Availability, type Category, type Opportunity } from "./demo";

export type Frequency = "Daily" | "Weekly";
export type Search = {
  objective: string;
  category: Category | "Any";
  budget: number | null;
  keyword: string;
};
export type WatchDraft = Search & { frequency: Frequency };
export type Watch = WatchDraft & {
  id: string;
  active: boolean;
  lastRun: string | null;
  nextRun: string | null;
  found: string[];
};
export type ActivityEvent = { id: string; at: string; title: string; summary: string };
export type Discovery = { ids: string[]; at: string; events: ActivityEvent[] };
export type AgentState = {
  availability: Availability;
  watches: Watch[];
  activity: ActivityEvent[];
  featured: string[];
  verified: Record<string, string>;
  lastDiscovery: string;
  saved: string[];
  dismissed: string[];
};

const sampleRun = "2026-12-21T15:04:00.000Z";
const day = 24 * 60 * 60 * 1000;

export const defaultSearch: Search = { objective: "", category: "Any", budget: null, keyword: "" };

export function nextExecution(frequency: Frequency, from = Date.now()) {
  return new Date(from + (frequency === "Daily" ? 1 : 7) * day).toISOString();
}

export function timestamp(iso: string | null) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Denver",
  }).format(new Date(iso)) + " MT";
}

export function availabilityFit(item: Opportunity, availability: Availability) {
  if (!item.weekend) return "Friday evening is outside the Saturday–Sunday window. Confirm Friday separately.";
  if (availability === "free") return "Saturday and Sunday are confirmed free. Check any Friday travel separately.";
  if (availability === "busy") return "Conflicts with your busy weekend.";
  return "Saturday and Sunday look clear in the sample calendar. Confirmation is pending.";
}

export function note(title: string, summary: string, at = new Date().toISOString()): ActivityEvent {
  return { id: crypto.randomUUID(), at, title, summary };
}

export function budgetFromObjective(objective: string) {
  const match = objective.match(/\$\s*([\d,]+)|(?:under|below|up to|max(?:imum)?)\s+([\d,]+)/i);
  return match ? Number((match[1] ?? match[2]).replaceAll(",", "")) : null;
}

const filler = new Set("find looking look lookout for the under below and with about something somewhere good offday please around this next want show options things do out can what should see me in to on at or up from keep per person weekend weekends night nights friday saturday sunday new salt lake city".split(" "));
const words = (value: string) => value.toLowerCase().match(/[a-z]+/g) ?? [];
const stem = (word: string) => word.length > 3 ? word.replace(/s$/, "") : word;

export function matchOpportunities(search: Search, availability: Availability) {
  const terms = words(search.objective).filter(word => !filler.has(word)).map(stem);
  const required = words(search.keyword).map(stem);
  const budget = Math.min(search.budget ?? profile.budget, budgetFromObjective(search.objective) ?? Infinity);
  return opportunities.filter(item => {
    const known = new Set(words([item.title, item.when, item.category, item.interest, ...item.keywords].join(" ")).map(stem));
    return (availability !== "busy" || !item.weekend)
      && item.estimate <= budget
      && (search.category === "Any" || item.category === search.category)
      && required.every(term => known.has(term))
      && (terms.length === 0 || terms.some(term => known.has(term)));
  });
}

export async function runDiscovery(search: Search, availability: Availability, origin: "search" | "watch", previous: string[] = []): Promise<Discovery> {
  await new Promise(resolve => setTimeout(resolve, 650));
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new Error("The simulation is offline. Reconnect and try again.");
  }
  const matches = matchOpportunities(search, availability);
  const at = new Date().toISOString();
  const events = [
    note("Checked calendar availability", availability === "free" ? "Used your confirmed open weekend." : availability === "busy" ? "Excluded opportunities that need Saturday or Sunday." : "Used tentative gaps from the sample calendar.", at),
    note("Searched flights and experiences", search.objective || "Compared the sample travel and local listings.", at),
    note("Validated prices and constraints", "Compared sample prices against the budget, schedule and search criteria.", at),
    note("Discovered matching opportunities", matches.length ? matches.map(item => item.title).join(" ") : "No sample listings matched this run.", at),
  ];
  const newMatches = matches.filter(item => !previous.includes(item.id));
  if (origin === "watch" && newMatches.length) {
    events.push(note("Simulated notification sent", `A demo alert for ${newMatches.length} new ${newMatches.length === 1 ? "match" : "matches"} was recorded in Activity.`, at));
  }
  return { ids: matches.map(item => item.id), at, events: events.reverse() };
}

export const initialState: AgentState = {
  availability: profile.availability,
  saved: [],
  dismissed: [],
  featured: ["coast", "jazz"],
  lastDiscovery: sampleRun,
  verified: Object.fromEntries(opportunities.map(item => [item.id, sampleRun])),
  watches: [
    { ...defaultSearch, id: "escapes", objective: "Find short weekend trips under $300", category: "Weekend escape", budget: 300, frequency: "Weekly", active: true, found: ["coast"], lastRun: sampleRun, nextRun: nextExecution("Weekly", Date.parse(sampleRun)) },
    { ...defaultSearch, id: "date-night", objective: "Find live music for a Friday date night", category: "Closer to home", budget: 100, frequency: "Daily", active: true, found: ["jazz"], lastRun: sampleRun, nextRun: nextExecution("Daily", Date.parse(sampleRun)) },
  ],
  activity: [
    { id: "seed-alert", at: sampleRun, title: "Simulated notification sent", summary: "Included the coastal weekend and Friday jazz in a sample briefing." },
    { id: "seed-results", at: sampleRun, title: "Discovered two opportunities", summary: "Matched a San Diego getaway and a local jazz night." },
    { id: "seed-prices", at: sampleRun, title: "Validated prices and constraints", summary: "Both estimates came in under their watch budgets." },
    { id: "seed-search", at: sampleRun, title: "Searched flights and experiences", summary: "Compared the seeded travel and local listings." },
    { id: "seed-calendar", at: sampleRun, title: "Checked calendar availability", summary: "Flagged Saturday and Sunday as tentative." },
  ],
};
