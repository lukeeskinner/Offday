import { useState } from "react";
import { opportunities, watches, type Opportunity } from "./demo";
import { OpportunityCard } from "./opportunity-card";

const descriptions = {
  Explore: "Find something to do close to home or a little farther away.",
  Watches: "See what Offday is looking for in this demo.",
  Saved: "Keep the plans you want to come back to in one place.",
};

const categories = [
  { label: "All plans", value: "all" },
  { label: "Weekend escapes", value: "Weekend escape" },
  { label: "Close to home", value: "Closer to home" },
  { label: "Day trips", value: "Day trip" },
] as const;

type BrowseSection = keyof typeof descriptions;
type Category = (typeof categories)[number]["value"];

export function BrowseView({ section, saved, onSave, onView, onExplore, onActivity }: {
  section: BrowseSection;
  saved: string[];
  onSave: (item: Opportunity) => void;
  onView: (item: Opportunity) => void;
  onExplore: () => void;
  onActivity: () => void;
}) {
  const [category, setCategory] = useState<Category>("all");
  const exploring = section === "Explore";
  const items = exploring
    ? opportunities.filter(item => category === "all" || item.category === category)
    : opportunities.filter(item => saved.includes(item.id));

  return (
    <>
      <section className="blue-hour" aria-labelledby="browse-title">
        <div className="content-width py-7 sm:py-10">
          <h1 id="browse-title" className="text-[clamp(36px,7.2vw,64px)] leading-[1.02] font-[650] tracking-[-.05em]">
            {section}
          </h1>
          <p className="mt-2 max-w-prose text-base text-secondary">{descriptions[section]}</p>
        </div>
      </section>
      <section className="content-width pt-6 pb-8 sm:pt-8" aria-label={section + " content"}>
        {exploring && (
          <div role="group" aria-label="Filter plans by category" className="mb-5 flex flex-wrap gap-2 sm:mb-6">
            {categories.map(({ label, value }) => (
              <button
                key={value}
                aria-pressed={category === value}
                onClick={() => setCategory(value)}
                className="min-h-10 rounded-md border border-rule px-3.5 text-sm font-medium text-secondary hover:bg-surface aria-pressed:border-periwinkle/35 aria-pressed:bg-periwinkle/12 aria-pressed:text-periwinkle"
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {section === "Watches" ? (
          <WatchList onActivity={onActivity} />
        ) : items.length > 0 ? (
          <>
            <p role="status" className="mb-3 text-sm font-semibold text-secondary">
              {items.length} {items.length === 1 ? "plan" : "plans"}{section === "Saved" && " saved"}
            </p>
            <div className={`grid gap-x-6 gap-y-8 sm:grid-cols-2 ${exploring ? "lg:grid-cols-3" : ""}`}>
              {items.map(item => (
                <OpportunityCard
                  key={item.id}
                  item={item}
                  saved={saved.includes(item.id)}
                  onSave={() => onSave(item)}
                  onView={() => onView(item)}
                />
              ))}
            </div>
          </>
        ) : (
          <div className="rounded-lg border border-rule bg-surface px-5 py-8 sm:px-8">
            <h2 className="text-2xl font-bold tracking-tight" role="status">No saved plans yet</h2>
            <p className="mt-1.5 max-w-md text-sm text-secondary">
              Save a plan from Today or Explore and it’ll appear here.
            </p>
            <button className="primary mt-5" onClick={onExplore}>Explore plans</button>
          </div>
        )}
      </section>
    </>
  );
}

function WatchList({ onActivity }: { onActivity: () => void }) {
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4">
        <h2 className="text-2xl font-bold tracking-tight">Active watches</h2>
        <button className="min-h-10 text-sm font-semibold underline underline-offset-4" onClick={onActivity}>
          View activity
        </button>
      </div>
      <ul className="divide-y divide-rule rounded-lg border border-rule bg-surface px-4 sm:px-6">
        {watches.map(watch => (
          <li key={watch.name} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-5">
            <div>
              <h3 className="text-lg font-bold">{watch.name}</h3>
              <p className="mt-1 text-sm text-secondary">{watch.rule}</p>
            </div>
            <span className="rounded-md border border-periwinkle/20 bg-periwinkle/10 px-2.5 py-1 text-xs font-medium text-periwinkle">Active in demo</span>
          </li>
        ))}
      </ul>
    </>
  );
}
