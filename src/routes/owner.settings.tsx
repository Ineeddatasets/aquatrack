import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";

import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { ErrorState } from "@/components/ui/ErrorState";
import { Field, Input } from "@/components/ui/Input";
import { LoadingState } from "@/components/ui/LoadingState";
import { Toast } from "@/components/ui/Toast";
import { useApiQuery } from "@/hooks/useApiQuery";
import { useMutation } from "@/hooks/useMutation";
import { ROLES } from "@/lib/roles";
import { stationApi } from "@/services/stationApi";
import type { StationContact } from "@/services/types";

export const Route = createFileRoute("/owner/settings")({
  head: () => ({
    meta: [
      { title: "Settings | AquaTrack" },
      { name: "description", content: "Station contact details shown to customers." },
      { property: "og:title", content: "Settings | AquaTrack" },
      { property: "og:description", content: "Manage the station's public contact details." },
    ],
  }),
  component: OwnerSettingsPage,
});

const EMPTY: StationContact = { phone: "", email: "", address: "", hours: "" };
const FIELDS = Object.keys(EMPTY) as (keyof StationContact)[];

function OwnerSettingsPage() {
  const station = useApiQuery(() => stationApi.get());
  const save = useMutation(stationApi.update);
  const [form, setForm] = useState<StationContact>(EMPTY);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (station.data) setForm(station.data);
  }, [station.data]);

  const set = (field: keyof StationContact) => (e: ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const saved = station.data;
  const dirty = saved ? FIELDS.some((field) => form[field].trim() !== saved[field]) : false;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const result = await save.mutate({
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      hours: form.hours.trim(),
    });
    if (result) {
      setToast("Contact details saved");
      void station.refetch();
    }
  }

  return (
    <AppShell role={ROLES.OWNER} title="Settings" subtitle="Station details">
      <div className="max-w-3xl">
        <Card>
          <CardHeader
            title="Station contact details"
            subtitle="Shown to customers in the Contact column of the store footer. Leave a field empty to hide it."
          />
          <CardBody>
            {station.loading ? (
              <LoadingState rows={4} />
            ) : station.error ? (
              <ErrorState message={station.error} onRetry={station.refetch} />
            ) : (
              <form onSubmit={onSubmit} noValidate className="space-y-5">
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <Field label="Phone number" hint="Customers can tap it to call the station.">
                    <Input
                      type="tel"
                      inputMode="tel"
                      value={form.phone}
                      onChange={set("phone")}
                      placeholder="0917 555 0104"
                    />
                  </Field>
                  <Field label="Email" hint="Customers can tap it to send a message.">
                    <Input
                      type="email"
                      inputMode="email"
                      value={form.email}
                      onChange={set("email")}
                      placeholder="station@example.com"
                    />
                  </Field>
                </div>
                <Field label="Address">
                  <Input
                    value={form.address}
                    onChange={set("address")}
                    placeholder="Street, barangay, city"
                  />
                </Field>
                <Field label="Opening hours">
                  <Input
                    value={form.hours}
                    onChange={set("hours")}
                    placeholder="Mon to Sat, 7:00 AM to 7:00 PM"
                  />
                </Field>

                {save.error ? (
                  <p
                    role="alert"
                    className="rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-3 text-[14px] font-medium text-destructive"
                  >
                    {save.error}
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-5">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={!dirty || save.pending}
                    onClick={() => {
                      if (saved) setForm(saved);
                    }}
                  >
                    Discard changes
                  </Button>
                  <Button type="submit" loading={save.pending} disabled={!dirty}>
                    Save changes
                  </Button>
                </div>
              </form>
            )}
          </CardBody>
        </Card>
      </div>
      {toast ? <Toast message={toast} onDismiss={() => setToast(null)} /> : null}
    </AppShell>
  );
}
