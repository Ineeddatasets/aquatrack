import { useCallback, useEffect, useRef, useState } from "react";

import { isRealtimeConnected, subscribeToChanges } from "@/services/realtime";

/** How often a `live` query polls when instant updates aren't connected. */
export const LIVE_REFRESH_MS = 15_000;

/** While instant updates flow, polling only runs this rarely, as a safety net. */
const SAFETY_NET_MS = 60_000;

/** Change notices arriving this close together cause one refresh, not several. */
const CHANGE_DEBOUNCE_MS = 150;

/** A refresh triggered by focus within this window of the last one is skipped. */
const FOCUS_THROTTLE_MS = 2_000;

type Options = {
  /**
   * Keep this data current while the page is open, so changes made by another
   * role (a rider marking a stop delivered, a customer placing an order) show up
   * without a reload: instantly when the server announces a change, and by
   * polling every LIVE_REFRESH_MS if instant updates aren't connected.
   */
  live?: boolean;
};

/**
 * Loading / error / data triad for any api service call.
 *
 * Every query also refreshes quietly when the tab comes back into view, and
 * `live` queries refresh on every announced change. Quiet refreshes keep what's
 * on screen, never flash a loading state, and stay silent if the network blips.
 */
export function useApiQuery<T>(
  fetcher: () => Promise<T>,
  deps: unknown[] = [],
  options: Options = {},
) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  // Each full load gets an id; responses from superseded requests are dropped.
  const requestId = useRef(0);
  const lastRefresh = useRef(0);

  const run = useCallback(async () => {
    const id = ++requestId.current;
    lastRefresh.current = Date.now();
    setLoading(true);
    setError(null);
    try {
      const result = await fetcherRef.current();
      if (id === requestId.current) setData(result);
    } catch (err) {
      if (id === requestId.current) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  const refreshQuietly = useCallback(async () => {
    const id = requestId.current;
    lastRefresh.current = Date.now();
    try {
      const result = await fetcherRef.current();
      // A full load that started meanwhile has the newer answer.
      if (id === requestId.current) {
        setData(result);
        setError(null);
      }
    } catch {
      /* Keep the last good data; the next refresh tries again. */
    }
  }, []);

  useEffect(() => {
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const live = options.live ?? false;
  // A change announced while the tab was hidden; refresh as soon as it's back.
  const stale = useRef(false);
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (!stale.current && Date.now() - lastRefresh.current < FOCUS_THROTTLE_MS) return;
      stale.current = false;
      void refreshQuietly();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);

    let changeTimer: number | undefined;
    const unsubscribe = live
      ? subscribeToChanges(() => {
          if (document.visibilityState !== "visible") {
            stale.current = true;
            return;
          }
          window.clearTimeout(changeTimer);
          changeTimer = window.setTimeout(() => void refreshQuietly(), CHANGE_DEBOUNCE_MS);
        })
      : undefined;

    const timer = live
      ? window.setInterval(() => {
          if (document.visibilityState !== "visible") return;
          const sinceLast = Date.now() - lastRefresh.current;
          if (isRealtimeConnected() && sinceLast < SAFETY_NET_MS) return;
          void refreshQuietly();
        }, LIVE_REFRESH_MS)
      : undefined;

    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      unsubscribe?.();
      window.clearTimeout(changeTimer);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [live, refreshQuietly]);

  return { data, loading, error, refetch: run, setData };
}
