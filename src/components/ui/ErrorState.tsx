import { Button } from "./Button";

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl border border-destructive/25 bg-destructive/5 px-5 py-7 text-center">
      <h3 className="font-display text-[16px] font-semibold tracking-[-0.02em] text-destructive">
        Couldn't load this
      </h3>
      <p className="mx-auto mt-1.5 max-w-md text-[14px] text-muted-foreground">{message}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}
