export type Availability = "tentative" | "free" | "busy";

export const profile = {
  name: "Luke",
  city: "Salt Lake City",
  date: "Monday, December 21",
  availability: "tentative",
  budget: 300,
  interests: ["short trips", "live music", "outdoor time"],
} as const;

export const categories = ["Weekend escape", "Closer to home", "Day trip"] as const;
export type Category = (typeof categories)[number];

export type Opportunity = {
  id: string;
  category: Category;
  title: string;
  when: string;
  estimate: number;
  reason: string;
  plan: string;
  crop: string;
  keywords: string[];
  weekend: boolean;
  interest: string;
  costs: { label: string; amount: number; source: string }[];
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
    interest: "Short trips and time by the water",
    costs: [
      { label: "Round-trip flight", amount: 155, source: "Sample airfare listing" },
      { label: "Two nights of shared lodging", amount: 125, source: "Sample hotel listing" },
    ],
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
    interest: "Live music and low-key date nights",
    costs: [
      { label: "Jazz admission", amount: 35, source: "Sample venue ticket listing" },
      { label: "A drink", amount: 10, source: "Sample venue menu" },
    ],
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
    interest: "Outdoor time within a short drive",
    costs: [
      { label: "Travel and parking", amount: 50, source: "Sample driving and parking estimate" },
      { label: "Lunch", amount: 35, source: "Sample Main Street menu" },
    ],
  },
];
