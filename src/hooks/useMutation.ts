import { useCallback, useState } from "react";

/** Minimal mutation helper: pending + error state around an api service call. */
export function useMutation<TArgs extends unknown[], TResult>(
  fn: (...args: TArgs) => Promise<TResult>,
) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mutate = useCallback(
    async (...args: TArgs): Promise<TResult | null> => {
      setPending(true);
      setError(null);
      try {
        return await fn(...args);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Action failed.");
        return null;
      } finally {
        setPending(false);
      }
    },
    [fn],
  );

  /**
   * Same call, but the failure reaches the caller. Use this when the screen has
   * to react to *why* it failed: `error` from this hook is last render's value,
   * so it can't be read straight after awaiting `mutate`.
   */
  const mutateOrThrow = useCallback(
    async (...args: TArgs): Promise<TResult> => {
      setPending(true);
      setError(null);
      try {
        return await fn(...args);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Action failed.");
        throw err;
      } finally {
        setPending(false);
      }
    },
    [fn],
  );

  return { mutate, mutateOrThrow, pending, error, reset: () => setError(null) };
}
