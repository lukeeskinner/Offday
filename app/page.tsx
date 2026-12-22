"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { opportunities, profile, type Availability, type Opportunity } from "./demo";
import { budgetFromObjective, defaultSearch, matchOpportunities, nextExecution, note, type Search, type Watch, type WatchDraft } from "./agent-service";
import { updateAgent } from "./agent-store";
import { useAgent, type SearchSection } from "./use-agent";
import { ActivityTimeline, OpportunityGrid, ViewHeading, WatchEditor, WatchList } from "./agent-ui";
import { ExploreInput } from "./browse-view";
import { OpportunityDetails } from "./opportunity-details";
import { AgentStatus, AvailabilitySummary, PromptInput } from "./today";

const sections = ["Today", "Explore", "Watches", "Saved", "Activity"] as const;
type Section = typeof sections[number];
type Panel =
  | { kind: "Availability" | "Profile" }
  | { kind: "Plan"; item: Opportunity; budget: number }
  | { kind: "Watch"; draft: WatchDraft; id?: string }
  | { kind: "Delete"; watch: Watch };

function Navigation({ current, count, onSelect, onProfile }: {
  current: Section;
  count: number;
  onSelect: (section: Section) => void;
  onProfile: () => void;
}) {
  return (
    <header className="border-b border-rule bg-night">
      <div className="content-width grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 py-3 sm:grid-cols-[1fr_auto_1fr] sm:py-4">
        <div className="text-[34px] leading-none font-extrabold tracking-[-.07em] text-foreground">offday<span className="text-coral">.</span></div>
        <nav aria-label="Offday" className="col-span-full row-start-2 flex justify-between gap-2 text-[13px] font-[650] sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:gap-6">
          {sections.map(section => (
            <button key={section} aria-current={section === current ? "page" : undefined} onClick={() => onSelect(section)}
              className="min-h-9 border-b-2 border-transparent text-secondary hover:text-foreground aria-[current=page]:border-periwinkle aria-[current=page]:text-foreground">
              {section}{section === "Saved" && count > 0 && <span className="text-xs">{count}</span>}
            </button>
          ))}
        </nav>
        <button className="size-9 justify-self-end rounded-full border border-rule bg-surface font-semibold hover:bg-raised" aria-label="Your profile" onClick={onProfile}>{profile.name[0]}</button>
      </div>
    </header>
  );
}

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="dialog-title"
      className="m-auto max-h-[90svh] w-[min(520px,92%)] overflow-y-auto rounded-xl border border-rule bg-surface p-6 text-foreground shadow-xl backdrop:bg-black/65">
      <div className="mb-4 flex items-start justify-between gap-2">
        <h2 id="dialog-title" className="text-2xl font-bold tracking-tight">{title}</h2>
        <button className="size-8 shrink-0 text-2xl" aria-label="Close" onClick={() => ref.current?.close()}>×</button>
      </div>
      {children}
    </dialog>
  );
}

