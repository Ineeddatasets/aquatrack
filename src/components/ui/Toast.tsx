import { useEffect } from "react";

/** Lightweight inline toast; render conditionally from a page. */
export function Toast({
  message,
  tone = "success",
  onDismiss,
}: {
  message: string;
  tone?: "success" | "error";
  onDismiss: () => void;
}) {
  useEffect(() => {
    const t = setTimeout(onDismiss, 3200);
    return () => clearTimeout(t);
  }, [onDismiss, message]);

  return (
    <div
      role="status"
      className={`animate-enter fixed inset-x-4 bottom-20 z-50 rounded-full px-5 py-3.5 text-sm font-semibold shadow-pop sm:inset-x-auto sm:right-6 sm:bottom-6 sm:max-w-sm ${
        tone === "success"
          ? "bg-secondary text-secondary-foreground"
          : "bg-destructive text-destructive-foreground"
      }`}
    >
      {message}
    </div>
  );
}
