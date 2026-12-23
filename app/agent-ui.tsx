import {
  pending,
  price,
  timestamp,
  type State,
  type Watch,
  type Draft,
  type Criteria,
  type Availability,
} from "./agent-service";

export function ViewHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <section className="blue-hour">
      <div className="content-width py-7 sm:py-10">
        <h1 className="text-[clamp(36px,7.2vw,64px)] leading-[1.02] font-[650] tracking-[-.05em]">
          {title}
        </h1>
        <p className="mt-2 max-w-prose text-base text-secondary">
          {description}
        </p>
      </div>
    </section>
  );
}

export function ActivityTimeline({
  state,
  limit = 100,
}: {
  state: State;
  limit?: number;
}) {
  if (!state.activity.length)
    return (
      <p className="text-secondary">Your first discovery will appear here.</p>
    );
  return (
    <ol className="divide-y divide-rule border-y border-rule">
      {state.activity.slice(0, limit).map((event) => {
        const run = state.runs.find((r) => r.id === event.run_id);
        return (
          <li
            key={event.id}
            className="flex flex-wrap justify-between gap-2 py-4"
          >
            <p className="wrap-anywhere">{event.message}</p>
            <span className="text-xs text-secondary">
              {run && `Run ${run.status} · `}
              {timestamp(event.at)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function WatchEditor({
  review,
  action,
  disabled,
  onSubmit,
}: {
  review: Draft;
  action: string;
  disabled: boolean;
  onSubmit: (criteria: Criteria) => void;
}) {
  const { draft } = review;
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const field = (key: string) => String(data.get(key) ?? "").trim();
        const confirmed = data.has("confirmed_only");
        onSubmit({
          objective: field("objective"),
          location: field("location"),
          category: field("category"),
          start: field("start"),
          end: field("end"),
          confirmed_only: confirmed,
          use_availability: draft.use_availability == null ? null : confirmed,
          budget: field("budget") ? Number(field("budget")) : null,
          frequency: field("frequency") === "Daily" ? "Daily" : "Weekly",
        });
      }}
    >
      <label className="grid gap-1">
        Objective
        <textarea
          required
          minLength={3}
          maxLength={400}
          className="field"
          name="objective"
          defaultValue={draft.objective}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          City (Mountain time)
          <input
            required
            maxLength={100}
            className="field"
            name="location"
            defaultValue={draft.location}
          />
        </label>
        <label className="grid gap-1">
          Category
          <input
            required
            maxLength={80}
            className="field"
            name="category"
            defaultValue={draft.category}
          />
        </label>
        <label className="grid gap-1">
          Start date
          <input
            className="field"
            type="date"
            required
            name="start"
            defaultValue={draft.start}
          />
        </label>
        <label className="grid gap-1">
          End date
          <input
            className="field"
            type="date"
            required
            name="end"
            defaultValue={draft.end}
          />
        </label>
        <label className="grid gap-1">
          Max USD per person
          <input
            className="field"
            name="budget"
            type="number"
            min=".01"
            max="100000"
            step=".01"
            defaultValue={draft.budget ?? ""}
            placeholder="No cap"
          />
        </label>
        <label className="grid gap-1">
          Preferred frequency
          <select
            name="frequency"
            className="field"
            defaultValue={draft.frequency}
          >
            <option>Weekly</option>
            <option>Daily</option>
          </select>
        </label>
      </div>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          name="confirmed_only"
          defaultChecked={draft.confirmed_only}
        />
        Require a confirmed full time slot
      </label>
      <p className="text-xs text-secondary">
        A price cap excludes listings with unknown prices. Review dates and
        filters before submitting.
      </p>
      <button disabled={disabled} className="primary">
        {action}
      </button>
    </form>
  );
}

export function WindowForm({
  current,
  onChange,
}: {
  current: Availability | null;
  onChange: (window: Availability | null) => void;
}) {
  const local = (value: string) => {
    const date = new Date(value);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  };
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const iso = (field: string) =>
          new Date(String(data.get(field))).toISOString();
        onChange({ start: iso("start"), end: iso("end") });
      }}
    >
      <p>
        Enter a free window in{" "}
        {Intl.DateTimeFormat().resolvedOptions().timeZone}. Future runs will use
        this window when availability filtering is enabled.
      </p>
      <label className="grid gap-1">
        From
        <input
          className="field"
          required
          type="datetime-local"
          name="start"
          defaultValue={current ? local(current.start) : ""}
        />
      </label>
      <label className="grid gap-1">
        Until
        <input
          className="field"
          required
          type="datetime-local"
          name="end"
          defaultValue={current ? local(current.end) : ""}
        />
      </label>
      <button className="primary">Confirm window</button>
      {current && (
        <button
          type="button"
          className="secondary-button"
          onClick={() => onChange(null)}
        >
          Clear availability
        </button>
      )}
    </form>
  );
}

export function WatchList({
  state,
  onEdit,
  onToggle,
  onRun,
  onDelete,
  onView,
}: {
  state: State;
  onEdit: (watch: Watch) => void;
  onToggle: (watch: Watch) => void;
  onRun: (watch: Watch) => void;
  onDelete: (watch: Watch) => void;
  onView: (id: string) => void;
}) {
  return (
    <ul className="divide-y divide-rule border-y border-rule">
      {state.watches.map((w) => {
        const run = state.runs.find((r) => r.watch_id === w.id);
        const results = state.events.filter(
          (e) => !e.dismissed && run?.found.includes(e.id),
        );
        return (
          <li key={w.id} className="grid gap-3 py-6">
            <div className="flex flex-wrap justify-between gap-2">
              <h2 className="text-xl font-semibold wrap-anywhere">
                {w.objective}
              </h2>
              <span className="text-periwinkle">
                {w.active ? "Active" : "Paused"}
              </span>
            </div>
            <p className="text-secondary wrap-anywhere">
              {w.category} · {w.location} · {w.start} to {w.end} ·{" "}
              {w.budget === null ? "No cap" : price(w.budget) + " max"} ·{" "}
              {w.confirmed_only
                ? "Confirmed slots only"
                : "Tentative times allowed"}
            </p>
            <p className="text-sm">
              {w.frequency} preference · Manual runs only
            </p>
            <p role="status" className="text-secondary">
              {run
                ? `Last run ${run.status} · ${timestamp(run.finished || run.created)}`
                : "Ready for the first run"}
            </p>
            {run?.error && (
              <p role="alert" className="text-coral">
                {run.error}
              </p>
            )}
            {run?.status === "completed" && !results.length && (
              <p>No visible matches. Review the price limit or dates.</p>
            )}
            {results.map((item) => (
              <button
                className="justify-self-start text-periwinkle underline"
                key={item.id}
                onClick={() => onView(item.id)}
              >
                {item.title}
              </button>
            ))}
            <div className="flex flex-wrap gap-2">
              <button
                className="primary"
                disabled={!w.active || pending(run)}
                onClick={() => onRun(w)}
              >
                Run now
              </button>
              <button
                className="secondary-button"
                disabled={pending(run)}
                onClick={() => onToggle(w)}
              >
                {w.active ? "Pause" : "Resume"}
              </button>
              <button
                className="secondary-button"
                disabled={pending(run)}
                onClick={() => onEdit(w)}
              >
                Edit
              </button>
              <button
                className="secondary-button text-coral"
                disabled={pending(run)}
                onClick={() => onDelete(w)}
              >
                Delete
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
