export function LoadingState({ rows = 4, label }: { rows?: number; label?: string }) {
  return (
    <div className="space-y-3" role="status" aria-busy="true">
      {label ? <p className="text-sm text-muted-foreground">{label}</p> : null}
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 animate-pulse rounded-2xl bg-muted" />
      ))}
    </div>
  );
}