export default function Home() {
  const [section, setSection] = useState<Section>("Today");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [objective, setObjective] = useState("");
  const [exploreSearch, setExploreSearch] = useState(defaultSearch);
  const [undo, setUndo] = useState<{ item: Opportunity; wasSaved: boolean } | null>(null);
  const { state, runs, running, runningWatch, watchErrors, runWatch, findNow, clearRun } = useAgent(panel !== null);

  function navigate(next: Section) {
    setSection(next);
    if (next !== section) window.scrollTo(0, 0);
  }

  function openWatch(search: Search = defaultSearch) {
    setPanel({ kind: "Watch", draft: { ...search, frequency: "Weekly" } });
  }

  function saveWatch(draft: WatchDraft, id?: string) {
    const existing = state.watches.find(watch => watch.id === id);
    const draftChanged = existing && (
      draft.objective !== existing.objective || draft.category !== existing.category ||
      draft.budget !== existing.budget || draft.keyword !== existing.keyword
    );
    const watch: Watch = {
      ...draft,
      id: existing?.id ?? crypto.randomUUID(),
      active: existing?.active ?? true,
      lastRun: existing?.lastRun ?? null,
      nextRun: existing?.active === false ? null : nextExecution(draft.frequency),
      found: draftChanged ? [] : existing?.found ?? [],
    };
    updateAgent(current => ({
      ...current,
      watches: existing ? current.watches.map(item => item.id === existing.id ? watch : item) : [...current.watches, watch],
      activity: [note(existing ? "Updated watch" : "Created watch", watch.objective), ...current.activity].slice(0, 100),
    }));
    setPanel(null);
    navigate("Watches");
    if (!existing) void runWatch(watch);
  }

  function toggleWatch(watch: Watch) {
    updateAgent(current => ({
      ...current,
      watches: current.watches.map(item => item.id === watch.id ? {
        ...item, active: !item.active, nextRun: item.active ? null : nextExecution(item.frequency),
      } : item),
      activity: [note(watch.active ? "Paused watch" : "Resumed watch", watch.objective), ...current.activity].slice(0, 100),
    }));
  }

  function deleteWatch(watch: Watch) {
    updateAgent(current => ({
      ...current,
      watches: current.watches.filter(item => item.id !== watch.id),
      activity: [note("Deleted watch", watch.objective), ...current.activity].slice(0, 100),
    }));
    setPanel(null);
  }

  function toggleSaved(item: Opportunity) {
    updateAgent(current => {
      const removing = current.saved.includes(item.id);
      return {
        ...current,
        saved: removing ? current.saved.filter(id => id !== item.id) : [...current.saved, item.id],
        activity: [note(removing ? "Removed saved plan" : "Saved plan", item.title), ...current.activity].slice(0, 100),
      };
    });
  }

  function dismiss(item: Opportunity) {
    setUndo({ item, wasSaved: state.saved.includes(item.id) });
    updateAgent(current => ({
      ...current,
      dismissed: [...current.dismissed, item.id],
      saved: current.saved.filter(id => id !== item.id),
      activity: [note("Dismissed plan", item.title), ...current.activity].slice(0, 100),
    }));
    setPanel(null);
  }

  function restore() {
    if (!undo) return;
    updateAgent(current => ({
      ...current,
      dismissed: current.dismissed.filter(id => id !== undo.item.id),
      saved: undo.wasSaved ? [...new Set([...current.saved, undo.item.id])] : current.saved,
      activity: [note("Restored plan", undo.item.title), ...current.activity].slice(0, 100),
    }));
    setUndo(null);
  }

  function confirm(availability: Availability) {
    updateAgent(current => ({
      ...current,
      availability,
      activity: [note("Updated calendar availability", `Marked Saturday and Sunday ${availability} in the demo.`), ...current.activity].slice(0, 100),
    }));
    setPanel(null);
  }

  function visible(ids: string[], respectWeekend = true) {
    return ids.flatMap(id => {
      const item = opportunities.find(result => result.id === id);
      if (!item || state.dismissed.includes(id)) return [];
      if (respectWeekend && state.availability === "busy" && item.weekend) return [];
      return [item];
    });
  }

  function grid(results: Opportunity[], budget: number = profile.budget, compact = false) {
    return <OpportunityGrid items={results} saved={state.saved} onSave={toggleSaved}
      onView={item => setPanel({ kind: "Plan", item, budget })} availability={state.availability}
      budget={budget} compact={compact} />;
  }

  function renderRun(source: SearchSection) {
    const run = runs[source];
    if (!run) return null;
    if (run.phase === "running") {
      return <p role="status" className="my-5 flex items-center gap-2 text-secondary">
        <span className="size-2 rounded-full bg-periwinkle motion-safe:animate-pulse" aria-hidden="true" />
        <span className="min-w-0 wrap-anywhere">Comparing sample listings for “{run.search.objective}”…</span>
      </p>;
    }
    if (run.phase === "error") {
      return <div className="my-5 flex flex-wrap items-center gap-3">
        <p role="alert" className="text-coral">{run.error}</p>
        <button className="secondary-button" disabled={running} onClick={() => void findNow(source, run.search)}>Retry search</button>
      </div>;
    }
    const matches = visible(run.result.ids).filter(item =>
      source !== "Explore" || (
        (exploreSearch.category === "Any" || item.category === exploreSearch.category) &&
        item.estimate <= (exploreSearch.budget ?? Infinity)
      ),
    );
    const request = source === "Explore" ? {
      ...run.search,
      category: exploreSearch.category === "Any" ? run.search.category : exploreSearch.category,
      budget: Math.min(run.search.budget ?? profile.budget, exploreSearch.budget ?? Infinity),
    } : run.search;
    const searchBudget = Math.min(request.budget ?? profile.budget, budgetFromObjective(request.objective) ?? Infinity);
    return (
      <section className="my-6" aria-label="Discovery results">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-semibold tracking-tight">Demo results</h2>
          <div className="flex flex-wrap gap-2">
            <button className="secondary-button" onClick={() => openWatch({ ...request, budget: searchBudget })}>Watch this search</button>
            <button className="secondary-button" onClick={() => clearRun(source)}>Clear results</button>
          </div>
        </div>
        <p role="status" className="mb-3 wrap-anywhere text-sm text-secondary">{matches.length} {matches.length === 1 ? "match" : "matches"} for “{run.search.objective}”.</p>
        {matches.length ? grid(matches, searchBudget, source === "Explore")
          : <p className="text-secondary">No visible matches. Try live jazz, a different category, or a higher budget.</p>}
      </section>
    );
  }

  const featured = visible(state.featured).slice(0, 2);
  const suggested = matchOpportunities({ ...exploreSearch, objective: "" }, state.availability)
    .filter(item => !state.dismissed.includes(item.id));
  const saved = visible(state.saved, false);
  const headline = featured.some(item => item.id === "coast") && featured.some(item => item.id === "jazz")
    ? "A coastal escape. A night of jazz."
    : featured.length ? featured[0].title : "Still looking for a fit.";
  const todaySearch = { ...defaultSearch, objective: objective.trim(), budget: budgetFromObjective(objective) };

  return (
    <>
      <Navigation current={section} count={saved.length} onSelect={navigate} onProfile={() => setPanel({ kind: "Profile" })} />
      <main>
        {section === "Today" && (
          <>
            <section className="blue-hour" aria-label="Agent briefing">
              <div className="content-width pt-7 pb-5 sm:pt-10">
                <AvailabilitySummary status={state.availability} headline={headline} onEdit={() => setPanel({ kind: "Availability" })} />
                <PromptInput objective={objective} onChange={setObjective} busy={running}
                  onFind={() => void findNow("Today", todaySearch)} onWatch={() => openWatch(todaySearch)} />
                <AgentStatus active={state.watches.filter(watch => watch.active).length} running={running}
                  lastRun={state.lastDiscovery} onActivity={() => navigate("Activity")} />
              </div>
            </section>
            <div className="content-width space-y-8 py-7 sm:py-9">
              {renderRun("Today")}
              <section aria-labelledby="featured-title">
                <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id="featured-title" className="text-3xl font-semibold tracking-tight">Found for you</h2>
                  <p className="text-sm text-secondary">From your demo watches</p>
                </div>
                {featured.length ? grid(featured) : <p className="text-secondary">No current picks fit your availability. Explore to look for something else.</p>}
              </section>
              <section aria-labelledby="recent-title">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 id="recent-title" className="text-xl font-semibold">Recent activity</h2>
                  <button className="secondary-button" onClick={() => navigate("Activity")}>Full timeline</button>
                </div>
                <ActivityTimeline events={state.activity.slice(0, 3)} />
              </section>
            </div>
          </>
        )}
        {section === "Explore" && (
          <>
            <ViewHeading title="Explore" description="Ask Offday to find something for your time off." />
            <div className="content-width py-7">
              <ExploreInput search={exploreSearch} onChange={setExploreSearch} busy={running}
                onFind={search => void findNow("Explore", { ...search, objective: search.objective.trim() })}
                onWatch={search => openWatch({ ...search, objective: search.objective.trim() })} />
              {runs.Explore ? renderRun("Explore") : (
                <section aria-labelledby="suggested-title">
                  <h2 id="suggested-title" className="mb-4 text-2xl font-semibold tracking-tight">Suggested for you</h2>
                  {suggested.length ? grid(suggested, exploreSearch.budget ?? profile.budget, true)
                    : <p role="status" className="text-secondary">No suggestions fit these filters and your availability.</p>}
                </section>
              )}
            </div>
          </>
        )}
        {section === "Watches" && (
          <>
            <ViewHeading title="Watches" description="Manage what Offday keeps looking for and when it checks again." />
            <div className="content-width py-7">
              <WatchList watches={state.watches} running={runningWatch} runBusy={running}
                errors={watchErrors} dismissed={state.dismissed}
                onNew={() => openWatch()} onEdit={watch => setPanel({ kind: "Watch", draft: watch, id: watch.id })}
                onToggle={toggleWatch} onRun={watch => void runWatch(watch)}
                onDelete={watch => setPanel({ kind: "Delete", watch })}
                onView={(item, budget) => setPanel({ kind: "Plan", item, budget })} />
            </div>
          </>
        )}
        {section === "Saved" && (
          <>
            <ViewHeading title="Saved" description="Plans you want to come back to." />
            <div className="content-width py-7">
              {saved.length ? grid(saved) : (
                <div className="rounded-lg border border-rule bg-surface p-6">
                  <h2 className="text-xl font-semibold">No saved plans yet</h2>
                  <p className="mt-1 text-secondary">Save a plan from Today or Explore and it will appear here.</p>
                  <button className="primary mt-4" onClick={() => navigate("Explore")}>Explore plans</button>
                </div>
              )}
            </div>
          </>
        )}
        {section === "Activity" && (
          <>
            <ViewHeading title="Activity" description="Completed demo actions and simulated notifications." />
            <div className="content-width py-7"><ActivityTimeline events={state.activity} /></div>
          </>
        )}
        {undo && (
          <div className="content-width flex flex-wrap items-center gap-3 pb-5">
            <p role="status">Dismissed {undo.item.title}</p>
            <button className="secondary-button" onClick={restore}>Undo dismissal</button>
          </div>
        )}
        <footer className="content-width pb-6 text-xs text-secondary">Simulation · Sample availability, prices, sources, and notifications.</footer>
      </main>
      {panel && (
        <Modal title={panel.kind === "Plan" ? panel.item.title : panel.kind === "Watch" ? panel.id ? "Edit watch" : "Keep looking"
          : panel.kind === "Delete" ? "Delete watch?" : panel.kind} onClose={() => setPanel(null)}>
          {panel.kind === "Profile" && <p>{profile.name} · {profile.city} · {profile.interests.join(", ")} · ${profile.budget} budget per person</p>}
          {panel.kind === "Availability" && (
            <>
              <p>Are you free Saturday and Sunday? This demo uses a sample calendar.</p>
              <div className="mt-5 flex flex-wrap justify-end gap-3">
                <button className="secondary-button" onClick={() => confirm("tentative")}>Leave tentative</button>
                <button className="secondary-button" onClick={() => confirm("busy")}>I’m busy</button>
                <button className="primary" onClick={() => confirm("free")}>I’m free</button>
              </div>
            </>
          )}
          {panel.kind === "Watch" && <WatchEditor draft={panel.draft} editing={!!panel.id} onSubmit={draft => saveWatch(draft, panel.id)} />}
          {panel.kind === "Delete" && (
            <>
              <p className="wrap-anywhere">Remove “{panel.watch.objective}” and its schedule?</p>
              <div className="mt-4 flex gap-2">
                <button className="secondary-button" onClick={() => setPanel(null)}>Cancel</button>
                <button className="secondary-button text-coral" onClick={() => deleteWatch(panel.watch)}>Delete watch</button>
              </div>
            </>
          )}
          {panel.kind === "Plan" && (
            <OpportunityDetails item={panel.item} availability={state.availability} budget={panel.budget} verified={state.verified[panel.item.id]}
              saved={state.saved.includes(panel.item.id)} onSave={() => toggleSaved(panel.item)} onDismiss={() => dismiss(panel.item)} />
          )}
        </Modal>
      )}
    </>
  );
}
