import { Field, Input } from "@/components/ui/Input";

export function DateRangeFilter({
  from,
  to,
  onFrom,
  onTo,
}: {
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
}) {
  return (
    <div className="grid max-w-md grid-cols-2 gap-3">
      <Field label="From">
        <Input type="date" value={from} onChange={(e) => onFrom(e.target.value)} />
      </Field>
      <Field label="To">
        <Input type="date" value={to} onChange={(e) => onTo(e.target.value)} />
      </Field>
    </div>
  );
}
