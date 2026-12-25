import { useEffect, useState } from "react";

const cache = new Map<string, unknown>();

export interface Loaded<T> { data: T | null; error: string | null; status: number; retry: () => void }

/** Loads JSON, keeping the previous result on screen while the next one is on its way. */
export function useApi<T>(url: string): Loaded<T> {
  const [state, setState] = useState<{ data: T | null; error: string | null; status: number }>(() => ({
    data: (cache.get(url) as T) ?? null, error: null, status: 200,
  }));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    const hit = cache.get(url) as T | undefined;
    if (hit) setState({ data: hit, error: null, status: 200 });
    (async () => {
      const res = await fetch(url, { signal: abort.signal });
      const body = await res.json();
      if (!res.ok) return setState({ data: null, error: body.error ?? "something went wrong", status: res.status });
      cache.set(url, body);
      setState({ data: body, error: null, status: 200 });
    })().catch(() => {
      if (!abort.signal.aborted) setState({ data: null, error: "could not reach the server", status: 0 });
    });
    return () => abort.abort();
  }, [url, attempt]);
  return { ...state, retry: () => setAttempt((n) => n + 1) };
}
