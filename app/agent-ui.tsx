import { useState } from "react";
import { availabilityFit, budgetFromObjective, timestamp, type ActivityEvent, type Watch, type WatchDraft } from "./agent-service";
import { categories, opportunities, profile, type Availability, type Opportunity } from "./demo";
import { OpportunityCard } from "./opportunity-card";

export const money = (amount: number) => new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 0,
}).format(amount);

export function ActivityTimeline({ events }: { events: ActivityEvent[] }) {
  return (
    <ol className="divide-y divide-rule border-y border-rule">
      {events.map(event => (
        <li key={event.id} className="grid gap-1 py-3 sm:grid-cols-[1fr_auto] sm:gap-x-4">
          <p className="font-semibold">{event.title}</p>
          <time dateTime={event.at} className="text-xs text-secondary">{timestamp(event.at)}</time>
          <p className="wrap-anywhere text-sm text-secondary">{event.summary}</p>
        </li>
      ))}
    </ol>
  );
}

export function ViewHeading({ title, description }: { title: string; description: string }) {
  return (
    <section className="blue-hour">
      <div className="content-width py-7 sm:py-10">
        <h1 className="text-[clamp(36px,7.2vw,64px)] leading-[1.02] font-[650] tracking-[-.05em]">{title}</h1>
        <p className="mt-2 max-w-prose text-base text-secondary">{description}</p>
      </div>
    </section>
  );
}

export function OpportunityGrid({ items, saved, onSave, onView, availability, budget, compact = false }: {
  items: Opportunity[];
  saved: string[];
  onSave: (item: Opportunity) => void;
  onView: (item: Opportunity) => void;
  availability: Availability;
  budget: number | null;
  compact?: boolean;
}) {
  return (
    <div className={`grid gap-x-6 gap-y-8 sm:grid-cols-2 ${compact ? "lg:grid-cols-3" : ""}`}>
      {items.map(item => (
        <OpportunityCard key={item.id} item={item} saved={saved.includes(item.id)}
          match={`${availabilityFit(item, availability)} ${item.estimate <= (budget ?? profile.budget) ? "Within" : "Above"} the ${money(budget ?? profile.budget)} budget.`}
          onSave={() => onSave(item)} onView={() => onView(item)} />
      ))}
    </div>
  );
}

export function WatchEditor({ draft, editing, onSubmit }: {
  draft: WatchDraft;
  editing: boolean;
  onSubmit: (draft: WatchDraft) => void;
}) {
  const [objective, setObjective] = useState(draft.objective);
  const [error, setError] = useState("");
  return (
    <form className="grid gap-4" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      if (!objective.trim()) { setError("Enter an objective for this watch."); return; }
      const budget = String(data.get("budget"));
      onSubmit({
        objective: objective.trim(),
        budget: budget ? Number(budget) : budgetFromObjective(objective),
        category: data.get("category") as WatchDraft["category"],
        keyword: String(data.get("keyword")).trim(),
        frequency: data.get("frequency") as WatchDraft["frequency"],
      });
    }}>
      <label className="grid gap-1.5">Objective
        <textarea className="field min-h-20" required maxLength={200} value={objective} onChange={event => { setObjective(event.target.value); setError(""); }} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5">Max per person
          <input className="field w-full" name="budget" type="number" min="1" max="1000000" step="1" placeholder={String(profile.budget)} defaultValue={draft.budget ?? ""} />
        </label>
        <label className="grid gap-1.5">Frequency
          <select className="field w-full" name="frequency" defaultValue={draft.frequency}>
            <option>Daily</option><option>Weekly</option>
          </select>
        </label>
        <label className="grid gap-1.5">Category
          <select className="field w-full" name="category" defaultValue={draft.category}>
            <option>Any</option>{categories.map(category => <option key={category}>{category}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5">Required keywords
          <input className="field w-full" name="keyword" placeholder="Optional" maxLength={80} defaultValue={draft.keyword} />
        </label>
      </div>
      <p className="text-xs text-secondary">Demo scheduling runs in this browser while Offday is open.</p>
      {error && <p role="alert" className="text-coral">{error}</p>}
      <button type="submit" className="primary justify-self-start">{editing ? "Save changes" : "Create watch"}</button>
    </form>
  );
}

export function WatchList({ watches, running, runBusy, errors, dismissed, onNew, onEdit, onToggle, onRun, onDelete, onView }: {
  watches: Watch[];
  running: string | null;
  runBusy: boolean;
  errors: Record<string, string>;
  dismissed: string[];
  onNew: () => void;
  onEdit: (watch: Watch) => void;
  onToggle: (watch: Watch) => void;
  onRun: (watch: Watch) => void;
  onDelete: (watch: Watch) => void;
  onView: (item: Opportunity, budget: number) => void;
}) {
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight">Your watches</h2>
        <button className="primary" onClick={onNew}>New watch</button>
      </div>
      {!watches.length && <p className="border-t border-rule py-5 text-secondary">No watches yet. Create one to follow a trip or experience.</p>}
      <ul className="divide-y divide-rule border-y border-rule">
        {watches.map(watch => {
          const busy = running === watch.id;
          const found = opportunities.filter(item => watch.found.includes(item.id) && !dismissed.includes(item.id));
          return (
            <li key={watch.id} className="grid gap-3 py-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="text-xl font-semibold wrap-anywhere">{watch.objective}</h3>
                <span className={`rounded-md border border-rule px-2 py-1 text-xs ${watch.active ? "text-periwinkle" : "text-secondary"}`}>
                  {busy ? "Running demo" : watch.active ? "Active" : "Paused"}
                </span>
              </div>
              <p className="text-sm text-secondary wrap-anywhere">
                {money(watch.budget ?? profile.budget)} max per person · {watch.frequency} · {watch.category === "Any" ? "Any category" : watch.category} · Uses availability
                {watch.keyword && ` · Requires “${watch.keyword}”`}
              </p>
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div><dt className="text-secondary">Last completed run</dt><dd>{watch.lastRun ? timestamp(watch.lastRun) : "Hasn’t completed a run yet"}</dd></div>
                <div><dt className="text-secondary">Next demo run</dt><dd>{watch.active ? timestamp(watch.nextRun) : "Paused"}</dd></div>
              </dl>
              <div className="text-sm">
                <p className="font-semibold">Discovered opportunities</p>
                {found.length ? (
                  <ul className="flex flex-wrap gap-x-4">
                    {found.map(item => <li key={item.id}><button className="min-h-9 text-periwinkle underline underline-offset-4" onClick={() => onView(item, Math.min(watch.budget ?? profile.budget, budgetFromObjective(watch.objective) ?? Infinity))}>{item.title}</button></li>)}
                  </ul>
                ) : <p className="mt-1 text-secondary">{watch.lastRun ? "No visible matches from the last run." : "Matches appear here after a run."}</p>}
              </div>
              {errors[watch.id] && <p role="alert" className="text-coral">{errors[watch.id]}</p>}
              <div className="flex flex-wrap gap-2">
                <button className="secondary-button" disabled={runBusy} onClick={() => onRun(watch)}>{busy ? "Running…" : "Run now"}</button>
                <button className="secondary-button" disabled={busy} onClick={() => onToggle(watch)}>{watch.active ? "Pause" : "Resume"}</button>
                <button className="secondary-button" disabled={busy} onClick={() => onEdit(watch)}>Edit</button>
                <button className="secondary-button text-coral" disabled={busy} onClick={() => onDelete(watch)}>Delete</button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
