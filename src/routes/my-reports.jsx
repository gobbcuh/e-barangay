import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ClipboardList, MapPin, RotateCcw } from "lucide-react";
import { useApp } from "@/lib/barangay-store";
import { useAdmin } from "@/lib/admin-store";
import { Button, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui-kit";

export const Route = createFileRoute("/my-reports")({
  head: () => ({
    meta: [
      { title: "My Reports — E-Barangay 902" },
      { name: "description", content: "Track the status of the barangay problems you reported." },
      { property: "og:title", content: "My Reports — E-Barangay 902" },
      {
        property: "og:description",
        content: "Track the status of the barangay problems you reported.",
      },
    ],
  }),
  component: MyReports,
});

// Realism fix: "Resolved" is staff's own attestation that the issue was
// fixed in the real world — the system can't sense that directly, same as
// every real civic-tech system (NYC 311, SeeClickFix). This reopen action
// is the standard mitigation: the resident who filed it gets the last
// word. Only available on 'Resolved' (not 'Closed' — see the migration
// comment for why), and requires a reason, same written-rationale pattern
// already used elsewhere in this app (rejections, "Mark as Paid").
function ReopenPanel({ report, reopenReport }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!open) {
    return (
      <Button variant="outline" size="sm" className="mt-3" onClick={() => setOpen(true)}>
        <RotateCcw className="h-4 w-4" />
        This isn't actually resolved
      </Button>
    );
  }

  async function submit() {
    if (!reason.trim()) {
      setError("Please explain why this isn't resolved.");
      return;
    }
    setSubmitting(true);
    const result = await reopenReport(report.rawId, reason.trim());
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOpen(false);
    setReason("");
    setError("");
  }

  return (
    <div className="mt-3 rounded-md border border-border bg-muted/40 p-3">
      <label htmlFor={`reopen-${report.id}`} className="text-sm font-semibold text-foreground">
        Why isn't this resolved? (required)
      </label>
      <textarea
        id={`reopen-${report.id}`}
        value={reason}
        onChange={(e) => {
          setReason(e.target.value);
          setError("");
        }}
        placeholder="e.g. The garbage is still there as of today"
        className="mt-2 min-h-20 w-full rounded-md border border-input bg-card px-3 py-2 text-sm"
      />
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
      <div className="mt-2 flex gap-2">
        <Button size="sm" disabled={submitting} onClick={submit}>
          {submitting ? "Sending…" : "Send back to staff"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setOpen(false);
            setReason("");
            setError("");
          }}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

function MyReports() {
  const { reports: raw, reopenReport } = useApp();
  const { reports: adminItems } = useAdmin();
  const reports = raw.map((r) => ({
    ...r,
    status: adminItems.find((a) => a.id === r.id)?.status ?? r.status,
  }));

  return (
    <div>
      <PageHeader
        icon={ClipboardList}
        title="My Reports"
        subtitle="All problems you submitted to the barangay."
      />

      {reports.length === 0 ? (
        <EmptyState
          title="No reports yet"
          description="When you report a community problem, it will appear here with its status."
          action={
            <Link to="/report">
              <Button>Report a Problem</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {reports.map((r) => (
            <Card key={r.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-secondary">{r.id}</p>
                  <p className="mt-1 text-base font-bold text-foreground">{r.type}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                    <MapPin className="h-4 w-4" /> {r.location}
                  </p>
                </div>
                <div className="text-right">
                  <StatusBadge status={r.status} />
                  <p className="mt-2 text-xs text-muted-foreground">Submitted {r.date}</p>
                </div>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">{r.description}</p>
              {r.photo ? (
                <img
                  src={r.photo}
                  alt="Report attachment"
                  className="mt-3 h-32 w-auto rounded-xl border border-border object-cover"
                />
              ) : null}
              {r.status === "Resolved" && <ReopenPanel report={r} reopenReport={reopenReport} />}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
