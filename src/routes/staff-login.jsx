import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import logo from "@/assets/barangay-logo.png";
import { useApp } from "@/lib/barangay-store";
import { Button, Card, Field, Input } from "@/components/ui-kit";

// Deliberately a separate page/form from the resident sign-in on "/", per
// Jasmin: staff/admin "shouldn't be supposed to login/signup/register to
// the same page/form with residents" and this page "shouldn't be visible
// to the public like the residents login." It isn't in any public nav
// (not on "/", not in ResidentShell, not in PublicShell) — staff/admin
// reach it only by knowing the URL directly. There's still one shared
// `profiles` table and one Supabase Auth session underneath (see
// admin-store.jsx: `admin` is just `user` when its role is staff/admin) —
// this route only separates the page people type credentials into, which
// is what was actually asked for. There's also no separate signup/register
// here: FR-06 already covers staff/admin account creation (admin-only,
// via /admin/staff-accounts) — nobody self-registers as staff/admin.
export const Route = createFileRoute("/staff-login")({
  head: () => ({
    meta: [
      { title: "Staff Sign In — E-Barangay 902" },
      { name: "description", content: "Barangay 902 staff and administrator sign-in." },
      // Kept out of the public announcements/register nav and out of
      // search-engine indexing — this is a staff-only entry point, not a
      // secret, but there's no reason to advertise it either.
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: StaffLogin,
});

function StaffLogin() {
  const navigate = useNavigate();
  const { login, logout } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (!email.trim() || !password.trim()) {
      setError("Please enter your email address and password.");
      return;
    }
    setSubmitting(true);
    const result = await login(email, password);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? "Incorrect email address or password. Please try again.");
      return;
    }
    // Mirror of the resident-only gate on "/": a resident account typed in
    // here is signed back out, not routed through.
    if (result.role !== "staff" && result.role !== "admin") {
      await logout();
      setError("This sign-in is for barangay staff and administrators only.");
      return;
    }
    navigate({ to: "/admin" });
  }

  return (
    <div className="min-h-screen bg-muted/40">
      <header className="border-b border-border bg-primary">
        <div className="mx-auto flex max-w-md items-center gap-3 px-4 py-4 sm:px-6">
          <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white">
            <img src={logo} alt="Barangay 902 logo" className="h-8 w-8 object-contain" />
          </span>
          <div>
            <p className="text-base font-bold text-primary-foreground">E-Barangay 902</p>
            <p className="text-xs text-primary-foreground/70">Staff &amp; Admin Portal</p>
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
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Staff sign in</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              For barangay staff and administrators only. Resident sign-in is on the main site.
            </p>
          </div>
        </div>

        <Card className="p-5 sm:p-6">
          <form onSubmit={submit} className="space-y-4">
            <Field label="Email" required>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoFocus
              />
            </Field>
            <Field label="Password" required>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </Card>

        <p className="mt-5 text-center text-xs text-muted-foreground">
          Staff and admin accounts are created by the barangay administrator — there is no
          self-registration here.
        </p>
      </main>
    </div>
  );
}
