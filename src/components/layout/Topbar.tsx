import { useAuth } from "@/auth/useAuth";
import { Button } from "@/components/ui/Button";
import { ROLE_LABEL } from "@/lib/roles";

export function Topbar({ title, subtitle }: { title: string; subtitle?: string }) {
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-border bg-background/85 px-4 py-4 backdrop-blur-xl sm:px-6">
      <div className="min-w-0">
        <h1 className="font-display truncate text-xl font-bold tracking-[-0.03em]">{title}</h1>
        {subtitle ? (
          <p className="mt-0.5 truncate text-[14px] text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <div className="hidden text-right sm:block">
          <p className="text-[14px] font-semibold tracking-[-0.01em]">{user?.name}</p>
          <p className="text-[12px] text-muted-foreground">{user ? ROLE_LABEL[user.role] : ""}</p>
        </div>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-[14px] font-semibold text-secondary-foreground">
          {user?.name?.charAt(0) ?? "?"}
        </span>
        <Button variant="outline" size="sm" onClick={logout}>
          Sign out
        </Button>
      </div>
    </header>
  );
}
