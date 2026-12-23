"use client";

import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  request,
  pending,
  dateRange,
  price,
  type SearchFilters,
  type Criteria,
  type Watch,
  type Draft,
  type Opportunity,
} from "./agent-service";
import { useAgent } from "./use-agent";
import {
  ActivityTimeline,
  ViewHeading,
  WatchEditor,
  WatchList,
  WindowForm,
} from "./agent-ui";
import { AgentStatus, AvailabilitySummary, PromptInput } from "./today";
import { OpportunityCard } from "./opportunity-card";
import { OpportunityDetails } from "./opportunity-details";

const sections = ["Today", "Explore", "Watches", "Saved", "Activity"] as const;
type Section = (typeof sections)[number];
type Panel =
  | { kind: "Profile" | "Availability" }
  | { kind: "Plan"; id: string }
  | { kind: "Delete"; watch: Watch }
  | { kind: "Review"; review: Draft; id?: string }
  | { kind: "Confirm watch"; criteria: Criteria };

function Navigation({
  name,
  current,
  count,
  onSelect,
  onProfile,
}: {
  name: string;
  current: Section;
  count: number;
  onSelect: (section: Section) => void;
  onProfile: () => void;
}) {
  return (
    <header className="border-b border-rule bg-night">
      <div className="content-width grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 py-3 sm:grid-cols-[1fr_auto_1fr] sm:py-4">
        <div className="text-[34px] leading-none font-extrabold tracking-[-.07em] text-foreground">
          offday<span className="text-coral">.</span>
        </div>
        <nav
          aria-label="Offday"
          className="col-span-full row-start-2 flex justify-between gap-2 text-[13px] font-[650] sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:gap-6"
        >
          {sections.map((section) => (
            <button
              key={section}
              aria-current={section === current ? "page" : undefined}
              onClick={() => onSelect(section)}
              className="min-h-9 border-b-2 border-transparent text-secondary hover:text-foreground aria-[current=page]:border-periwinkle aria-[current=page]:text-foreground"
            >
              {section}
              {section === "Saved" && count > 0 && (
                <span className="text-xs">{count}</span>
              )}
            </button>
          ))}
        </nav>
        <button
          className="size-9 justify-self-end rounded-full border border-rule bg-surface font-semibold hover:bg-raised"
          aria-label="Your profile"
          onClick={onProfile}
        >
          {name[0]}
        </button>
      </div>
    </header>
  );
}

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="dialog-title"
      className="m-auto max-h-[90svh] w-[min(520px,92%)] overflow-y-auto rounded-xl border border-rule bg-surface p-6 text-foreground shadow-xl backdrop:bg-black/65"
    >
      <div className="mb-4 flex items-start justify-between gap-2">
        <h2 id="dialog-title" className="text-2xl font-bold tracking-tight">
          {title}
        </h2>
        <button
          className="size-8 shrink-0 text-2xl"
          aria-label="Close"
          onClick={() => ref.current?.close()}
        >
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}

