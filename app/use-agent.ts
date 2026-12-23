import { useCallback, useEffect, useRef, useState } from "react";
import { pending, request, type State } from "./agent-service";

export function useAgent() {
  const [state, setState] = useState<State & { loadedAt: number }>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const token = ++generation.current;
    try {
      const snapshot = await request<State>("state");
      if (token === generation.current) setState({ ...snapshot, loadedAt: Date.now() });
    } catch {
      if (token === generation.current)
        setError("Cannot load Offday. Check the API connection and retry.");
    }
  }, []);
  const active = state?.runs.some(pending);
  useEffect(() => {
    const id = window.setTimeout(refresh, 0);
    const poll = window.setInterval(refresh, active ? 1200 : 15000);
    return () => {
      window.clearTimeout(id);
      window.clearInterval(poll);
    };
  }, [refresh, active]);
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return { state, error, setError, busy, perform };
}
