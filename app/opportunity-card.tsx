import type { Opportunity } from "./demo";

export function OpportunityCard({ item, saved, match, onSave, onView }: {
  item: Opportunity;
  saved: boolean;
  match: string;
  onSave: () => void;
  onView: () => void;
}) {
  return (
    <article className="flex flex-col">
      <div className="photo relative aspect-[1.65] rounded-lg sm:aspect-[2.1]" style={{ backgroundPosition: item.crop }}>
        <button
          className="absolute top-3 right-3 min-h-10 rounded-md border border-white/20 bg-night px-3 text-xs font-semibold hover:bg-raised aria-pressed:border-periwinkle/50 aria-pressed:text-periwinkle"
          aria-label={`Save ${item.title}`}
          aria-pressed={saved}
          onClick={onSave}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
            <path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-5z" />
          </svg>
          {saved ? "Saved" : "Save"}
        </button>
      </div>
      <p className="mt-3 text-xs font-semibold text-secondary">{item.category}</p>
      <h3 className="mt-1 text-[clamp(22px,3vw,30px)] leading-[1.12] font-bold tracking-tight">{item.title}</h3>
      <p className="mt-1.5 text-sm font-medium">{item.when}</p>
      <p className="mt-1 mb-3 text-sm text-secondary">{item.reason}</p>
      <p className="mb-3 text-xs text-secondary">{item.interest}. {match}</p>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-rule pt-3">
        <p className="text-xs text-secondary"><span className="text-sm font-semibold text-foreground">${item.estimate}</span> / person · Demo est.</p>
        <button className="min-h-10 rounded-md border border-rule bg-surface px-3 text-sm font-medium whitespace-nowrap hover:bg-raised" onClick={onView} aria-label={`View plan for ${item.title}`}>
          View plan
        </button>
      </div>
    </article>
  );
}
