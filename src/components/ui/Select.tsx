import type { SelectHTMLAttributes } from "react";

export function Select({
  className = "",
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...rest}
      className={`h-11 w-full rounded-lg border border-input bg-card px-3.5 text-base text-foreground sm:text-sm transition-colors hover:border-border-strong focus:border-primary focus:ring-3 focus:ring-ring/20 focus:outline-none ${className}`}
    >
      {children}
    </select>
  );
}
