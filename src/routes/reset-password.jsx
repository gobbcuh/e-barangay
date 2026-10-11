import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2, KeyRound } from "lucide-react";
import logo from "@/assets/barangay-logo.png";
import { supabase } from "@/supabaseClient";
import { Button, Card, Field, Input } from "@/components/ui-kit";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Reset Password — E-Barangay 902" },
      { name: "description", content: "Set a new password for your E-Barangay 902 account." },
    ],
  }),
  component: ResetPassword,
});

// FR-24: the other half of requestPasswordReset() in barangay-store.jsx.
// Supabase's reset email links here with a one-time recovery token already
// exchanged for a session by the time this page mounts (handled by its
// detectSessionInUrl default) — this page only needs to call
// supabase.auth.updateUser({ password }) to finish the flow. No custom
// token handling or backend route needed.
function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    // A recovery session is only present if this page was opened from a
    // real reset-password email link — opening /reset-password directly
    // has no session, so the form below is swapped for an explanation.
    supabase.auth.getSession().then(({ data }) => setReady(Boolean(data.session)));
  }, []);

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (updateError) {
      // updateError.message from Supabase Auth is sometimes genuinely
      // useful here (e.g. "the reset link has expired"), but can also be
      // a raw technical string — show the one case residents can actually
      // act on, and a plain fallback otherwise.
      setError(
        updateError.code === "same_password"
          ? "Please choose a different password than your current one."
          : /expired|invalid/i.test(updateError.message)
            ? "This reset link has expired or already been used. Please request a new one."
            : "Something went wrong. Please try again, or request a new reset link.",
      );
      return;
    }
    await supabase.auth.signOut();
    setDone(true);
  }

  return (
    <div className="min-h-screen bg-muted/40">
      <header className="border-b border-border bg-primary">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4 sm:px-6">
          <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white">
            <img src={logo} alt="Barangay 902 logo" className="h-8 w-8 object-contain" />
          </span>
          <div>
            <p className="text-base font-bold text-primary-foreground">E-Barangay 902</p>
            <p className="text-xs text-primary-foreground/70">Zone 100 · District 6 · Maynila</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 py-10 sm:px-6">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-secondary hover:opacity-80"
        >
          <ArrowLeft className="h-4 w-4" /> Back to home
        </Link>

        <div className="mt-5 mb-6 flex items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-foreground">
            <KeyRound className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Set a new password
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Choose a new password for your E-Barangay 902 account.
            </p>
          </div>
        </div>

        <Card className="p-5 sm:p-6">
          {done ? (
            <div className="text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success/15 text-success">
                <CheckCircle2 className="h-7 w-7" />
              </span>
              <p className="mt-4 text-sm font-semibold text-foreground">Password updated.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                You can now sign in with your new password.
              </p>
              <Button className="mt-5" onClick={() => navigate({ to: "/" })}>
                Go to sign in
              </Button>
            </div>
          ) : ready ? (
            <form onSubmit={submit} className="space-y-4">
              <Field label="New password" required>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={6}
                  autoFocus
                />
              </Field>
              <Field label="Confirm new password" required>
                <Input
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  minLength={6}
                />
              </Field>
              {error ? <p className="text-sm text-destructive">{error}</p> : null}
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "Saving…" : "Save new password"}
              </Button>
            </form>
          ) : (
            <p className="text-sm text-muted-foreground">
              This link is invalid or has expired. Go back and request a new password reset link
              from the sign-in page.
            </p>
          )}
        </Card>
      </main>
    </div>
  );
}
