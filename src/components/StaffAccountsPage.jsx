import { useMemo, useState } from "react";
import { ShieldCheck, UserPlus } from "lucide-react";
import { useAdmin } from "@/lib/admin-store";
import {
  AdminCard,
  AdminPageHeader,
  SearchField,
  StatusBadge,
  TableShell,
  td,
  th,
} from "@/components/AdminUI";
import { Button } from "@/components/ui/button";
import BirthdayPicker from "@/components/BirthdayPicker";

// FR-06: "Admin creates/deactivates staff accounts." Admin-only — gated in
// AdminShell's nav and again here, since the route itself is reachable by
// URL by any signed-in staff/admin account.
export function StaffAccountsPage() {
  const { admin, staffAccounts, createStaffAccount, toggleStaffActive } = useAdmin();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [birthday, setBirthday] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const visibleAccounts = useMemo(
    () =>
      staffAccounts.filter(
        (account) =>
          (roleFilter === "All" || account.role === roleFilter) &&
          (statusFilter === "All" ||
            (statusFilter === "Active" ? account.isActive : !account.isActive)) &&
          [account.name, account.email].join(" ").toLowerCase().includes(query.toLowerCase()),
      ),
    [staffAccounts, query, roleFilter, statusFilter],
  );

  if (admin?.role !== "admin") {
    return (
      <div>
        <AdminPageHeader
          eyebrow="Operations"
          title="Staff Accounts"
          description="Only an admin account can create or deactivate staff accounts."
        />
        <AdminCard className="p-6 text-sm text-muted-foreground">
          You're signed in as staff, which doesn't include this page. Ask a barangay admin if a new
          account needs to be created or deactivated.
        </AdminCard>
      </div>
    );
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    const data = new FormData(event.currentTarget);
    if (!birthday) {
      setError("Please select a date of birth.");
      return;
    }
    setSubmitting(true);
    const result = await createStaffAccount({
      fullName: String(data.get("fullName")).trim(),
      email: String(data.get("email")).trim(),
      password: String(data.get("password")),
      role: String(data.get("role")),
      address: String(data.get("address")).trim(),
      birthday,
      contact: String(data.get("contact") ?? "").trim(),
    });
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    event.currentTarget.reset();
    setBirthday("");
    setOpen(false);
    setNotice(
      "Account created. The new staff member will confirm their email (same as resident sign-up) before they can sign in.",
    );
  }

  return (
    <div>
      <AdminPageHeader
        eyebrow="Operations"
        title="Staff Accounts"
        description="Create staff/admin accounts for the barangay office, and deactivate ones that no longer need access."
        action={
          <Button onClick={() => setOpen((value) => !value)}>
            <UserPlus className="h-4 w-4" />
            New staff account
          </Button>
        }
      />
      {notice && (
        <p
          role="status"
          className="mb-5 rounded-md border border-success/30 bg-success/10 px-4 py-3 text-sm text-success"
        >
          {notice}
        </p>
      )}
      {error && !open && (
        <p
          role="alert"
          className="mb-5 rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {open && (
        <AdminCard className="mb-6 p-5">
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              Full name<span className="ml-0.5 text-destructive">*</span>
              <input
                name="fullName"
                required
                className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
              />
            </label>
            <label className="text-sm font-semibold">
              Role
              <select
                name="role"
                className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
              >
                <option value="staff">Staff</option>
                <option value="admin">Admin</option>
              </select>
            </label>
            <label className="text-sm font-semibold">
              Email<span className="ml-0.5 text-destructive">*</span>
              <input
                type="email"
                name="email"
                required
                className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
              />
            </label>
            <label className="text-sm font-semibold">
              Temporary password<span className="ml-0.5 text-destructive">*</span>
              <input
                type="password"
                name="password"
                required
                minLength={6}
                className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
              />
            </label>
            <label className="text-sm font-semibold">
              Date of birth<span className="ml-0.5 text-destructive">*</span>
              <div className="mt-2">
                <BirthdayPicker value={birthday} onChange={setBirthday} />
              </div>
            </label>
            <label className="text-sm font-semibold">
              Contact number
              <input
                name="contact"
                className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
              />
            </label>
            <label className="text-sm font-semibold sm:col-span-2">
              Address<span className="ml-0.5 text-destructive">*</span>
              <input
                name="address"
                required
                className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
              />
            </label>
            {error && <p className="text-sm text-destructive sm:col-span-2">{error}</p>}
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" disabled={submitting}>
                {submitting ? "Creating…" : "Create account"}
              </Button>
              <Button variant="outline" type="button" onClick={() => setOpen(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </AdminCard>
      )}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchField value={query} onChange={setQuery} placeholder="Search name, email" />
        <select
          aria-label="Role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="h-11 rounded-md border border-input bg-background px-3 text-sm capitalize"
        >
          <option value="All">All roles</option>
          <option value="staff">Staff</option>
          <option value="admin">Admin</option>
        </select>
        <select
          aria-label="Status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-11 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="All">All statuses</option>
          <option value="Active">Active</option>
          <option value="Deactivated">Deactivated</option>
        </select>
      </div>
      <AdminCard>
        <TableShell>
          <thead>
            <tr>
              <th className={th}>Name</th>
              <th className={th}>Email</th>
              <th className={th}>Role</th>
              <th className={th}>Status</th>
              <th className={`${th} text-right`}>Action</th>
            </tr>
          </thead>
          <tbody>
            {visibleAccounts.map((account) => (
              <tr key={account.id} className="transition hover:bg-muted/60">
                <td className={td}>
                  <span className="font-medium">{account.name}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Since {account.createdAt}
                  </span>
                </td>
                <td className={`${td} whitespace-nowrap`}>{account.email}</td>
                <td className={`${td} whitespace-nowrap capitalize`}>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                    {account.role}
                  </span>
                </td>
                <td className={`${td} whitespace-nowrap`}>
                  <StatusBadge status={account.isActive ? "Active" : "Deactivated"} />
                </td>
                <td className={`${td} whitespace-nowrap text-right`}>
                  <Button
                    size="sm"
                    variant={account.isActive ? "outline" : "secondary"}
                    disabled={account.id === admin.id}
                    title={
                      account.id === admin.id
                        ? "You can't deactivate the account you're signed in with"
                        : undefined
                    }
                    onClick={async () => {
                      setError("");
                      const result = await toggleStaffActive(account.id, !account.isActive);
                      if (!result?.ok) {
                        setError(
                          result?.error ?? "Could not update this account. Please try again.",
                        );
                      }
                    }}
                  >
                    {account.isActive ? "Deactivate" : "Reactivate"}
                  </Button>
                </td>
              </tr>
            ))}
            {visibleAccounts.length === 0 && (
              <tr>
                <td className={td} colSpan={5}>
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    {staffAccounts.length === 0
                      ? "No staff accounts yet."
                      : "No staff accounts match this filter."}
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </TableShell>
      </AdminCard>
    </div>
  );
}
