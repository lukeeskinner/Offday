import { useCallback, useEffect, useRef, useState } from "react";
import { nextExecution, note, runDiscovery, type Discovery, type Search, type Watch } from "./agent-service";
import { updateAgent, useAgentState } from "./agent-store";

export type SearchSection = "Today" | "Explore";
type SearchRun = { search: Search } & (
  { phase: "running" } | { phase: "complete"; result: Discovery } | { phase: "error"; error: string }
);

const errorMessage = (error: unknown) => error instanceof Error ? error.message : "The sample run failed. Try again.";

export function useAgent(schedulerBlocked: boolean) {
  const state = useAgentState();
  const inFlight = useRef(false);
  const [runningWatch, setRunningWatch] = useState<string | null>(null);
  const [watchErrors, setWatchErrors] = useState<Record<string, string>>({});
  const [runs, setRuns] = useState<Partial<Record<SearchSection, SearchRun>>>({});

  const runWatch = useCallback(async (watch: Watch) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setRunningWatch(watch.id);
    setWatchErrors(previous => ({ ...previous, [watch.id]: "" }));
    try {
      const result = await runDiscovery(watch, state.availability, "watch", watch.found);
      updateAgent(current => ({
        ...current,
        lastDiscovery: result.at,
        verified: { ...current.verified, ...Object.fromEntries(result.ids.map(id => [id, result.at])) },
        featured: [...new Set([...result.ids, ...current.featured])],
        activity: [...result.events, ...current.activity].slice(0, 100),
        watches: current.watches.map(item => item.id === watch.id ? {
          ...item,
          found: result.ids,
          lastRun: result.at,
          nextRun: item.active ? nextExecution(item.frequency, Date.parse(result.at)) : null,
        } : item),
      }));
    } catch (error) {
      setWatchErrors(previous => ({ ...previous, [watch.id]: errorMessage(error) }));
      updateAgent(current => ({
        ...current,
        activity: [note("Demo watch run failed", watch.objective), ...current.activity].slice(0, 100),
        watches: current.watches.map(item => item.id === watch.id && item.active ? {
          ...item,
          nextRun: nextExecution(item.frequency),
        } : item),
      }));
    } finally {
      inFlight.current = false;
      setRunningWatch(null);
    }
  }, [state.availability]);

  useEffect(() => {
    if (schedulerBlocked) return;
    function checkSchedule() {
      const due = state.watches.find(watch => watch.active && watch.nextRun
        && Date.parse(watch.nextRun) <= Date.now());
      if (due) void runWatch(due);
    }
    const timer = window.setInterval(checkSchedule, 5000);
    return () => window.clearInterval(timer);
  }, [runWatch, schedulerBlocked, state.watches]);

  async function findNow(section: SearchSection, search: Search) {
    if (inFlight.current) return;
    inFlight.current = true;
    setRuns(previous => ({ ...previous, [section]: { phase: "running", search } }));
    try {
      const result = await runDiscovery(search, state.availability, "search");
      updateAgent(current => ({
        ...current,
        lastDiscovery: result.at,
        verified: { ...current.verified, ...Object.fromEntries(result.ids.map(id => [id, result.at])) },
        activity: [...result.events, ...current.activity].slice(0, 100),
      }));
      setRuns(previous => ({ ...previous, [section]: { phase: "complete", search, result } }));
    } catch (error) {
      setRuns(previous => ({ ...previous, [section]: { phase: "error", search, error: errorMessage(error) } }));
    } finally {
      inFlight.current = false;
    }
  }

  function clearRun(section: SearchSection) {
    setRuns(previous => ({ ...previous, [section]: undefined }));
  }

  const running = runningWatch !== null || Object.values(runs).some(run => run?.phase === "running");
  return { state, runs, running, runningWatch, watchErrors, runWatch, findNow, clearRun };
}
