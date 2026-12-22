import type { Opportunity } from "./demo";

export function OpportunityCard({ item, saved, onSave, onView }: {
  item: Opportunity;
  saved: boolean;
  onSave: () => void;
  onView: () => void;
}) {
  return (
    <article className="flex flex-col">
      <div className="photo relative aspect-[1.65] rounded-xl sm:aspect-[2.1]" style={{ backgroundPosition: item.crop }}>
        <button
          className="absolute top-3 right-3 min-h-10 rounded-full bg-cream px-3 text-xs font-bold text-midnight hover:bg-periwinkle aria-pressed:bg-coral"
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
      <p className="mt-3 text-xs font-semibold text-ink-muted">{item.category}</p>
      <h3 className="mt-1 text-[clamp(22px,3vw,30px)] leading-[1.12] font-bold tracking-tight">{item.title}</h3>
      <p className="mt-1.5 text-sm font-medium">{item.when}</p>
      <p className="mt-1 mb-3 text-sm text-ink-muted">{item.reason}</p>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-rule pt-3">
        <p className="text-xs text-ink-muted"><span className="text-sm font-bold text-midnight">${item.estimate}</span> / person · Demo est.</p>
        <button className="min-h-10 rounded-lg border border-midnight/25 px-3 text-sm font-bold whitespace-nowrap hover:bg-midnight hover:text-cream" onClick={onView} aria-label={`View plan for ${item.title}`}>
          View plan
        </button>
      </div>
    </article>
  );
}
