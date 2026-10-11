import { useMemo, useState } from "react";
import { FilePlus2 } from "lucide-react";
import { useAdmin, peso } from "@/lib/admin-store";
import { AdminCard, AdminPageHeader, SearchField, TableShell, td, th } from "@/components/AdminUI";
import { Button } from "@/components/ui/button";

// FR-07: "The administrator shall allow... defining document types...
// including required proofs, validity period, and fee." Admin-only — same
// gate as Staff Accounts (admin-store.jsx only fetches/writes document_types
// for admin.role === "admin"); the route itself is reachable by URL by any
// signed-in staff/admin account, so this re-checks role same as that page.
const emptyForm = {
  name: "",
  requiredProofs: "",
  validityDays: "",
  fee: "",
  minimumResidencyMonths: "",
};

function TypeForm({ initial, submitLabel, onCancel, onSubmit }) {
  const [form, setForm] = useState(initial ?? emptyForm);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function set(field) {
    return (event) => setForm((f) => ({ ...f, [field]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    if (!form.name.trim() || !form.requiredProofs.trim() || !form.validityDays) {
      setError("Name, required proofs, and validity period are required.");
      return;
    }
    setSubmitting(true);
    const result = await onSubmit(form);
    setSubmitting(false);
    if (!result.ok) setError(result.error);
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-semibold sm:col-span-2">
        Document type name<span className="ml-0.5 text-destructive">*</span>
        <input
          value={form.name}
          onChange={set("name")}
          required
          placeholder="e.g. Certificate of Residency"
          className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
        />
      </label>
      <label className="text-sm font-semibold sm:col-span-2">
        Required proofs<span className="ml-0.5 text-destructive">*</span>
        <input
          value={form.requiredProofs}
          onChange={set("requiredProofs")}
          required
          placeholder="e.g. Valid ID, Proof of Billing"
          className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
        />
      </label>
      <label className="text-sm font-semibold">
        Validity period (days)<span className="ml-0.5 text-destructive">*</span>
        <input
          type="number"
          min="1"
          value={form.validityDays}
          onChange={set("validityDays")}
          required
          className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
        />
      </label>
      <label className="text-sm font-semibold">
        Fee (₱, 0 for no fee)
        <input
          type="number"
          min="0"
          step="0.01"
          value={form.fee}
          onChange={set("fee")}
          className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
        />
      </label>
      <label className="text-sm font-semibold sm:col-span-2">
        Minimum residency (months, optional)
        <input
          type="number"
          min="0"
          value={form.minimumResidencyMonths}
          onChange={set("minimumResidencyMonths")}
          className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
        />
      </label>
      {error && <p className="text-sm text-destructive sm:col-span-2">{error}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : submitLabel}
        </Button>
        <Button variant="outline" type="button" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function DocumentTypesPage() {
  const { admin, documentTypes, createDocumentType, updateDocumentType } = useAdmin();
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [query, setQuery] = useState("");
  const visibleTypes = useMemo(
    () =>
      documentTypes.filter((type) =>
        [type.name, type.requiredProofs].join(" ").toLowerCase().includes(query.toLowerCase()),
      ),
    [documentTypes, query],
  );

  if (admin?.role !== "admin") {
    return (
      <div>
        <AdminPageHeader
          eyebrow="Operations"
          title="Document Types"
          description="Only an admin account can define document types."
        />
        <AdminCard className="p-6 text-sm text-muted-foreground">
          You're signed in as staff, which doesn't include this page. Ask a barangay admin if a
          document type needs to be added or changed.
        </AdminCard>
      </div>
    );
  }

  return (
    <div>
      <AdminPageHeader
        eyebrow="Operations"
        title="Document Types"
        description="Define the documents residents can request: required proofs, validity period, and fee."
        action={
          <Button
            onClick={() => {
              setEditingId(null);
              setCreating((v) => !v);
            }}
          >
            <FilePlus2 className="h-4 w-4" />
            New document type
          </Button>
        }
      />
      {creating && (
        <AdminCard className="mb-6 p-5">
          <TypeForm
            submitLabel="Create document type"
            onCancel={() => setCreating(false)}
            onSubmit={async (form) => {
              const result = await createDocumentType(form);
              if (result.ok) setCreating(false);
              return result;
            }}
          />
        </AdminCard>
      )}
      <div className="mb-4">
        <SearchField value={query} onChange={setQuery} placeholder="Search document types" />
      </div>
      <AdminCard>
        <TableShell>
          <thead>
            <tr>
              <th className={th}>Name</th>
              <th className={th}>Required proofs</th>
              <th className={th}>Validity</th>
              <th className={th}>Fee</th>
              <th className={th}>Min. residency</th>
              <th className={`${th} text-right`}>Action</th>
            </tr>
          </thead>
          <tbody>
            {visibleTypes.map((type) =>
              editingId === type.id ? (
                <tr key={type.id}>
                  <td className={td} colSpan={6}>
                    <TypeForm
                      initial={{
                        name: type.name,
                        requiredProofs: type.requiredProofs,
                        validityDays: String(type.validityDays ?? ""),
                        fee: String(type.fee ?? ""),
                        minimumResidencyMonths: String(type.minimumResidencyMonths ?? ""),
                      }}
                      submitLabel="Save changes"
                      onCancel={() => setEditingId(null)}
                      onSubmit={async (form) => {
                        const result = await updateDocumentType(type.id, form);
                        if (result.ok) setEditingId(null);
                        return result;
                      }}
                    />
                  </td>
                </tr>
              ) : (
                <tr key={type.id} className="transition hover:bg-muted/60">
                  <td className={td}>
                    <span className="font-medium">{type.name}</span>
                  </td>
                  <td className={td}>{type.requiredProofs}</td>
                  <td className={`${td} whitespace-nowrap`}>{type.validityDays} days</td>
                  <td className={`${td} whitespace-nowrap`}>{peso(type.fee)}</td>
                  <td className={`${td} whitespace-nowrap`}>
                    {type.minimumResidencyMonths ? `${type.minimumResidencyMonths} mo.` : "—"}
                  </td>
                  <td className={`${td} whitespace-nowrap text-right`}>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setCreating(false);
                        setEditingId(type.id);
                      }}
                    >
                      Edit
                    </Button>
                  </td>
                </tr>
              ),
            )}
            {visibleTypes.length === 0 && (
              <tr>
                <td className={td} colSpan={6}>
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    {documentTypes.length === 0
                      ? "No document types yet."
                      : "No document types match this search."}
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
