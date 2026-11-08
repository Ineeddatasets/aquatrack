import type { ReactNode } from "react";

import { EmptyState } from "./EmptyState";
import { ErrorState } from "./ErrorState";
import { LoadingState } from "./LoadingState";

export type Column<T> = {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: "left" | "right";
  hideOnMobile?: boolean;
};

/**
 * Responsive table: real table on md+, stacked cards on phones.
 * Handles loading / error / empty in one place.
 */
export function DataTable<T>({
  columns,
  rows,
  loading,
  error,
  onRetry,
  emptyTitle = "Nothing here yet",
  emptyDescription,
  rowKey,
  onRowClick,
}: {
  columns: Column<T>[];
  rows: T[] | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  rowKey: (row: T) => string;
  /** Opens a row. Clicks on controls inside it (buttons, menus, links) still do their own thing. */
  onRowClick?: (row: T) => void;
}) {
  const clickRow = (row: T) => (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, a, select, input, textarea, label")) return;
    onRowClick?.(row);
  };
  if (loading) return <LoadingState rows={5} />;
  if (error) return <ErrorState message={error} {...(onRetry ? { onRetry } : {})} />;
  if (!rows || rows.length === 0)
    return (
      <EmptyState
        title={emptyTitle}
        {...(emptyDescription ? { description: emptyDescription } : {})}
      />
    );

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              {columns.map((c) => (
                <th
                  key={c.key}
                  className={`px-3 pb-3 text-[13px] font-medium ${c.align === "right" ? "text-right" : ""}`}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? clickRow(row) : undefined}
                className={`border-b border-border/60 transition-colors last:border-0 ${onRowClick ? "cursor-pointer hover:bg-surface" : ""}`}
              >
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={`px-3 py-3.5 align-middle ${c.align === "right" ? "text-right" : ""}`}
                  >
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-2.5 md:hidden">
        {rows.map((row) => (
          <li
            key={rowKey(row)}
            onClick={onRowClick ? clickRow(row) : undefined}
            className={`rounded-2xl border border-border bg-card p-4 ${onRowClick ? "cursor-pointer transition-colors hover:bg-surface" : ""}`}
          >
            {columns
              .filter((c) => !c.hideOnMobile)
              .map((c) => (
                <div key={c.key} className="flex items-center justify-between gap-3 py-1">
                  <span className="text-[14px] text-muted-foreground">{c.header}</span>
                  <span className="text-right text-sm font-medium">{c.render(row)}</span>
                </div>
              ))}
          </li>
        ))}
      </ul>
    </>
  );
}
