export function Spinner({ label, className = "" }: { label?: string; className?: string }) {
  return (
    <div className={`flex flex-col items-center gap-3 ${className}`}>
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-foreground" />
      {label ? <span className="text-[14px] text-muted-foreground">{label}</span> : null}
    </div>
  );
}
