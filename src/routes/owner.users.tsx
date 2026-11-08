import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Field, Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Toast } from "@/components/ui/Toast";
import { useApiQuery } from "@/hooks/useApiQuery";
import { useMutation } from "@/hooks/useMutation";
import { ROLES, ROLE_LABEL, type Role } from "@/lib/roles";
import { usersApi } from "@/services/usersApi";
import type { User } from "@/services/types";

export const Route = createFileRoute("/owner/users")({
  head: () => ({
    meta: [
      { title: "Users & roles | AquaTrack" },
      { name: "description", content: "Manage staff accounts and role-based access to AquaTrack." },
      { property: "og:title", content: "Users & roles | AquaTrack" },
      { property: "og:description", content: "Owner, cashier, rider, and customer accounts." },
    ],
  }),
  component: OwnerUsersPage,
});

const BLANK_FORM = { name: "", email: "", phone: "", role: "cashier", password: "" };

type Notice = { message: string; tone: "success" | "error" };

function OwnerUsersPage() {
  const users = useApiQuery(() => usersApi.list(), [], { live: true });
  const create = useMutation(usersApi.create);
  const update = useMutation(usersApi.update);
  const remove = useMutation(usersApi.remove);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<User | null>(null);
  const [toast, setToast] = useState<Notice | null>(null);
  // ASSUMPTION: POST /api/users accepts a temporary password chosen by the owner.
  const [form, setForm] = useState({ ...BLANK_FORM });

  /**
   * Runs an account change and reports what actually happened. The API refuses
   * some of these (the last active owner, or owners changing their own role),
   * and the refetch afterwards puts the row back in step with the server.
   */
  async function apply(action: () => Promise<unknown>, success: string, fallback: string) {
    try {
      await action();
      setToast({ message: success, tone: "success" });
      return true;
    } catch (err) {
      setToast({ message: err instanceof Error ? err.message : fallback, tone: "error" });
      return false;
    } finally {
      void users.refetch();
    }
  }

  const columns: Column<User>[] = [
    { key: "name", header: "Name", render: (u) => <span className="font-medium">{u.name}</span> },
    { key: "email", header: "Email", render: (u) => u.email },
    {
      key: "role",
      header: "Role",
      render: (u) => (
        <Select
          aria-label={`Role for ${u.name}`}
          value={u.role}
          className="max-w-[12rem]"
          disabled={update.pending}
          onChange={(e) =>
            void apply(
              () => update.mutateOrThrow(u.id, { role: e.target.value as Role }),
              "Role updated",
              "Couldn't change that role.",
            )
          }
        >
          {Object.values(ROLES).map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </Select>
      ),
    },
    {
      key: "status",
      header: "Status",
      align: "right",
      render: (u) => (
        <StatusBadge status={u.active ? "ok" : "failed"} label={u.active ? "Active" : "Disabled"} />
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (u) => (
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={update.pending}
            onClick={() =>
              void apply(
                () => update.mutateOrThrow(u.id, { active: !u.active }),
                u.active ? "User disabled" : "User enabled",
                u.active ? "Couldn't disable that account." : "Couldn't enable that account.",
              )
            }
          >
            {u.active ? "Disable" : "Enable"}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setRemoving(u)}>
            Remove
          </Button>
        </div>
      ),
    },
  ];

  return (
    <AppShell role={ROLES.OWNER} title="Users & roles" subtitle="Who can access what">
      <Card>
        <CardHeader
          title="Accounts"
          subtitle="Roles gate every screen in AquaTrack"
          action={
            <Button
              onClick={() => {
                setForm({ ...BLANK_FORM });
                setCreating(true);
              }}
            >
              New user
            </Button>
          }
        />
        <CardBody>
          <DataTable
            columns={columns}
            rows={users.data}
            loading={users.loading}
            error={users.error}
            onRetry={users.refetch}
            rowKey={(u) => u.id}
            emptyTitle="No users yet"
            emptyDescription="Add your cashier and riders to get started."
          />
        </CardBody>
      </Card>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="New user"
        description="They can sign in with this email and temporary password."
        footer={
          <>
            <Button variant="outline" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button
              loading={create.pending}
              onClick={async () => {
                const saved = await create.mutate(form as Partial<User> & { password: string });
                if (saved) {
                  setCreating(false);
                  setForm({ ...BLANK_FORM });
                  setToast({ message: `${saved.name} added`, tone: "success" });
                  void users.refetch();
                }
              }}
            >
              Create user
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Full name">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Email">
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </Field>
          <Field label="Phone">
            <Input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </Field>
          <Field label="Role">
            <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {Object.values(ROLES).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Temporary password">
            <Input
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </Field>
          {create.error ? <p className="text-xs text-destructive">{create.error}</p> : null}
        </div>
      </Modal>

      <ConfirmDialog
        open={removing !== null}
        title="Remove user"
        message={`${removing?.name ?? "This user"} will lose access to AquaTrack.`}
        confirmLabel="Remove"
        destructive
        pending={remove.pending}
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          if (!removing) return;
          const ok = await apply(
            () => remove.mutateOrThrow(removing.id),
            "User removed",
            "Couldn't remove that account.",
          );
          if (ok) setRemoving(null);
        }}
      />

      {toast ? (
        <Toast message={toast.message} tone={toast.tone} onDismiss={() => setToast(null)} />
      ) : null}
    </AppShell>
  );
}
