import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { FolderOpen, BellRing, FileDown } from "lucide-react";
import { useApp } from "@/lib/barangay-store";
import { useAdmin } from "@/lib/admin-store";
import { Button, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui-kit";

// FR-19: a request is still cancellable by the resident while staff hasn't
// started acting on it — matches the RLS policy in
// supabase/migrations/20261010_add_fr19_cancel_request.sql.
const CANCELLABLE_STATUSES = ["Submitted", "Under review"];

export const Route = createFileRoute("/my-requests")({
  head: () => ({
    meta: [
      { title: "My Document Requests — E-Barangay 902" },
      {
        name: "description",
        content: "Track your barangay document requests and pickup notifications.",
      },
      { property: "og:title", content: "My Document Requests — E-Barangay 902" },
      {
        property: "og:description",
        content: "Track your barangay document requests and pickup notifications.",
      },
    ],
  }),
  component: MyRequests,
});

function MyRequests() {
  const { requests: raw, user, cancelRequest } = useApp();
  const { documents: adminItems } = useAdmin();
  const [cancellingId, setCancellingId] = useState(null);
  const [error, setError] = useState("");

  async function handleCancel(requestId) {
    setError("");
    setCancellingId(requestId);
    const result = await cancelRequest(requestId);
    setCancellingId(null);
    if (!result.ok) setError(result.error);
  }
  const extra = adminItems.filter(
    (a) => user && a.resident === user.fullName && !raw.some((r) => r.id === a.id),
  );
  const requests = [...raw, ...extra].map((r) => {
    const live = adminItems.find((a) => a.id === r.id);
    return {
      ...r,
      status: live?.status ?? r.status,
      updatedAt: live?.updatedAt,
      // FR-13: certificateUrl is a short-lived signed link; admin-store's
      // `documents` and barangay-store's `requests` each compute it
      // independently off the same `certificates` row, so prefer whichever
      // one actually has it rather than assuming one side is fresher.
      certificateUrl: live?.certificateUrl ?? r.certificateUrl,
    };
  });
  const ready = requests.filter((r) => r.status === "Ready for pickup");

  return (
    <div>
      <PageHeader
        icon={FolderOpen}
        title="My Document Requests"
        subtitle="Monitor the progress of every request."
      />

      {ready.length > 0 ? (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-secondary/30 bg-secondary/10 p-4">
          <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-secondary" />
          <div className="text-sm">
            <p className="font-semibold text-foreground">
              {ready.length} document{ready.length > 1 ? "s are" : " is"} ready for pickup
            </p>
            <p className="mt-1 text-muted-foreground">
              Claim {ready.map((r) => r.id).join(", ")} at the Barangay Hall, Monday to Friday, 8:00
              AM – 5:00 PM. Please bring a valid ID.
            </p>
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="mb-6 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {requests.length === 0 ? (
        <EmptyState
          title="No document requests yet"
          description="Submitted requests and their statuses will be listed here."
          action={
            <Link to="/request-document">
              <Button>Request a Document</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {requests.map((r) => (
            <Card key={r.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-secondary">{r.id}</p>
                  <p className="mt-1 text-base font-bold text-foreground">{r.type}</p>
                  <p className="mt-1 text-sm text-muted-foreground">Purpose: {r.purpose}</p>
                </div>
                <div className="text-right">
                  <StatusBadge status={r.status} />
                  <p className="mt-2 text-xs text-muted-foreground">Requested {r.date}</p>
                  {r.updatedAt ? (
                    <p className="text-xs text-muted-foreground">Updated {r.updatedAt}</p>
                  ) : null}
                </div>
              </div>
              {r.status === "Ready for pickup" ? (
                <p className="mt-3 rounded-xl bg-accent px-3 py-2 text-sm font-medium text-accent-foreground">
                  Pickup notification: Your document is ready at the Barangay Hall.
                </p>
              ) : null}
              {r.status === "Released" && r.releasedTo ? (
                <p className="mt-3 text-xs text-muted-foreground">Claimed by {r.releasedTo}.</p>
              ) : null}
              {/* FR-13: printable PDF certificate, available once staff mark the
                  request ready (or after it's released) and a certificate row
                  with a pdf_path exists. */}
              {r.status === "Ready for pickup" || r.status === "Released" ? (
                r.certificateUrl ? (
                  <a
                    href={r.certificateUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-2 rounded-xl border border-secondary/30 bg-secondary/10 px-3 py-2 text-sm font-medium text-secondary hover:bg-secondary/20"
                  >
                    <FileDown className="h-4 w-4" />
                    View / Download Certificate (PDF)
                  </a>
                ) : (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Your certificate is being prepared. Check back shortly or ask at the Barangay
                    Hall.
                  </p>
                )
              ) : null}
              {CANCELLABLE_STATUSES.includes(r.status) ? (
                <div className="mt-3">
                  <Button
                    variant="outline"
                    className="px-3 py-1.5 text-xs"
                    disabled={cancellingId === r.id}
                    onClick={() => handleCancel(r.id)}
                  >
                    {cancellingId === r.id ? "Cancelling…" : "Cancel request"}
                  </Button>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
