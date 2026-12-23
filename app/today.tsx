import { timestamp, type SearchFilters, type State } from "./agent-service";

export function AvailabilitySummary({
  state,
  headline,
  onEdit,
}: {
  state: State;
  headline: string;
  onEdit: () => void;
}) {
  return (
    <div className="mb-5 grid items-end gap-5 sm:mb-7 sm:grid-cols-[1fr_240px]">
      <div>
        <p className="mb-3 text-xs font-semibold text-secondary">
          Agent briefing · {state.preferences.city}
        </p>
        <h1 className="max-w-[21ch] wrap-anywhere text-[clamp(36px,6vw,64px)] leading-[1.02] font-[650] tracking-[-.05em] text-balance">
          {headline}
        </h1>
      </div>
      <div className="grid gap-2 rounded-lg border border-rule bg-night/70 p-4 text-sm">
        <p className="text-xs text-secondary">Availability</p>
        <p>
          {state.availability
            ? `${timestamp(state.availability.start)} – ${timestamp(state.availability.end)}`
            : "Your schedule is unconfirmed."}
        </p>
        <button
          className="min-h-9 justify-self-start font-semibold text-periwinkle"
          onClick={onEdit}
        >
          {state.availability ? "Change availability" : "Confirm availability"}
        </button>
      </div>
    </div>
  );
}

export function PromptInput({
  objective,
  onChange,
  onSubmit,
  filters,
  onFilters,
  city,
  busy,
  clarification,
  needsAvailability,
  onAvailability,
}: {
  objective: string;
  onChange: (value: string) => void;
  onSubmit: (once: boolean) => void;
  filters: SearchFilters;
  onFilters: (filters: SearchFilters) => void;
  city: string;
  busy: boolean;
  clarification: string;
  needsAvailability: boolean;
  onAvailability: () => void;
}) {
  return (
    <form
      className="rounded-lg border border-rule bg-surface p-2 focus-within:border-periwinkle/60"
      onSubmit={(event) => {
        event.preventDefault();
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        if (objective.trim())
          onSubmit(submitter?.getAttribute("value") !== "watch");
      }}
    >
      <fieldset disabled={busy} className="min-w-0">
        <div className="sm:flex sm:items-center sm:gap-2">
          <input
            value={objective}
            onChange={(event) => onChange(event.target.value)}
            required
            minLength={3}
            maxLength={200}
            autoComplete="off"
            className="min-w-0 w-full flex-1 px-2 py-2.5 text-base placeholder:text-secondary focus:outline-none"
            aria-label="What should I look out for?"
            aria-describedby={
              clarification ? "search-clarification" : undefined
            }
            placeholder="What should I look out for?"
          />
          <div className="mt-1 flex shrink-0 flex-wrap gap-2 sm:mt-0">
            <button
              className="primary"
              type="submit"
              disabled={busy || !objective.trim()}
            >
              Find now
            </button>
            <button
              className="secondary-button"
              type="submit"
              value="watch"
              disabled={busy || !objective.trim()}
            >
              Keep looking
            </button>
          </div>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 border-t border-rule px-1 pt-2 sm:flex sm:flex-wrap">
          <label className="grid min-w-0 gap-1 text-xs text-secondary">
            Location
            <input
              className="field w-full text-sm sm:w-36"
              value={filters.location ?? ""}
              placeholder={city}
              minLength={2}
              maxLength={100}
              onChange={(event) =>
                onFilters({ ...filters, location: event.target.value })
              }
            />
          </label>
          <label className="grid min-w-0 gap-1 text-xs text-secondary">
            Dates
            <select
              aria-label="Dates"
              className="field w-full text-sm"
              value={filters.dates ?? ""}
              onChange={(event) =>
                onFilters({
                  ...filters,
                  dates: (event.target.value ||
                    undefined) as SearchFilters["dates"],
                })
              }
            >
              <option value="">Next 30 days by default</option>
              <option value="upcoming">Next 30 days</option>
              <option value="weekend">This weekend</option>
              <option value="custom">Custom dates</option>
            </select>
          </label>
          <label className="grid min-w-0 gap-1 text-xs text-secondary">
            Max per person (USD)
            <input
              className="field w-full text-sm sm:w-32"
              type="number"
              min=".01"
              max="100000"
              step=".01"
              value={filters.budget ?? ""}
              placeholder="Any price"
              onChange={(event) =>
                onFilters({
                  ...filters,
                  budget:
                    event.target.value === ""
                      ? null
                      : event.target.valueAsNumber,
                })
              }
            />
          </label>
          <label className="grid min-w-0 gap-1 text-xs text-secondary">
            Availability
            <select
              aria-label="Availability"
              className="field w-full text-sm"
              value={filters.availability ? "mine" : "any"}
              onChange={(event) =>
                onFilters({
                  ...filters,
                  availability: event.target.value === "mine",
                })
              }
            >
              <option value="any">Any time</option>
              <option value="mine">My availability</option>
            </select>
          </label>
        </div>
        {filters.dates === "custom" && (
          <div className="mt-2 grid grid-cols-2 gap-2 px-1 sm:flex">
            <label className="grid min-w-0 gap-1 text-xs text-secondary">
              From
              <input
                className="field w-full text-sm"
                type="date"
                required
                value={filters.start ?? ""}
                onChange={(event) =>
                  onFilters({ ...filters, start: event.target.value })
                }
              />
            </label>
            <label className="grid min-w-0 gap-1 text-xs text-secondary">
              Through
              <input
                className="field w-full text-sm"
                type="date"
                required
                min={filters.start}
                value={filters.end ?? ""}
                onChange={(event) =>
                  onFilters({ ...filters, end: event.target.value })
                }
              />
            </label>
          </div>
        )}
      </fieldset>
      {clarification && (
        <p
          id="search-clarification"
          role="status"
          className="mt-2 px-1 text-sm text-periwinkle"
        >
          {clarification}
        </p>
      )}
      {needsAvailability && (
        <button
          className="secondary-button mt-2"
          type="button"
          onClick={onAvailability}
        >
          Confirm availability
        </button>
      )}
    </form>
  );
}

export function AgentStatus({
  state,
  onActivity,
}: {
  state: State;
  onActivity: () => void;
}) {
  const latest = state.runs[0];
  const active = state.watches.filter((watch) => watch.active).length;
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-secondary">
      <p role="status">
        {active} active {active === 1 ? "watch" : "watches"} ·{" "}
        {latest
          ? `Last run ${latest.status} · ${timestamp(latest.finished || latest.created)}`
          : "Ready for your first request"}
      </p>
      <button
        className="min-h-8 underline underline-offset-4"
        onClick={onActivity}
      >
        View activity
      </button>
    </div>
  );
}
