import {
  price,
  timestamp,
  type State,
  type Opportunity,
} from "./agent-service";

export function EventPhoto({ item }: { item: Opportunity }) {
  const crop = /jazz|acoustic/i.test(item.title) ? "50% 26%" : "100% 63%";
  return (
    <div
      aria-hidden="true"
      className="photo aspect-[1.9] rounded-lg"
      style={
        item.image?.startsWith("https://")
          ? {
              backgroundImage: `url("${item.image}")`,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }
          : { backgroundPosition: crop }
      }
    />
  );
}

export function OpportunityCard({
  item,
  state,
  onSave,
  onView,
}: {
  item: Opportunity;
  state: State;
  onSave: () => void;
  onView: () => void;
}) {
  const saved = state.saved.includes(item.id);
  const request = state.runs.find((r) => r.found.includes(item.id))?.criteria;
  return (
    <article className="flex min-w-0 flex-col">
      <div className="relative">
        <EventPhoto item={item} />
        <button
          className="absolute top-3 right-3 min-h-10 rounded-md border border-white/20 bg-night px-3 text-xs font-semibold aria-pressed:text-periwinkle"
          aria-label={`Save ${item.title}`}
          aria-pressed={saved}
          onClick={onSave}
        >
          {saved ? "Saved" : "Save"}
        </button>
      </div>
      <p className="mt-3 text-xs text-secondary">
        {request?.category} · {item.city}
      </p>
      <h3 className="mt-1 text-2xl font-bold tracking-tight wrap-anywhere">
        {item.title}
      </h3>
      <p className="mt-1.5">
        {timestamp(item.starts)} · {item.venue}
      </p>
      <p className="my-3 text-sm text-secondary">
        {request?.budget != null
          ? `Within your ${price(request.budget)} limit. `
          : ""}
        {scheduleFit(item, state)}
      </p>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-rule pt-3">
        <p>
          {state.mode === "live" &&
            item.price !== null &&
            item.price > 0 &&
            "From "}
          {price(item.price)}
          {item.price !== null && " / person"}
        </p>
        <button className="secondary-button" onClick={onView}>
          View plan
        </button>
      </div>
    </article>
  );
}

export function scheduleFit(item: Opportunity, state: State) {
  const window = state.availability;
  if (!window) return "Schedule unconfirmed.";
  if (
    Date.parse(item.starts) < Date.parse(window.start) ||
    Date.parse(item.starts) >= Date.parse(window.end) ||
    (item.ends && Date.parse(item.ends) > Date.parse(window.end))
  )
    return "Outside your confirmed window.";
  return item.ends
    ? "Fits your confirmed window."
    : "Start fits. End time unknown.";
}
