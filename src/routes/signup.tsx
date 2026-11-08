import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";

import { useAuth } from "@/auth/useAuth";
import { AuthCard, FormError } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/Button";
import { Field, Input, PasswordInput } from "@/components/ui/Input";
import { landingFor, validateNextSearch } from "@/lib/redirect";

export const Route = createFileRoute("/signup")({
  validateSearch: validateNextSearch,
  head: () => ({
    meta: [
      { title: "Create an account | AquaTrack" },
      {
        name: "description",
        content: "Create a free AquaTrack account to order water refills for delivery.",
      },
      { property: "og:title", content: "Create an account | AquaTrack" },
      {
        property: "og:description",
        content: "Order refills for delivery and track them to your door.",
      },
    ],
  }),
  component: SignupPage,
});

const MIN_PASSWORD_LENGTH = 8;
const MAX_ADDRESS_LENGTH = 300;

type Form = { name: string; email: string; phone: string; address: string; password: string };
type Problem = { field: keyof Form; message: string };

/** Mirrors the API's rules so most mistakes are caught before a round trip. */
function findProblem(form: Form): Problem | null {
  if (!form.name.trim()) return { field: "name", message: "Enter your full name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
    return { field: "email", message: "Enter a valid email address." };
  }
  const digits = form.phone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 13) {
    return { field: "phone", message: "Enter a mobile number, e.g. 0917 555 0104." };
  }
  if (form.address.trim().length > MAX_ADDRESS_LENGTH) {
    return { field: "address", message: "That address is too long." };
  }
  if (form.password.length < MIN_PASSWORD_LENGTH) {
    return { field: "password", message: `Use at least ${MIN_PASSWORD_LENGTH} characters.` };
  }
  return null;
}

function SignupPage() {
  const { register, loggingIn, error, clearError, user } = useAuth();
  const navigate = useNavigate();
  const { next } = Route.useSearch();
  const [form, setForm] = useState<Form>({
    name: "",
    email: "",
    phone: "",
    address: "",
    password: "",
  });
  const [problem, setProblem] = useState<Problem | null>(null);

  useEffect(() => {
    clearError();
  }, [clearError]);

  // A new account is signed in straight away; send it back to where the visitor was headed.
  useEffect(() => {
    if (user) void navigate({ href: landingFor(user.role, next), replace: true });
  }, [user, next, navigate]);

  const set = (field: keyof Form) => (e: ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (problem?.field === field) setProblem(null);
    if (error) clearError();
  };

  const errorFor = (field: keyof Form) => (problem?.field === field ? problem.message : null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = findProblem(form);
    setProblem(found);
    if (found) return;
    try {
      await register({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        password: form.password,
      });
    } catch {
      /* shown through `error` */
    }
  }

  return (
    <AuthCard
      title="Create your account"
      subtitle="Just a few details and you're ready to order."
      aside={{
        headline: "Clean water, one tap away.",
        blurb:
          "Create an account in under a minute. Order refills, track them to your door, keep every receipt.",
      }}
      footer={
        <p>
          Already have an account?{" "}
          <Link
            to="/login"
            search={next ? { next } : {}}
            className="-my-2.5 inline-block py-2.5 font-semibold text-foreground underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} noValidate className="mt-10 space-y-5">
        <Field label="Full name" error={errorFor("name")}>
          <Input
            autoComplete="name"
            autoFocus
            value={form.name}
            onChange={set("name")}
            aria-invalid={errorFor("name") !== null}
            placeholder="Juan dela Cruz"
          />
        </Field>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field label="Email" error={errorFor("email")}>
            <Input
              type="email"
              autoComplete="email"
              inputMode="email"
              value={form.email}
              onChange={set("email")}
              aria-invalid={errorFor("email") !== null}
              placeholder="you@example.com"
            />
          </Field>
          <Field label="Mobile number" error={errorFor("phone")}>
            <Input
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              value={form.phone}
              onChange={set("phone")}
              aria-invalid={errorFor("phone") !== null}
              placeholder="0917 555 0104"
            />
          </Field>
        </div>

        <Field
          label="Delivery address (optional)"
          hint="Where we'll usually deliver. Your rider calls your mobile number on arrival."
          error={errorFor("address")}
        >
          <Input
            autoComplete="street-address"
            value={form.address}
            onChange={set("address")}
            aria-invalid={errorFor("address") !== null}
            placeholder="House no., street, barangay"
          />
        </Field>

        <Field
          label="Password"
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
          error={errorFor("password")}
        >
          <PasswordInput
            autoComplete="new-password"
            value={form.password}
            onChange={set("password")}
            aria-invalid={errorFor("password") !== null}
            placeholder="Create a password"
          />
        </Field>

        <FormError message={error} />

        <div className="pt-2">
          <Button type="submit" fullWidth size="lg" loading={loggingIn}>
            Create account
          </Button>
        </div>
      </form>
    </AuthCard>
  );
}
