"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { activity, opportunities, profile, searchDemo, watches, type Availability, type Opportunity } from "./demo";
import { OpportunityCard } from "./opportunity-card";
import { AgentStatus, AvailabilitySummary, PromptInput } from "./today";

const sections = ["Today", "Explore", "Watches", "Saved"] as const;
type Section = typeof sections[number];
type Panel = "Availability" | "Activity" | "Profile" | Opportunity;

function Navigation({ current, count, onSelect, onProfile }: {
  current: Section;
  count: number;
  onSelect: (section: Section) => void;
  onProfile: () => void;
}) {
  return (
    <header className="border-b border-cream/15 bg-night text-cream">
      <div className="content-width grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 py-3 sm:grid-cols-[1fr_auto_1fr] sm:py-4">
        <div className="text-[34px] leading-none font-extrabold tracking-[-.07em]">offday<span className="text-coral">.</span></div>
        <nav aria-label="Offday" className="col-span-full row-start-2 flex justify-between gap-2 text-[13px] font-[650] sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:gap-6">
          {sections.map(section => (
            <button key={section} aria-current={section === current ? "page" : undefined} onClick={() => onSelect(section)}
              className="min-h-9 border-b-2 border-transparent hover:text-periwinkle aria-[current=page]:border-coral">
              {section}{section === "Saved" && count > 0 && <span className="text-xs">{count}</span>}
            </button>
          ))}
        </nav>
        <button className="size-9 justify-self-end rounded-full bg-cream font-bold text-midnight hover:bg-periwinkle" aria-label="Your profile" onClick={onProfile}>{profile.name[0]}</button>
      </div>
    </header>
  );
}

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="dialog-title"
      className="m-auto w-[min(440px,92%)] rounded-2xl bg-cream p-6 text-midnight shadow-xl backdrop:bg-night/70">
      <div className="mb-4 flex items-start justify-between gap-2">
        <h2 id="dialog-title" className="text-2xl font-bold tracking-tight">{title}</h2>
        <button className="size-8 shrink-0 text-2xl" aria-label="Close" onClick={() => ref.current?.close()}>×</button>
      </div>
      {children}
    </dialog>
  );
}

export default function Home() {
  const [section, setSection] = useState<Section>("Today");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [status, setStatus] = useState<Availability>(profile.availability);
  const [saved, setSaved] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [history, setHistory] = useState(activity);
  const log = (message: string) => setHistory(previous => [message, ...previous]);

  function toggleSaved(item: Opportunity) {
    const removing = saved.includes(item.id);
    setSaved(removing ? saved.filter(id => id !== item.id) : [...saved, item.id]);
    log(`${removing ? "Removed" : "Saved"} “${item.title}”`);
  }

  function confirm(value: Availability) {
    setStatus(value);
    log(`Marked Saturday and Sunday ${value}.`);
    setPanel(null);
  }

  const searching = section === "Today" && !!query;
  const items = section === "Saved" ? opportunities.filter(item => saved.includes(item.id))
    : section === "Explore" ? opportunities
    : searching ? searchDemo(query, status)
    : opportunities.slice(0, 2).filter(item => status !== "busy" || !item.weekend);
  const title = searching ? "Demo results" : section === "Today" ? "Worth your time" : section;

  return (
    <>
      <Navigation current={section} count={saved.length} onSelect={setSection} onProfile={() => setPanel("Profile")} />
      <main>
        {section === "Today" && (
          <section className="today-hero" aria-label="Plan your time off">
            <div className="content-width pt-7 pb-4 sm:pt-10 sm:pb-5">
              <AvailabilitySummary status={status} onEdit={() => setPanel("Availability")} />
              <PromptInput query={query} onSearch={value => {
                setQuery(value);
                log(`Simulated search for “${value}”`);
              }} />
              <AgentStatus onActivity={() => setPanel("Activity")} />
            </div>
          </section>
        )}
        <section className="content-width pt-7 pb-8 sm:pt-9" aria-live="polite">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 sm:mb-5">
            <h2 className="text-[clamp(26px,4vw,38px)] leading-tight font-bold tracking-[-.045em]">{title}</h2>
            {searching ? <button className="min-h-9 font-semibold underline underline-offset-4" onClick={() => setQuery("")}>Clear search</button>
              : section === "Today" && <p className="text-sm text-ink-muted">Picked for your time off</p>}
          </div>
          {section === "Watches" ? watches.map(watch => (
            <div key={watch.name} className="border-t border-rule py-5">
              <h3 className="text-xl font-bold">{watch.name}</h3>
              <p className="text-ink-muted">{watch.rule} · Active in demo</p>
            </div>
          )) : (
            <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2">
              {items.map(item => (
                <OpportunityCard key={item.id} item={item} saved={saved.includes(item.id)}
                  onSave={() => toggleSaved(item)} onView={() => setPanel(item)} />
              ))}
              {!items.length && <p>{searching ? "No demo matches. Try live jazz or clear your search." : "Nothing saved yet. Save a plan from Today or Explore."}</p>}
            </div>
          )}
        </section>
        <footer className="content-width pb-6 text-xs text-ink-muted">Demo · Sample dates, availability and prices. No live deals.</footer>
      </main>
      {panel && (
        <Modal title={typeof panel === "string" ? panel : panel.title} onClose={() => setPanel(null)}>
          {panel === "Profile" && <p>{profile.name} · {profile.city} · Demo profile</p>}
          {panel === "Activity" && <ol className="divide-y divide-midnight/15">
            {history.map((entry, index) => <li className="py-3 wrap-anywhere" key={index}>{entry}</li>)}
          </ol>}
          {panel === "Availability" && (
            <>
              <p>Are you free Saturday and Sunday? This demo uses a sample calendar.</p>
              <div className="mt-5 flex flex-wrap justify-end gap-5">
                <button className="min-h-11 font-bold" onClick={() => confirm("busy")}>I’m busy</button>
                <button className="primary" onClick={() => confirm("free")}>I’m free</button>
              </div>
            </>
          )}
          {typeof panel === "object" && (
            <>
              <div className="photo aspect-[1.9] rounded-lg" style={{ backgroundPosition: panel.crop }} />
              <p className="my-3 font-bold">{panel.when} · Demo est. ${panel.estimate} / person</p>
              <p>{panel.plan}</p>
              <button className="primary mt-5" onClick={() => toggleSaved(panel)}>{saved.includes(panel.id) ? "Remove from saved" : "Save plan"}</button>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
