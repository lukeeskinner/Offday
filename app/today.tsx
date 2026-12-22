import { profile, watches, type Availability } from "./demo";

export function AvailabilitySummary({ status, onEdit }: {
  status: Availability;
  onEdit: () => void;
}) {
  return (
    <div className="mb-5 grid items-end gap-5 sm:mb-7 sm:grid-cols-[1fr_205px] lg:grid-cols-[1fr_244px]">
      <div>
        <p className="mb-3 text-xs font-semibold text-secondary">
          Demo · {profile.date} · {profile.city}
        </p>
        <h1 className="max-w-[19ch] text-[clamp(36px,7.2vw,64px)] leading-[1.02] font-[650] tracking-[-.05em] text-balance">
          Your weekend {status === "busy" ? "looks full." : status === "free" ? "is wide open." : "looks wide open."}
        </h1>
      </div>
      <div className="grid gap-1.5 rounded-lg border border-rule bg-night/70 px-3.5 py-3 text-[13px] sm:px-4">
        <div className="flex gap-2 sm:mb-2" aria-hidden="true">
          {["Fri", "Sat", "Sun"].map(day => (
            <span key={day} className={`rounded-[5px] border px-2 py-1.5 text-[10px] font-bold tracking-wider uppercase ${day !== "Fri" && status !== "busy" ? "border-periwinkle/35 bg-periwinkle/12 text-periwinkle" : "border-rule text-secondary"}`}>{day}</span>
          ))}
        </div>
        <p>{status === "tentative" ? "Saturday and Sunday look clear." : status === "free" ? "Weekend confirmed free." : "Weekend marked busy."}</p>
        <button className="min-h-9 justify-self-start text-xs font-bold text-periwinkle underline-offset-4 hover:underline" onClick={onEdit}>
          {status === "tentative" ? "Confirm your weekend" : "Change availability"}
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M7 2v6m10-6v6M3 10h18M9 15l2 2 4-4" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export function PromptInput({ query, onSearch }: { query: string; onSearch: (value: string) => void }) {
  return (
    <form
      className="flex items-center gap-1 rounded-lg border border-rule bg-surface p-1.5 focus-within:border-periwinkle/60"
      onSubmit={event => {
        event.preventDefault();
        onSearch(String(new FormData(event.currentTarget).get("prompt")).trim());
      }}
    >
      <input
        key={query}
        name="prompt"
        defaultValue={query}
        required
        pattern=".*\S.*"
        maxLength={200}
        autoComplete="off"
        className="min-w-0 flex-1 px-2 py-2.5 text-base placeholder:text-secondary focus:outline-none sm:px-3"
        aria-label="Ask Offday to discover an opportunity"
        placeholder="Find somewhere new…"
      />
      <button className="primary" type="submit">Find it
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
          <path d="M5 19 19 5M5 5h14v14" />
        </svg>
      </button>
    </form>
  );
}

export function AgentStatus({ onActivity }: { onActivity: () => void }) {
  return (
    <div className="mt-2 flex items-center justify-between gap-3 text-xs font-medium text-secondary">
      <p>{watches.length} active demo watches</p>
      <button className="min-h-8 font-semibold underline underline-offset-4 hover:text-foreground" onClick={onActivity}>Activity</button>
    </div>
  );
}
