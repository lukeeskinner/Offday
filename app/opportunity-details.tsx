import { availabilityFit, timestamp } from "./agent-service";
import { profile, type Availability, type Opportunity } from "./demo";
import { money } from "./agent-ui";

export function OpportunityDetails({ item, availability, verified, budget, saved, onSave, onDismiss }: {
  item: Opportunity;
  availability: Availability;
  verified: string;
  budget: number;
  saved: boolean;
  onSave: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="grid gap-4">
      <div className="photo aspect-[2.1] rounded-lg" style={{ backgroundPosition: item.crop }} />
      <p className="text-sm font-semibold">{item.when}</p>
      <p className="text-sm text-secondary">{item.plan}</p>
      <dl className="grid gap-3 border-y border-rule py-4 text-sm">
        <div><dt className="font-semibold">Why Offday picked it</dt><dd className="text-secondary">{item.interest}. {item.reason}</dd></div>
        <div><dt className="font-semibold">Budget fit</dt><dd className="text-secondary">{money(item.estimate)} per person · {item.estimate <= budget ? "Within" : "Above"} the {money(budget)} reference budget{budget === profile.budget ? " in your demo profile." : " for this search."}</dd></div>
        <div><dt className="font-semibold">Schedule</dt><dd className="text-secondary">{availabilityFit(item, availability)}</dd></div>
        <div><dt className="font-semibold">Last sample verification</dt><dd className="text-secondary">{timestamp(verified)} · Offday demo listings</dd></div>
      </dl>
      <div>
        <h3 className="mb-1 font-semibold">Estimated cost per person</h3>
        <ul className="divide-y divide-rule text-sm text-secondary">
          {item.costs.map(cost => <li key={cost.label} className="flex justify-between gap-3 py-1.5"><span>{cost.label}</span><span>{money(cost.amount)}</span></li>)}
        </ul>
        <p className="flex justify-between border-t border-rule pt-2 font-semibold">Total estimate <span>{money(item.estimate)}</span></p>
      </div>
      <details className="rounded-md border border-rule p-3">
        <summary className="cursor-pointer font-semibold">View booking options</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-secondary">
          {item.costs.map(cost => <li key={cost.label}>{cost.source} · {money(cost.amount)}</li>)}
        </ul>
        <p className="mt-2 text-xs text-secondary">Illustrative sources. Booking and checkout are unavailable in this demo.</p>
      </details>
      <div className="flex flex-wrap gap-2">
        <button className="primary" onClick={onSave}>{saved ? "Remove from saved" : "Save plan"}</button>
        <button className="secondary-button" onClick={onDismiss}>Dismiss plan</button>
      </div>
    </div>
  );
}
