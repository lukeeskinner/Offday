export type Availability = "tentative" | "free" | "busy";

export const profile = {
  name: "Luke",
  city: "Salt Lake City",
  date: "Monday, December 21",
  availability: "tentative",
} as const;

export type Opportunity = {
  id: string;
  category: string;
  title: string;
  when: string;
  estimate: number;
  reason: string;
  plan: string;
  crop: string;
  keywords: string[];
  weekend: boolean;
};

export const opportunities: Opportunity[] = [
  {
    id: "coast",
    category: "Weekend escape",
    title: "Two days on the coast.",
    when: "San Diego · Friday–Sunday",
    estimate: 280,
    reason: "A short flight and two nights away for under $300.",
    plan: "Fly out Friday evening. Walk the La Jolla coast on Saturday, then spend Sunday morning at a café before flying home. The estimate includes flights and two nights of shared lodging.",
    crop: "0% 37%",
    keywords: ["beach", "flight", "ocean", "california", "warm", "travel", "trip"],
    weekend: true,
  },
  {
    id: "jazz",
    category: "Closer to home",
    title: "An evening of live jazz.",
    when: "Salt Lake City · Friday night",
    estimate: 45,
    reason: "A low-key night out within your date night budget.",
    plan: "Meet downtown for a quick dinner, then catch the early jazz set. The estimate covers a ticket and a drink. Dinner is extra.",
    crop: "50% 26%",
    keywords: ["music", "concert", "local", "date", "dinner", "show", "cheap"],
    weekend: false,
  },
  {
    id: "mountains",
    category: "Day trip",
    title: "Up into the mountains.",
    when: "Park City · Saturday",
    estimate: 85,
    reason: "A short drive for a winter walk and lunch on Main Street.",
    plan: "Drive up after breakfast, take a snowy walk near town and stop for lunch on Main Street. The estimate includes travel, parking and lunch.",
    crop: "100% 63%",
    keywords: ["snow", "ski", "winter", "hike", "outdoors", "drive", "mountain"],
    weekend: true,
  },
];

export const watches = [
  { name: "Weekend escapes", rule: "Under $300 · Weekly" },
  { name: "Date nights", rule: "Under $100 · Fridays" },
];

export const activity = [
  "8:04 AM · Found two sample recommendations.",
  "8:02 AM · Compared trips and local events.",
  "8:00 AM · Flagged a possible opening this weekend.",
];

export function searchDemo(query: string, availability: Availability) {
  const terms = query.toLowerCase().match(/[a-z]{3,}/g) ?? [];
  const budget = query.match(/(?:under |below |\$)\$?(\d+)/i);
  return opportunities.filter((item) => {
    if (availability === "busy" && item.weekend) return false;
    if (budget && item.estimate > Number(budget[1])) return false;
    const words = [item.category, item.title, item.when, ...item.keywords]
      .join(" ").toLowerCase().split(/[^a-z]+/);
    const relevant = terms.filter((term) => !["find", "for", "the", "under", "below", "and", "with"].includes(term));
    return relevant.length === 0 || relevant.some((term) => words.includes(term));
  });
}
