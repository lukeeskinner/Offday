export type Criteria = {
  objective: string;
  category: string;
  location: string;
  start: string;
  end: string;
  budget: number | null;
  confirmed_only: boolean;
  use_availability?: boolean | null;
  frequency: "Daily" | "Weekly";
};
export type Watch = Criteria & { id: string; active: boolean };
export type SearchFilters = {
  location?: string;
  dates?: "upcoming" | "weekend" | "custom";
  start?: string;
  end?: string;
  budget?: number | null;
  availability: boolean;
};
export type Availability = { start: string; end: string };
export type Opportunity = {
  id: string;
  title: string;
  venue: string;
  city: string;
  starts: string;
  ends: string | null;
  link: string | null;
  link_kind?: "tickets" | "team" | "venue" | null;
  image: string | null;
  price: number | null;
  verified: string;
  dismissed: boolean;
};
export type Run = {
  id: string;
  watch_id: string | null;
  status: "queued" | "running" | "completed" | "failed";
  criteria: Criteria;
  created: string;
  finished: string | null;
  error: string | null;
  found: string[];
};
export type State = {
  mode: "live" | "mock";
  name: string;
  preferences: { city: string; interests: string[]; budget: number };
  availability: Availability | null;
  watches: Watch[];
  runs: Run[];
  events: Opportunity[];
  saved: string[];
  activity: {
    id: string;
    at: string;
    message: string;
    run_id: string | null;
  }[];
};
export type Draft = { draft: Partial<Criteria>; missing: string[] };
export const pending = (run?: Run) =>
  run?.status === "queued" || run?.status === "running";
export function timestamp(value: string) {
  return (
    new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "America/Denver",
    }).format(new Date(value)) + " MT"
  );
}
export function price(amount: number | null) {
  return amount === null
    ? "Price unverified"
    : amount === 0
      ? "Free"
      : "$" + amount.toFixed(2);
}
export function dateRange(start: string, end: string) {
  const format = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  const first = format.format(new Date(start));
  return start === end ? first : `${first} – ${format.format(new Date(end))}`;
}
export async function request<T = { id: string }>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json", "X-Offday": "1" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(45000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const detail = data?.detail;
    const message = Array.isArray(detail)
      ? detail.map((issue) => issue.msg).join(" ")
      : detail;
    throw new Error(
      message || "Cannot reach Offday. Check that the API is running.",
    );
  }
  return data;
}
