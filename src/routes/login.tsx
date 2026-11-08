import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";

import { useAuth } from "@/auth/useAuth";
import { AuthCard, FormError } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/Button";
import { Field, Input, PasswordInput } from "@/components/ui/Input";
import { landingFor, validateNextSearch } from "@/lib/redirect";

export const Route = createFileRoute("/login")({
  validateSearch: validateNextSearch,
  head: () => ({
    meta: [
      { title: "Sign in | AquaTrack" },
      {
        name: "description",
        content: "Sign in to AquaTrack to manage sales, stock, and deliveries.",
      },
      { property: "og:title", content: "Sign in | AquaTrack" },
      { property: "og:description", content: "Staff and customer sign-in for AquaTrack." },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const { login, loggingIn, error, clearError, user } = useAuth();
  const navigate = useNavigate();
  const { next } = Route.useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Start clean: an error from an earlier attempt or another page shouldn't linger.
  useEffect(() => {
    clearError();
  }, [clearError]);

  // Once signed in, return to where the visitor was headed, if their role can open it.
  useEffect(() => {
    if (user) void navigate({ href: landingFor(user.role, next), replace: true });
  }, [user, next, navigate]);

  const edit = (setter: (value: string) => void) => (e: ChangeEvent<HTMLInputElement>) => {
    setter(e.target.value);
    if (error) clearError();
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await login(email.trim(), password);
    } catch {
      /* shown through `error` */
    }
  }

  return (
    <AuthCard
      title="Sign in"
      subtitle="Welcome back. Enter your email and password to continue."
      aside={{
        headline: "Good to see you again.",
        blurb: "Sign in to order refills, follow your delivery, and pick up where you left off.",
      }}
      footer={
        <>
          <p>
            New to AquaTrack?{" "}
            <Link
              to="/signup"
              search={next ? { next } : {}}
              className="-my-2.5 inline-block py-2.5 font-semibold text-foreground underline-offset-4 hover:underline"
            >
              Create an account
            </Link>
          </p>
          <p className="text-[13px] text-subtle-foreground">
            Staff accounts are created by the station owner.
          </p>
        </>
      }
    >
      <form onSubmit={onSubmit} className="mt-10 space-y-5">
        <Field label="Email">
          <Input
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            autoFocus
            value={email}
            onChange={edit(setEmail)}
            placeholder="you@example.com"
          />
        </Field>
        <Field label="Password">
          <PasswordInput
            autoComplete="current-password"
            required
            value={password}
            onChange={edit(setPassword)}
            placeholder="Your password"
          />
        </Field>

        <FormError message={error} />

        <div className="pt-2">
          <Button type="submit" fullWidth size="lg" loading={loggingIn}>
            Sign in
          </Button>
        </div>
      </form>
    </AuthCard>
  );
}
