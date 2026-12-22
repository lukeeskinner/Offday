import { profile, type Availability } from "./demo";
import { timestamp } from "./agent-service";

export function AvailabilitySummary({ status, headline, onEdit }: {
  status: Availability;
  headline: string;
  onEdit: () => void;
}) {
  return (
    <div className="mb-5 grid items-end gap-5 sm:mb-7 sm:grid-cols-[1fr_205px] lg:grid-cols-[1fr_244px]">
      <div>
        <p className="mb-3 text-xs font-semibold text-secondary">
          Agent briefing · {profile.city}
        </p>
        <h1 className="max-w-[19ch] text-[clamp(36px,7.2vw,64px)] leading-[1.02] font-[650] tracking-[-.05em] text-balance">
          {headline}
        </h1>
      </div>
      <div className="grid gap-1.5 rounded-lg border border-rule bg-night/70 px-3.5 py-3 text-[13px] sm:px-4">
        <p className="text-xs text-secondary">Sample calendar · Dec 25–27</p>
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

export function PromptInput({ objective, onChange, onFind, onWatch, busy }: {
  objective: string;
  onChange: (value: string) => void;
  onFind: () => void;
  onWatch: () => void;
  busy: boolean;
}) {
  return (
    <form className="rounded-lg border border-rule bg-surface p-2 focus-within:border-periwinkle/60 sm:flex sm:items-center sm:gap-2"
      onSubmit={event => { event.preventDefault(); if (objective.trim()) onFind(); }}>
      <input
        value={objective}
        onChange={event => onChange(event.target.value)}
        required
        maxLength={200}
        autoComplete="off"
        className="min-w-0 w-full flex-1 px-2 py-2.5 text-base placeholder:text-secondary focus:outline-none"
        aria-label="What should I look out for?"
        placeholder="What should I look out for?"
      />
      <div className="mt-1 flex flex-wrap gap-2 sm:mt-0">
        <button className="primary" type="submit" disabled={busy || !objective.trim()}>Find now</button>
        <button className="secondary-button" type="button" disabled={busy || !objective.trim()} onClick={onWatch}>
          Keep looking
        </button>
      </div>
    </form>
  );
}

export function AgentStatus({ active, running, lastRun, onActivity }: {
  active: number;
  running: boolean;
  lastRun: string;
  onActivity: () => void;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 text-xs text-secondary">
      <p role="status" className="flex items-center gap-2">
        <span className={`size-2 shrink-0 rounded-full ${running ? "bg-periwinkle motion-safe:animate-pulse" : active ? "bg-emerald-400" : "bg-secondary"}`} aria-hidden="true" />
        {running ? "Running demo discovery" : active ? `${active} active demo ${active === 1 ? "watch" : "watches"}` : "No active demo watches"}
        <span>· Last discovery {timestamp(lastRun)}</span>
      </p>
      <button className="min-h-8 font-semibold underline underline-offset-4 hover:text-foreground" onClick={onActivity}>View activity</button>
    </div>
  );
}