export default function Home() {
  const { state, busy, perform, error, setError } = useAgent();
  const [section, setSection] = useState<Section>("Today");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [objective, setObjective] = useState("");
  const [runId, setRunId] = useState("");
  const [category, setCategory] = useState("");
  const [filters, setFilters] = useState<SearchFilters>({
    availability: false,
  });
  const [clarification, setClarification] = useState("");
  const [undo, setUndo] = useState("");
  const failure = error && (
    <div
      role="alert"
      className="my-3 flex flex-wrap items-center gap-3 text-coral"
    >
      {error}
      <button
        className="secondary-button"
        onClick={() => perform(async () => setError(""))}
      >
        Reload data
      </button>
    </div>
  );
  if (!state)
    return (
      <main className="content-width py-10">
        {failure || <p role="status">Loading briefing…</p>}
      </main>
    );

  function navigate(next: Section) {
    setSection(next);
    setPanel(null);
    setError("");
    window.scrollTo(0, 0);
  }
  const needsAvailability =
    filters.availability &&
    (!state.availability ||
      Date.parse(state.availability.end) <= state.loadedAt);
  function interpret(once: boolean) {
    if (needsAvailability) {
      setClarification("Confirm a future free window or choose Any time.");
      return;
    }
    setClarification("");
    void perform(async () => {
      const review = await request<Draft>("interpret", "POST", {
        text: objective.trim(),
        filters: {
          ...filters,
          location: filters.location?.trim() || undefined,
        },
      });
      if (review.missing.length) {
        const field = review.missing[0];
        setClarification(
          ["start", "end", "date range"].includes(field)
            ? "Which dates should Offday search? Pick a date range above."
            : field === "location"
              ? "Which city should Offday search? Enter a city above."
              : field === "budget"
                ? "What’s your budget per person? Set a maximum above."
                : "What would you like Offday to find? Try a specific event or activity.",
        );
        return;
      }
      const criteria = review.draft as Criteria;
      if (!once) {
        setPanel({ kind: "Confirm watch", criteria });
        return;
      }
      const result = await request("discover", "POST", criteria);
      setRunId(result.id);
      setCategory("");
      navigate("Explore");
    });
  }
  function submit(criteria: Criteria) {
    if (panel?.kind !== "Review" && panel?.kind !== "Confirm watch") return;
    const watchId = panel.kind === "Review" ? panel.id : undefined;
    void perform(async () => {
      await request(
        watchId ? "watches/" + watchId : "watches",
        watchId ? "PUT" : "POST",
        criteria,
      );
      navigate("Watches");
    });
  }
  function change(path: string, method: string, body?: unknown) {
    void perform(async () => {
      await request(path, method, body);
      setPanel(null);
    });
  }
  function save(item: Opportunity) {
    void perform(async () => {
      await request("events/" + item.id + "/save", "PUT", {
        active: !state?.saved.includes(item.id),
      });
    });
  }
  const plan =
    panel?.kind === "Plan"
      ? state.events.find((e) => e.id === panel.id)
      : undefined;
  const run = state.runs.find((r) => r.id === runId);
  const visible = state.events.filter((item) => !item.dismissed);
  const upcoming = visible.filter(
    (item) => Date.parse(item.starts) > state.loadedAt,
  );
  const items =
    section === "Saved"
      ? visible.filter((e) => state.saved.includes(e.id))
      : section === "Explore"
        ? upcoming.filter(
            (item) =>
              (!run || run.found.includes(item.id)) &&
              (!category ||
                state.runs.some(
                  (r) =>
                    r.found.includes(item.id) &&
                    r.criteria.category === category,
                )),
          )
        : upcoming;
  const input = (
    <PromptInput
      objective={objective}
      onChange={(value) => {
        setObjective(value);
        setClarification("");
      }}
      onSubmit={interpret}
      filters={filters}
      onFilters={(next) => {
        setFilters(next);
        setClarification("");
      }}
      city={state.preferences.city}
      clarification={clarification}
      needsAvailability={needsAvailability}
      onAvailability={() => setPanel({ kind: "Availability" })}
      busy={busy}
    />
  );
  const cards = (
    <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2">
      {items.map((item) => (
        <OpportunityCard
          key={item.id}
          item={item}
          state={state}
          onSave={() => save(item)}
          onView={() => setPanel({ kind: "Plan", id: item.id })}
        />
      ))}
    </div>
  );
  const showWatch = () =>
    setPanel({
      kind: "Review",
      review: {
        draft: { objective, location: state.preferences.city },
        missing: [],
      },
    });
  const descriptions = {
    Explore: "Find an event now or turn a search into a watch.",
    Watches: "Review and run your saved instructions.",
    Saved: "Plans you want to come back to.",
    Activity: "Discovery runs and completed actions.",
  };
  return (
    <>
      <Navigation
        name={state.name}
        current={section}
        count={state.saved.length}
        onSelect={navigate}
        onProfile={() => setPanel({ kind: "Profile" })}
      />
      <main>
        <div className="content-width py-2 text-xs text-periwinkle">
          {state.mode === "mock"
            ? "Simulation · Sample events and prices"
            : "Live discovery · Bedrock and SerpApi"}{" "}
          · Development profile
          {busy && (
            <span className="ml-3 motion-safe:animate-pulse" role="status">
              Working…
            </span>
          )}
          {!panel && failure}
        </div>
        {section === "Today" ? (
          <section className="blue-hour">
            <div className="content-width pt-7 pb-5 sm:pt-10">
              <AvailabilitySummary
                state={state}
                headline={upcoming[0]?.title || "What’s next for your weekend?"}
                onEdit={() => setPanel({ kind: "Availability" })}
              />
              {input}
              <AgentStatus
                state={state}
                onActivity={() => navigate("Activity")}
              />
            </div>
          </section>
        ) : (
          <ViewHeading title={section} description={descriptions[section]} />
        )}
        <div className="content-width space-y-6 py-7">
          {section === "Today" && (
            <>
              <h2 className="text-3xl font-semibold tracking-tight">
                Found for you
              </h2>
              {items.length ? (
                cards
              ) : (
                <p className="text-secondary">
                  Ask for events in your city, then choose Find now or create a
                  watch and run it.
                </p>
              )}
              <h2 className="text-xl font-semibold">Recent activity</h2>
              <ActivityTimeline state={state} limit={4} />
            </>
          )}
          {section === "Explore" && (
            <>
              {input}
              {!run && state.events.length > 0 && (
                <div className="flex flex-wrap items-end gap-3">
                  <label className="grid gap-1">
                    Category
                    <select
                      className="field"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                    >
                      <option value="">All categories</option>
                      {[
                        ...new Set([
                          "live music",
                          "jazz",
                          "comedy",
                          "outdoors",
                          ...state.runs.map((r) => r.criteria.category),
                        ]),
                      ].map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
              {run && (
                <div className="flex flex-wrap items-center gap-3">
                  <p className="wrap-anywhere" role="status">
                    {run.criteria.objective} · {run.status}
                  </p>
                  <p className="basis-full text-sm text-secondary">
                    {run.criteria.location} ·{" "}
                    {dateRange(run.criteria.start, run.criteria.end)} ·{" "}
                    {run.criteria.budget === null
                      ? "Any price"
                      : `Up to ${price(run.criteria.budget)} per person`}{" "}
                    ·{" "}
                    {run.criteria.use_availability ||
                    run.criteria.confirmed_only
                      ? "My availability"
                      : "Any time"}
                  </p>
                  <button
                    className="secondary-button"
                    onClick={() =>
                      setPanel({
                        kind: "Confirm watch",
                        criteria: run.criteria,
                      })
                    }
                  >
                    Watch this search
                  </button>
                  <button
                    className="secondary-button"
                    onClick={() => setRunId("")}
                  >
                    All discoveries
                  </button>
                </div>
              )}
              {run?.error ? (
                <p role="alert" className="text-coral">
                  {run.error}
                </p>
              ) : pending(run) ? (
                <p className="motion-safe:animate-pulse">
                  Checking events and constraints…
                </p>
              ) : items.length ? (
                cards
              ) : (
                <p className="text-secondary">
                  {run
                    ? "No visible matches. Try other dates or remove the price cap to include unpriced events."
                    : "Submit a request to discover events."}
                </p>
              )}
            </>
          )}
          {section === "Watches" && (
            <>
              <button className="primary" onClick={showWatch}>
                New watch
              </button>
              {!state.watches.length && (
                <p className="text-secondary">
                  No watches yet. Choose Keep looking on Today to create one.
                </p>
              )}
              <WatchList
                state={state}
                onEdit={(watch) =>
                  setPanel({
                    kind: "Review",
                    review: { draft: watch, missing: [] },
                    id: watch.id,
                  })
                }
                onToggle={(w) =>
                  change("watches/" + w.id, "PATCH", { active: !w.active })
                }
                onDelete={(watch) => setPanel({ kind: "Delete", watch })}
                onRun={(w) => change("watches/" + w.id + "/run", "POST")}
                onView={(id) => setPanel({ kind: "Plan", id })}
              />
            </>
          )}
          {section === "Activity" && <ActivityTimeline state={state} />}
          {section === "Saved" &&
            (items.length ? (
              cards
            ) : (
              <div>
                <h2 className="text-xl font-semibold">No saved plans yet</h2>
                <button
                  className="primary mt-4"
                  onClick={() => navigate("Explore")}
                >
                  Explore plans
                </button>
              </div>
            ))}
          {undo && (
            <button
              className="secondary-button"
              onClick={() =>
                perform(async () => {
                  await request("events/" + undo + "/dismiss", "PUT", {
                    active: false,
                  });
                  setUndo("");
                })
              }
            >
              Undo dismissal
            </button>
          )}
        </div>
      </main>
      {panel && (
        <Modal
          title={
            panel.kind === "Review"
              ? panel.id
                ? "Edit watch"
                : "New watch"
              : panel.kind === "Confirm watch"
                ? "Create a watch"
                : panel.kind === "Delete"
                  ? "Delete watch?"
                  : plan?.title || panel.kind
          }
          onClose={() => {
            setPanel(null);
            setError("");
          }}
        >
          {failure}
          {panel.kind === "Profile" && (
            <p>
              {state.name} · {state.preferences.city} ·{" "}
              {state.preferences.interests.join(", ")} · Preferred budget $
              {state.preferences.budget}
            </p>
          )}
          {panel.kind === "Availability" && (
            <WindowForm
              current={state.availability}
              onChange={(window) => change("availability", "PUT", window)}
            />
          )}
          {panel.kind === "Review" && (
            <WatchEditor
              review={panel.review}
              disabled={busy}
              action={panel.id ? "Save changes" : "Create watch"}
              onSubmit={submit}
            />
          )}
          {panel.kind === "Confirm watch" && (
            <div className="grid gap-4">
              <p className="wrap-anywhere font-semibold">
                {panel.criteria.objective}
              </p>
              <p className="text-sm text-secondary">
                {panel.criteria.location} ·{" "}
                {dateRange(panel.criteria.start, panel.criteria.end)} ·{" "}
                {panel.criteria.budget === null
                  ? "Any price"
                  : `Up to ${price(panel.criteria.budget)} per person`}{" "}
                ·{" "}
                {panel.criteria.use_availability ||
                panel.criteria.confirmed_only
                  ? "My availability"
                  : "Any time"}
              </p>
              <p className="text-sm text-secondary">
                Run this watch from Watches whenever you want to check for
                matches.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => submit(panel.criteria)}
                >
                  Create watch
                </button>
                <button
                  className="secondary-button"
                  disabled={busy}
                  onClick={() =>
                    setPanel({
                      kind: "Review",
                      review: { draft: panel.criteria, missing: [] },
                    })
                  }
                >
                  Edit details
                </button>
              </div>
            </div>
          )}
          {panel.kind === "Delete" && (
            <>
              <p className="wrap-anywhere">{panel.watch.objective}</p>
              <button
                className="primary mt-4"
                onClick={() => change("watches/" + panel.watch.id, "DELETE")}
              >
                Delete watch
              </button>
            </>
          )}
          {plan && (
            <OpportunityDetails
              item={plan}
              state={state}
              onSave={() => save(plan)}
              onDismiss={() =>
                perform(async () => {
                  await request("events/" + plan.id + "/dismiss", "PUT", {
                    active: true,
                  });
                  setUndo(plan.id);
                  setPanel(null);
                })
              }
            />
          )}
        </Modal>
      )}
    </>
  );
}
