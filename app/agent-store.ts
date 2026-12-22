import { useSyncExternalStore } from "react";
import { initialState, nextExecution, type AgentState } from "./agent-service";

const key = "offday-agent-v1";
let session: AgentState | undefined;
const listeners = new Set<() => void>();

function snapshot() {
  if (session) return session;
  try {
    const stored = localStorage.getItem(key);
    if (stored) return session = JSON.parse(stored) as AgentState;
  } catch {
    // The demo still works in memory if browser storage is unavailable.
  }
  return session = {
    ...initialState,
    watches: initialState.watches.map(watch => ({ ...watch, nextRun: nextExecution(watch.frequency) })),
  };
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => { listeners.delete(callback); };
}

export function useAgentState() {
  return useSyncExternalStore(subscribe, snapshot, () => initialState);
}

export function updateAgent(update: (state: AgentState) => AgentState) {
  session = update(snapshot());
  try {
    localStorage.setItem(key, JSON.stringify(session));
  } catch {
    // Continue with the current session state.
  }
  listeners.forEach(listener => listener());
}
