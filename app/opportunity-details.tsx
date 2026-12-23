import {
  price,
  timestamp,
  type Opportunity,
  type State,
} from "./agent-service";
import { EventPhoto, scheduleFit } from "./opportunity-card";

export function OpportunityDetails({
  item,
  state,
  onSave,
  onDismiss,
}: {
  item: Opportunity;
  state: State;
  onSave: () => void;
  onDismiss: () => void;
}) {
  const criteria = state.runs.find((r) => r.found.includes(item.id))?.criteria;
  return (
    <div className="grid gap-4 text-sm">
      <EventPhoto item={item} />
      <p>
        {item.venue} · {item.city}
        <br />
        {timestamp(item.starts)} {item.ends && " – " + timestamp(item.ends)}
      </p>
      <div>
        <h3 className="font-semibold">Why Offday picked it</h3>
        <p className="text-secondary wrap-anywhere">
          Found for “{criteria?.objective}” · {scheduleFit(item, state)}
        </p>
      </div>
      <div>
        <h3 className="font-semibold">Admission · {price(item.price)}</h3>
        <p className="text-secondary">
          Per person. Fees and current inventory are unverified.
        </p>
      </div>
      <p className="text-secondary">
        {state.mode === "mock"
          ? "Simulated listing"
          : "Google Events via SerpApi"}{" "}
        · Checked {timestamp(item.verified)}
      </p>
      {state.mode === "live" &&
        (item.link ? (
          <a
            href={item.link}
            target="_blank"
            rel="noreferrer"
            className="text-periwinkle underline"
          >
            {item.link_kind === "team"
              ? "View official team tickets ↗"
              : item.link_kind === "venue"
                ? "Visit the venue website ↗"
                : "View booking options at source ↗"}
          </a>
        ) : (
          <p className="text-secondary">Booking link unavailable.</p>
        ))}
      <div className="flex flex-wrap gap-2">
        <button className="primary" onClick={onSave}>
          {state.saved.includes(item.id) ? "Remove from saved" : "Save plan"}
        </button>
        <button className="secondary-button" onClick={onDismiss}>
          Dismiss plan
        </button>
      </div>
    </div>
  );
}
