import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  BellRing,
  Cake,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileClock,
  FileImage,
  FileText,
  History,
  Mail,
  MapPinned,
  Megaphone,
  MessageSquareText,
  PackageCheck,
  Paperclip,
  Phone,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  UserRound,
  UserRoundCheck,
  Users,
  UserX,
} from "lucide-react";
import { peso, useAdmin } from "@/lib/admin-store";
import { checkRejectionReason } from "@/lib/business-rules";
import { isImageAttachmentName } from "@/lib/storage";
import {
  AdminCard,
  AdminPageHeader,
  MetricCard,
  SearchField,
  StatusBadge,
  StatusFilterNotice,
  TableShell,
  td,
  th,
} from "@/components/AdminUI";
import { useStatusFilter } from "@/lib/use-status-filter";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import floodedDrainageEvidence from "@/assets/flooded-drainage-evidence.jpg";
import { ProblemReportDetail } from "@/components/ProblemReportDetail";
import { DocumentRequestsWorkspace } from "@/components/DocumentRequestsWorkspace";
const actions = [
  {
    to: "/admin/resident-verification",
    label: "Verify residents",
    detail: "Review pending registrations",
    icon: UserRoundCheck,
  },
  {
    to: "/admin/problem-reports",
    label: "Review reports",
    detail: "Prioritize community concerns",
    icon: ClipboardCheck,
  },
  {
    to: "/admin/document-requests",
    label: "Process documents",
    detail: "Update request statuses",
    icon: FileClock,
  },
  {
    to: "/admin/announcements",
    label: "Post announcement",
    detail: "Share a community update",
    icon: Megaphone,
  },
];
export function AdminDashboard() {
  const { residents, reports, documents, timelines, feedback, transactions } = useAdmin();
  const activities = useMemo(
    () =>
      Object.values(timelines)
        .flat()
        .sort((a, b) => (a.at < b.at ? 1 : -1))
        .slice(0, 6)
        .map((entry) => ({ icon: History, title: entry.action, detail: entry.by, time: entry.at })),
    [timelines],
  );
  const metrics = [
    {
      label: "Total Residents",
      value: residents.length,
      icon: Users,
      note: `${residents.filter((x) => x.status === "Verified").length} verified`,
    },
    {
      label: "Pending Verifications",
      value: residents.filter((x) => x.status === "Pending Verification").length,
      icon: UserRoundCheck,
      note: "Requires identity review",
    },
    {
      label: "Pending Reports",
      value: reports.filter((x) => x.status === "Pending Review").length,
      icon: ClipboardCheck,
      note: "Awaiting assignment",
    },
    {
      label: "Pending Document Requests",
      value: documents.filter((x) => ["Submitted", "Under review"].includes(String(x.status)))
        .length,
      icon: FileClock,
      note: "In the processing queue",
    },
    {
      label: "Ready for Pickup",
      value: documents.filter((x) => x.status === "Ready for pickup").length,
      icon: PackageCheck,
      note: "Residents to be notified",
    },
    {
      label: "Unpaid Transactions",
      value: transactions.filter((x) => x.payment?.status === "Unpaid").length,
      icon: History,
      note: "Awaiting fee collection",
    },
    {
      label: "New Feedback",
      value: feedback.filter((x) => x.status === "New").length,
      icon: MessageSquareText,
      note: "Not yet reviewed by staff",
    },
  ];
  return (
    <div>
      <AdminPageHeader
        eyebrow="Admin overview"
        title="Dashboard"
        description="Monitor resident services and manage today’s barangay operations."
        action={
          <div className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs font-semibold text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-success" />
            Live Supabase data
          </div>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {metrics.map((item) => (
          <MetricCard key={item.label} {...item} />
        ))}
      </div>
      <div className="mt-7 grid gap-6 xl:grid-cols-[1.35fr_.65fr]">
        <AdminCard>
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div>
              <h2 className="font-bold">Recent Activities</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Latest updates across the barangay portal
              </p>
            </div>
            <History className="h-5 w-5 text-gold-strong" />
          </div>
          <div className="divide-y divide-border">
            {activities.map((item, i) => (
              <div key={`${item.title}-${i}`} className="flex gap-4 px-5 py-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent text-primary">
                  <item.icon className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{item.title}</p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">{item.detail}</p>
                </div>
                <time className="shrink-0 text-xs text-muted-foreground">{item.time}</time>
              </div>
            ))}
            {activities.length === 0 && (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">
                No activity recorded yet.
              </p>
            )}
          </div>
        </AdminCard>
        <AdminCard className="p-5">
          <div className="mb-4">
            <h2 className="font-bold">Quick Actions</h2>
            <p className="mt-1 text-xs text-muted-foreground">Common administrative tasks</p>
          </div>
          <div className="space-y-2">
            {actions.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                search={{ status: undefined }}
                className="group flex items-center gap-3 rounded-md border border-border p-3 transition hover:border-gold-muted hover:bg-muted"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                  <item.icon className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold">{item.label}</span>
                  <span className="block text-xs text-muted-foreground">{item.detail}</span>
                </span>
              </Link>
            ))}
          </div>
        </AdminCard>
      </div>
    </div>
  );
}
function VerificationField({ label, children, icon: Icon }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase text-muted-foreground">
        {Icon && <Icon className="h-3.5 w-3.5 text-gold-strong" />}
        {label}
      </p>
      <div className="break-words text-sm font-medium leading-6 text-foreground">{children}</div>
    </div>
  );
}
export function ResidentVerificationPage() {
  const { residents, updateResident } = useAdmin();
  const statusFilter = useStatusFilter();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [confirmation, setConfirmation] = useState("");
  const [remarksDraft, setRemarksDraft] = useState("");
  const [rejectError, setRejectError] = useState("");
  const [residentSinceDraft, setResidentSinceDraft] = useState("");
  const selectedResident = residents.find((resident) => resident.id === selectedId);
  useEffect(() => {
    setRemarksDraft(selectedResident ? String(selectedResident.remarks ?? "") : "");
    // BR-02 eligibility runs off this date, and it's self-reported at
    // registration (FR-01) — staff can correct it here against barangay
    // records before approving, same spirit as reviewing the uploaded
    // proof of residency.
    setResidentSinceDraft(selectedResident?.residentSince ?? "");
    setRejectError("");
  }, [selectedResident?.id]);
  const filtered = useMemo(
    () =>
      residents.filter(
        (resident) =>
          (!statusFilter || String(resident.status) === statusFilter) &&
          Object.values(resident).join(" ").toLowerCase().includes(query.toLowerCase()),
      ),
    [residents, query, statusFilter],
  );
  async function decide(status) {
    if (!selectedResident) return;
    // BR-05 / FR-03: "a rejection shall state a reason" — document request
    // rejection already enforces this (DocumentRequestsWorkspace.jsx's
    // confirmReject); this page's reject path didn't, so admin remarks
    // could be left blank on a rejected registration.
    if (status === "Rejected" && !checkRejectionReason(remarksDraft).ok) {
      setRejectError("A rejection reason is required — add it to Admin Remarks above.");
      return;
    }
    // The date input's `max` already blocks this in a real browser, but
    // that's a client-side attribute, not a guarantee — re-check before
    // it feeds BR-02's eligibility math.
    if (residentSinceDraft && residentSinceDraft > new Date().toISOString().slice(0, 10)) {
      setRejectError("Resident Since can't be a future date.");
      return;
    }
    setRejectError("");
    setConfirmation("");
    const result = await updateResident(selectedResident.id, {
      status,
      remarks: remarksDraft,
      residentSince: residentSinceDraft || null,
    });
    // updateResident now reports whether the write actually happened — if
    // it didn't, say so instead of showing a success banner for a decision
    // that never saved.
    if (!result?.ok) {
      setRejectError(result?.error ?? "Something went wrong — the decision was not saved.");
      return;
    }
    setConfirmation(
      status === "Verified"
        ? `${selectedResident.name}'s account is now verified and can sign in.`
        : "Registration rejected. The resident account remains inactive.",
    );
  }
  async function saveRemarks() {
    if (!selectedResident) return;
    setRejectError("");
    const result = await updateResident(selectedResident.id, { remarks: remarksDraft });
    if (!result?.ok) {
      setRejectError(result?.error ?? "The note could not be saved. Please try again.");
      return;
    }
    setConfirmation("Note saved.");
  }
  return (
    <div>
      <AdminPageHeader
        eyebrow="Operations"
        title="Resident Verification"
        description="Review identity and residency submissions before activating a resident account."
      />
      <StatusFilterNotice status={statusFilter} to="/admin/resident-verification" />
      {confirmation && (
        <div
          role="status"
          className="mb-5 flex items-start gap-3 rounded-md border border-success/30 bg-success/10 px-4 py-3 text-sm text-success"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-bold">Verification updated</p>
            <p className="mt-0.5">{confirmation}</p>
          </div>
        </div>
      )}
      <AdminCard>
        <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Search resident registrations"
          />
          <p className="text-xs font-semibold text-muted-foreground">
            {filtered.length} {filtered.length === 1 ? "registration" : "registrations"} shown
          </p>
        </div>
        <TableShell>
          <thead>
            <tr>
              <th className={th}>Registration</th>
              <th className={th}>Resident</th>
              <th className={th}>ID Type</th>
              <th className={th}>Status</th>
              <th className={`${th} text-right`}>Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((resident) => (
              <tr key={String(resident.id)} className="transition hover:bg-muted/60">
                <td className={`${td} whitespace-nowrap font-semibold text-primary`}>
                  {resident.id}
                  <span className="mt-1 block text-xs font-normal text-muted-foreground">
                    {resident.submitted}
                  </span>
                </td>
                <td className={td}>
                  <span className="font-medium">{resident.name}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{resident.Roads}</span>
                </td>
                <td className={`${td} whitespace-nowrap`}>{resident.idType}</td>
                <td className={`${td} whitespace-nowrap`}>
                  <StatusBadge status={String(resident.status)} />
                </td>
                <td className={`${td} text-right`}>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedId(String(resident.id));
                      setConfirmation("");
                    }}
                  >
                    <Eye className="h-4 w-4" />
                    Review
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
        {filtered.length === 0 && (
          <div className="px-5 py-14 text-center">
            <Search className="mx-auto h-7 w-7 text-muted-foreground" />
            <p className="mt-3 text-sm font-semibold">No matching registrations</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Try a different name, reference, or status.
            </p>
          </div>
        )}
      </AdminCard>

      <Dialog
        open={Boolean(selectedResident)}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
      >
        {selectedResident && (
          <DialogContent className="max-h-[94vh] max-w-6xl gap-0 overflow-y-auto p-0">
            <DialogHeader className="border-b border-border px-5 py-5 pr-14 sm:px-7">
              <div className="flex flex-wrap items-center gap-3">
                <DialogTitle className="text-xl text-primary">{selectedResident.name}</DialogTitle>
                <StatusBadge status={String(selectedResident.status)} />
              </div>
              <DialogDescription>
                {selectedResident.id} • Registered {selectedResident.submitted}
              </DialogDescription>
            </DialogHeader>
            <div className="grid lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className="space-y-7 px-5 py-6 sm:px-7">
                <section>
                  <h3 className="mb-4 flex items-center gap-2 border-b border-border pb-3 text-sm font-bold text-primary">
                    <UserRound className="h-4 w-4" />
                    Resident Information
                  </h3>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <VerificationField label="Full Name">{selectedResident.name}</VerificationField>
                    <VerificationField label="Date of Birth" icon={Cake}>
                      {selectedResident.birthday}
                    </VerificationField>
                    <VerificationField label="Contact Number" icon={Phone}>
                      {selectedResident.contact}
                    </VerificationField>
                    <VerificationField label="Email Address" icon={Mail}>
                      {selectedResident.email}
                    </VerificationField>
                    <VerificationField label="Registration Date" icon={CalendarClock}>
                      {selectedResident.submitted}
                    </VerificationField>
                    <div className="sm:col-span-2">
                      <VerificationField label="Complete Address" icon={MapPinned}>
                        {selectedResident.address}
                      </VerificationField>
                    </div>
                    <VerificationField label="Verification Status">
                      <StatusBadge status={String(selectedResident.status)} />
                    </VerificationField>
                  </div>
                </section>
                <section>
                  <h3 className="mb-4 flex items-center gap-2 border-b border-border pb-3 text-sm font-bold text-primary">
                    <ShieldCheck className="h-4 w-4" />
                    Identity and Residency Verification
                  </h3>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <VerificationField label="Valid ID Type">
                      {selectedResident.idType || "—"}
                    </VerificationField>
                    <VerificationField label="Valid ID Number">
                      {selectedResident.idNumber || "—"}
                    </VerificationField>
                  </div>
                  <div className="mt-4">
                    {selectedResident.proofUrl ? (
                      <a
                        href={selectedResident.proofUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs font-semibold text-secondary hover:opacity-80"
                      >
                        <FileImage className="h-4 w-4" />
                        View uploaded proof of residency
                      </a>
                    ) : (
                      <p className="rounded-md border border-dashed border-input bg-muted/50 px-4 py-3 text-xs leading-5 text-muted-foreground">
                        No proof of residency was uploaded with this registration — this account was
                        likely created before file upload was added. Verify in person at the
                        Barangay 902 office, or ask the resident to resubmit.
                      </p>
                    )}
                  </div>
                </section>
              </div>
              <aside className="border-t border-border bg-muted/40 px-5 py-6 sm:px-7 lg:border-l lg:border-t-0 lg:px-5">
                <div className="lg:sticky lg:top-6">
                  <h3 className="text-sm font-bold text-primary">Verification Decision</h3>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    Review all submitted details before changing the account status.
                  </p>
                  <div className="mt-5">
                    <label
                      className="text-xs font-bold uppercase text-muted-foreground"
                      htmlFor="resident-since"
                    >
                      Resident Since (as typed at registration — confirm or correct against barangay
                      records before approving)
                    </label>
                    <input
                      id="resident-since"
                      type="date"
                      max={new Date().toISOString().slice(0, 10)}
                      value={residentSinceDraft ?? ""}
                      onChange={(event) => setResidentSinceDraft(event.target.value)}
                      className="mt-2 w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground"
                    />
                  </div>
                  <div className="mt-5">
                    <label
                      className="text-xs font-bold uppercase text-muted-foreground"
                      htmlFor="resident-remarks"
                    >
                      Admin Remarks
                    </label>
                    <Textarea
                      id="resident-remarks"
                      value={remarksDraft}
                      onChange={(event) => setRemarksDraft(event.target.value)}
                      placeholder="Record findings or requested details…"
                      className="mt-2 min-h-32 resize-y bg-card"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-2"
                      disabled={remarksDraft === String(selectedResident.remarks ?? "")}
                      onClick={saveRemarks}
                    >
                      <Send className="h-4 w-4" />
                      Save note
                    </Button>
                  </div>
                  <div className="mt-6 space-y-2.5 border-t border-border pt-5">
                    <Button
                      className="w-full"
                      disabled={selectedResident.status === "Verified"}
                      onClick={() => decide("Verified")}
                    >
                      <UserCheck className="h-4 w-4" />
                      Approve & Activate Account
                    </Button>
                    <Button
                      variant="destructive"
                      className="w-full"
                      disabled={selectedResident.status === "Rejected"}
                      onClick={() => decide("Rejected")}
                    >
                      <UserX className="h-4 w-4" />
                      Reject Registration
                    </Button>
                    {rejectError && <p className="text-xs text-destructive">{rejectError}</p>}
                  </div>
                  {selectedResident.status === "Verified" && (
                    <div className="mt-5 rounded-md border border-success/30 bg-success/10 px-3 py-3 text-xs text-success">
                      <p className="font-bold">Resident account active</p>
                      <p className="mt-1 leading-5">
                        {selectedResident.email} can now sign in to the resident portal.
                        {selectedResident.residentSince
                          ? ` Resident since ${new Date(selectedResident.residentSince).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}.`
                          : ""}
                      </p>
                    </div>
                  )}
                </div>
              </aside>
            </div>
            <DialogFooter className="border-t border-border bg-card px-5 py-4 sm:px-7">
              <Button variant="outline" onClick={() => setSelectedId(null)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
export const DocumentRequestsPage = DocumentRequestsWorkspace;
const reportStatuses = ["Pending", "Under Review", "In Progress", "Resolved", "Rejected"];
function ReportField({ label, children, icon: Icon }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase text-muted-foreground">
        {Icon && <Icon className="h-3.5 w-3.5 text-gold-strong" />}
        {label}
      </p>
      <div className="text-sm leading-6 text-foreground">{children}</div>
    </div>
  );
}
export function ProblemReportsPage() {
  const { reports } = useAdmin();
  const statusFilter = useStatusFilter();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const selectedReport = reports.find((report) => report.id === selectedId);
  const filtered = useMemo(
    () =>
      reports.filter(
        (report) =>
          (!statusFilter || String(report.status) === statusFilter) &&
          Object.values(report).join(" ").toLowerCase().includes(query.toLowerCase()),
      ),
    [reports, query, statusFilter],
  );
  return (
    <div>
      <AdminPageHeader
        eyebrow="Operations"
        title="Problem Reports"
        description="Review resident concerns, inspect supporting details, and track every report through resolution."
      />
      <StatusFilterNotice status={statusFilter} to="/admin/problem-reports" />
      <AdminCard>
        <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
          <SearchField value={query} onChange={setQuery} placeholder="Search problem reports" />
          <p className="text-xs font-semibold text-muted-foreground">
            {filtered.length} {filtered.length === 1 ? "report" : "reports"} shown
          </p>
        </div>
        <TableShell>
          <thead>
            <tr>
              <th className={th}>Report Number</th>
              <th className={th}>Resident</th>
              <th className={th}>Problem Type</th>
              <th className={th}>Location</th>
              <th className={th}>Date</th>
              <th className={th}>Status</th>
              <th className={`${th} text-right`}>Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((report) => (
              <tr key={String(report.id)} className="transition hover:bg-muted/60">
                <td className={`${td} whitespace-nowrap font-semibold text-primary`}>
                  {report.id}
                </td>
                <td className={`${td} whitespace-nowrap font-medium`}>{report.resident}</td>
                <td className={td}>{report.type}</td>
                <td className={`${td} min-w-52 text-muted-foreground`}>{report.location}</td>
                <td className={`${td} whitespace-nowrap text-muted-foreground`}>{report.date}</td>
                <td className={`${td} whitespace-nowrap`}>
                  <StatusBadge status={String(report.status)} />
                </td>
                <td className={`${td} text-right`}>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedId(String(report.id))}
                  >
                    <FileText className="h-4 w-4" />
                    View
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
        {filtered.length === 0 && (
          <div className="px-5 py-14 text-center">
            <Search className="mx-auto h-7 w-7 text-muted-foreground" />
            <p className="mt-3 text-sm font-semibold">No matching reports</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Try a different report number, resident, or problem type.
            </p>
          </div>
        )}
      </AdminCard>

      {selectedReport && (
        <ProblemReportDetail
          report={selectedReport}
          evidence={selectedReport.id === "RPT-2026-0042" ? floodedDrainageEvidence : null}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}
export function AnnouncementsPage() {
  const { announcements, addAnnouncement, updateAnnouncement } = useAdmin();
  const statusFilter = useStatusFilter();
  const [open, setOpen] = useState(false);
  // null = creating a new one; an announcement's id = editing that one.
  const [editingId, setEditingId] = useState(null);
  const [notice, setNotice] = useState("");
  const [formError, setFormError] = useState("");
  const [query, setQuery] = useState("");
  const visible = useMemo(
    () =>
      announcements.filter(
        (item) =>
          (!statusFilter || String(item.status) === statusFilter) &&
          [item.title, item.description, item.category]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [announcements, statusFilter, query],
  );
  const editingItem = editingId ? announcements.find((item) => item.id === editingId) : null;

  function openNew() {
    setEditingId(null);
    setFormError("");
    setOpen((value) => (editingId ? true : !value));
  }
  function openEdit(item) {
    setEditingId(item.id);
    setFormError("");
    setOpen(true);
  }
  async function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title"));
    const category = String(data.get("category"));
    const description = String(data.get("description"));
    const attachmentInput = data.get("attachment");
    const file = attachmentInput && attachmentInput.size > 0 ? attachmentInput : null;
    const removeAttachment = data.get("removeAttachment") === "on";
    if (editingId) {
      const result = await updateAnnouncement(
        editingId,
        title,
        category,
        description,
        file,
        removeAttachment,
      );
      if (!result?.ok) {
        setFormError(result?.error ?? "Failed to save changes. Please try again.");
        return;
      }
      setNotice("Announcement updated successfully.");
    } else {
      const result = await addAnnouncement(title, category, description, file);
      if (!result?.ok) {
        setFormError(result?.error ?? "Failed to publish. Please try again.");
        return;
      }
      setNotice("Announcement published successfully.");
    }
    event.currentTarget.reset();
    setOpen(false);
    setEditingId(null);
  }
  return (
    <div>
      <AdminPageHeader
        eyebrow="Communications"
        title="Announcements"
        description="Publish timely information and advisories for Barangay 902 residents."
        action={
          <Button onClick={openNew}>
            <Megaphone className="h-4 w-4" />
            New announcement
          </Button>
        }
      />
      <StatusFilterNotice status={statusFilter} to="/admin/announcements" />
      <div className="mb-5">
        <SearchField value={query} onChange={setQuery} placeholder="Search announcements" />
      </div>
      {notice && (
        <p
          role="status"
          className="mb-5 rounded-md border border-success/30 bg-success/10 px-4 py-3 text-sm text-success"
        >
          {notice}
        </p>
      )}
      {open && (
        <AdminCard className="mb-6 p-5">
          <h2 className="mb-4 text-sm font-bold text-primary">
            {editingId ? "Edit announcement" : "New announcement"}
          </h2>
          <form key={editingId ?? "new"} onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              Title<span className="ml-0.5 text-destructive">*</span>
              <input
                name="title"
                required
                defaultValue={editingItem?.title ?? ""}
                className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
              />
            </label>
            <label className="text-sm font-semibold">
              Category
              <select
                name="category"
                defaultValue={editingItem?.category ?? "Advisory"}
                className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
              >
                <option>Advisory</option>
                <option>Community Event</option>
                <option>Services</option>
              </select>
            </label>
            <label className="text-sm font-semibold sm:col-span-2">
              Message<span className="ml-0.5 text-destructive">*</span>
              <textarea
                name="description"
                required
                defaultValue={editingItem?.description ?? ""}
                className="mt-2 min-h-28 w-full rounded-md border border-input bg-background p-3"
              />
            </label>
            <label className="text-sm font-semibold sm:col-span-2">
              Attachment (image or PDF, optional)
              <input
                type="file"
                name="attachment"
                accept="image/*,application/pdf"
                className="mt-2 block w-full text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-accent file:px-3 file:py-2 file:text-sm file:font-semibold file:text-accent-foreground"
              />
              {editingItem?.attachmentUrl && (
                <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Paperclip className="h-3.5 w-3.5 shrink-0" />
                  Current:{" "}
                  <a
                    href={editingItem.attachmentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-secondary underline"
                  >
                    {editingItem.attachmentName ?? "attachment"}
                  </a>
                  <label className="ml-1 flex items-center gap-1.5 font-normal">
                    <input type="checkbox" name="removeAttachment" />
                    Remove it
                  </label>
                  <span>— uploading a new file above replaces it either way.</span>
                </span>
              )}
            </label>
            {formError && <p className="text-xs text-destructive sm:col-span-2">{formError}</p>}
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit">{editingId ? "Save changes" : "Publish announcement"}</Button>
              <Button
                variant="outline"
                onClick={() => {
                  setOpen(false);
                  setEditingId(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        </AdminCard>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {visible.map((item) => (
          <AdminCard key={item.id} className="p-5">
            <div className="flex items-start justify-between gap-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-md bg-accent text-primary">
                <BellRing className="h-5 w-5" />
              </span>
              <div className="flex items-center gap-2">
                <StatusBadge status={String(item.status)} />
                <Button variant="outline" size="sm" onClick={() => openEdit(item)}>
                  Edit
                </Button>
              </div>
            </div>
            <p className="mt-4 text-xs font-bold uppercase text-gold-strong">{item.category}</p>
            <h2 className="mt-1 text-lg font-bold">{item.title}</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted-foreground">
              {item.description}
            </p>
            {item.attachmentUrl &&
              (isImageAttachmentName(item.attachmentName) ? (
                <a
                  href={item.attachmentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 block overflow-hidden rounded-lg border border-border"
                >
                  <img
                    src={item.attachmentUrl}
                    alt={item.attachmentName ?? "Announcement attachment"}
                    className="max-h-72 w-full object-cover"
                  />
                </a>
              ) : (
                <a
                  href={item.attachmentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 flex items-center gap-3 rounded-lg border border-border bg-muted/40 p-3 transition hover:bg-muted"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                    <FileText className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {item.attachmentName ?? "Attachment"}
                    </span>
                    <span className="block text-xs text-muted-foreground">View document</span>
                  </span>
                </a>
              ))}
            <p className="mt-4 text-xs text-muted-foreground">Published {item.date}</p>
          </AdminCard>
        ))}
      </div>
      {visible.length === 0 && (
        <p className="rounded-md border border-dashed border-input px-5 py-12 text-center text-sm text-muted-foreground">
          No announcements with this status.
        </p>
      )}
    </div>
  );
}
export function FeedbackPage() {
  const { feedback, markFeedback } = useAdmin();
  const statusFilter = useStatusFilter();
  const [query, setQuery] = useState("");
  const [rating, setRating] = useState("All");
  const visible = useMemo(
    () =>
      feedback.filter(
        (item) =>
          (!statusFilter || String(item.status) === statusFilter) &&
          (rating === "All" || String(item.rating) === rating) &&
          [item.subject, item.message, item.resident]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [feedback, statusFilter, rating, query],
  );
  return (
    <div>
      <AdminPageHeader
        eyebrow="Community voice"
        title="Resident Feedback"
        description="Review resident comments and identify opportunities to improve barangay services."
      />
      <StatusFilterNotice status={statusFilter} to="/admin/resident-feedback" />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchField value={query} onChange={setQuery} placeholder="Search feedback, resident" />
        <select
          aria-label="Rating"
          value={rating}
          onChange={(e) => setRating(e.target.value)}
          className="h-11 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="All">All ratings</option>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} star{n === 1 ? "" : "s"}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-4">
        {visible.map((item) => (
          <AdminCard key={item.id} className="p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-bold">{item.subject}</h2>
                  <StatusBadge status={String(item.status)} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.resident} · {item.date}
                </p>
                <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">
                  {item.message}
                </p>
                <p className="mt-3 text-sm font-semibold text-gold-strong">
                  {"★".repeat(Number(item.rating))}
                  {"☆".repeat(5 - Number(item.rating))}
                </p>
              </div>
              {item.status === "New" && (
                <Button variant="outline" onClick={() => markFeedback(String(item.id))}>
                  <CheckCircle2 className="h-4 w-4" />
                  Mark reviewed
                </Button>
              )}
            </div>
          </AdminCard>
        ))}
        {visible.length === 0 && (
          <p className="rounded-md border border-dashed border-input px-5 py-12 text-center text-sm text-muted-foreground">
            No feedback with this status.
          </p>
        )}
      </div>
    </div>
  );
}
const toIsoDate = (value) => {
  if (!value) return "";
  const d = new Date(value.split("·")[0].trim());
  return Number.isNaN(d.getTime())
    ? ""
    : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
// Real document_requests.status casing (see CLAUDE.md) — the original mock
// used "Ready for Pickup" (capital P), which would have silently blocked
// every "Mark as Paid" action once real statuses are in use.
const PAYABLE_STATUSES = ["Ready for pickup"];
export function TransactionHistoryPage() {
  const { transactions, recordPayment, timelines } = useAdmin();
  const statusFilter = useStatusFilter();
  const [query, setQuery] = useState("");
  const [docType, setDocType] = useState("All");
  const [payStatus, setPayStatus] = useState("All");
  const [date, setDate] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [confirm, setConfirm] = useState(null);
  // FR-21: staff-entered values for a "Mark as Paid" confirmation — the
  // official receipt number off the physical receipt, not something the
  // system should invent. method/amount default once a transaction is
  // selected; see the onClick below.
  const [payMethod, setPayMethod] = useState("Cash");
  const [payReceipt, setPayReceipt] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payError, setPayError] = useState("");
  const selected = transactions.find((row) => row.requestId === selectedId);
  const docTypes = useMemo(
    () => Array.from(new Set(transactions.map((t) => t.service))).sort(),
    [transactions],
  );
  const activePay = statusFilter ?? (payStatus === "All" ? null : payStatus);
  const rows = useMemo(
    () =>
      transactions.filter(
        (row) =>
          (!activePay || row.payment.status === activePay) &&
          (docType === "All" || row.service === docType) &&
          (!date || toIsoDate(row.payment.date) === date || toIsoDate(row.submitted) === date) &&
          [row.id, row.requestId, row.resident, row.service, row.payment.receipt ?? "", row.status]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [transactions, query, activePay, docType, date],
  );
  const totalPaid = transactions
    .filter((t) => t.payment.status === "Paid")
    .reduce((sum, t) => sum + t.fee, 0);
  const canPay =
    selected && selected.payment.status === "Unpaid" && PAYABLE_STATUSES.includes(selected.status);
  const canRefund =
    selected && selected.payment.status === "Paid" && selected.status === "Rejected";
  const payHint = !selected
    ? ""
    : selected.payment.status === "No Fee"
      ? "No fee is charged for this document."
      : selected.payment.status === "Unpaid" && !PAYABLE_STATUSES.includes(selected.status)
        ? selected.status === "Rejected"
          ? "Rejected requests are not charged."
          : "Payment is collected when the resident claims the document (Ready for Pickup)."
        : selected.payment.status === "Paid" && selected.status !== "Rejected"
          ? "Payment complete."
          : selected.payment.status === "Refunded"
            ? "This payment was refunded."
            : "";
  const row = (label, value) => (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value ? String(value) : "—"}</dd>
    </div>
  );
  const selectClass = "h-11 rounded-md border border-input bg-background px-3 text-sm";
  return (
    <div>
      <AdminPageHeader
        eyebrow="Records"
        title="Transaction History"
        description="Document request transactions and payment records. Document statuses are managed in Document Requests."
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <MetricCard
          label="Transactions"
          value={transactions.length}
          icon={History}
          note="Document requests on record"
        />
        <MetricCard
          label="Collected"
          value={peso(totalPaid)}
          icon={CheckCircle2}
          note="Sample fees marked as paid"
        />
        <MetricCard
          label="Awaiting payment"
          value={transactions.filter((t) => t.payment.status === "Unpaid").length}
          icon={CalendarClock}
          note="Unpaid requests"
        />
      </div>
      <StatusFilterNotice status={statusFilter} to="/admin/transaction-history" />
      <AdminCard>
        <div className="flex flex-col gap-3 border-b border-border p-5 lg:flex-row lg:flex-wrap lg:items-center">
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Search transaction, request, resident, receipt"
          />
          <select
            aria-label="Document type"
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
            className={selectClass}
          >
            <option value="All">All document types</option>
            {docTypes.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select
            aria-label="Payment status"
            value={statusFilter ?? payStatus}
            disabled={!!statusFilter}
            onChange={(e) => setPayStatus(e.target.value)}
            className={selectClass}
          >
            <option value="All">All payment statuses</option>
            {["Unpaid", "Paid", "No Fee", "Refunded"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <input
            aria-label="Date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={selectClass}
          />
          {(docType !== "All" || payStatus !== "All" || date || query) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDocType("All");
                setPayStatus("All");
                setDate("");
                setQuery("");
              }}
            >
              Clear
            </Button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-left text-sm">
            <thead>
              <tr>
                {[
                  "Transaction No.",
                  "Request No.",
                  "Resident",
                  "Document Type",
                  "Fee",
                  "Payment",
                  "Payment Date",
                  "Receipt No.",
                  "Document Status",
                  "",
                ].map((h) => (
                  <th key={h} className={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.requestId}>
                  <td className={`${td} font-semibold text-primary`}>{t.id}</td>
                  <td className={td}>{t.requestId}</td>
                  <td className={td}>{t.resident}</td>
                  <td className={td}>{t.service}</td>
                  <td className={`${td} font-semibold`}>{peso(t.fee)}</td>
                  <td className={td}>
                    <StatusBadge status={t.payment.status} />
                  </td>
                  <td className={`${td} text-muted-foreground`}>{t.payment.date ?? "—"}</td>
                  <td className={td}>{t.payment.receipt ?? "—"}</td>
                  <td className={td}>
                    <StatusBadge status={t.status} />
                  </td>
                  <td className={td}>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setSelectedId(t.requestId);
                        setConfirm(null);
                      }}
                    >
                      <Eye className="h-4 w-4" />
                      View Details
                    </Button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-5 py-10 text-center text-sm text-muted-foreground">
                    No transactions match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </AdminCard>
      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.id}</DialogTitle>
                <DialogDescription>
                  {selected.service} · Request {selected.requestId}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-5 md:grid-cols-2">
                <section className="rounded-md border border-border p-4">
                  <h3 className="mb-2 text-sm font-bold text-primary">Transaction Summary</h3>
                  <dl>
                    {row("Resident", selected.resident)}
                    {row("Document", selected.service)}
                    {row("Purpose", selected.purpose)}
                    {row("Requested", selected.submitted)}
                    <div className="flex justify-between py-1.5 text-sm">
                      <dt className="text-muted-foreground">Document status</dt>
                      <dd>
                        <StatusBadge status={selected.status} />
                      </dd>
                    </div>
                  </dl>
                </section>
                <section className="rounded-md border border-border p-4">
                  <h3 className="mb-2 text-sm font-bold text-primary">Payment Information</h3>
                  <dl>
                    {row("Document fee", peso(selected.fee))}
                    <div className="flex justify-between py-1.5 text-sm">
                      <dt className="text-muted-foreground">Payment status</dt>
                      <dd>
                        <StatusBadge status={selected.payment.status} />
                      </dd>
                    </div>
                    {row("Payment date", selected.payment.date)}
                    {row("Method", selected.payment.method)}
                    {row("Receipt no.", selected.payment.receipt)}
                  </dl>
                  <div className="mt-3 border-t border-border pt-3">
                    {confirm ? (
                      <div className="space-y-2">
                        <p className="text-sm">
                          {confirm === "Paid"
                            ? "Record the payment collected and its official receipt number."
                            : `Refund ${peso(selected.fee)} for this rejected request?`}
                        </p>
                        {/* FR-21: the receipt number is staff-entered, off the
                            physical receipt — the system never invents one. */}
                        {confirm === "Paid" && (
                          <div className="grid gap-2 sm:grid-cols-2">
                            <label className="text-xs font-semibold text-muted-foreground">
                              Amount collected (₱)
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={payAmount}
                                onChange={(e) => setPayAmount(e.target.value)}
                                placeholder={String(selected.fee)}
                                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                              />
                            </label>
                            <label className="text-xs font-semibold text-muted-foreground">
                              Method
                              <select
                                value={payMethod}
                                onChange={(e) => setPayMethod(e.target.value)}
                                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                              >
                                <option value="Cash">Cash</option>
                                <option value="GCash">GCash</option>
                                <option value="Bank transfer">Bank transfer</option>
                              </select>
                            </label>
                            <label className="text-xs font-semibold text-muted-foreground sm:col-span-2">
                              Official receipt no.
                              <input
                                value={payReceipt}
                                onChange={(e) => setPayReceipt(e.target.value)}
                                placeholder="e.g. OR-004821"
                                required
                                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                              />
                            </label>
                          </div>
                        )}
                        {payError && <p className="text-xs text-destructive">{payError}</p>}
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            onClick={async () => {
                              setPayError("");
                              const result = await recordPayment(selected.rawRequestId, confirm, {
                                method: payMethod,
                                receiptNumber: payReceipt,
                                amount: payAmount,
                              });
                              if (!result.ok) {
                                setPayError(result.error);
                                return;
                              }
                              setConfirm(null);
                              setPayReceipt("");
                              setPayAmount("");
                              setPayMethod("Cash");
                            }}
                          >
                            Confirm
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setConfirm(null);
                              setPayError("");
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {canPay && (
                          <Button
                            size="sm"
                            onClick={() => {
                              setPayReceipt("");
                              setPayAmount("");
                              setPayMethod("Cash");
                              setPayError("");
                              setConfirm("Paid");
                            }}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Mark as Paid
                          </Button>
                        )}
                        {canRefund && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setConfirm("Refunded")}
                          >
                            Mark as Refunded
                          </Button>
                        )}
                        {payHint && <p className="mt-2 text-xs text-muted-foreground">{payHint}</p>}
                      </>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">
                      Sample payment record only. No online payment is processed.
                    </p>
                  </div>
                </section>
              </div>
              <section className="rounded-md border border-dashed border-border bg-muted/40 p-5">
                <h3 className="mb-3 text-sm font-bold text-primary">Receipt Preview</h3>
                {selected.payment.receipt ? (
                  <div className="mx-auto max-w-sm rounded-md border border-border bg-card p-5 text-sm shadow-card">
                    <div className="text-center">
                      <p className="text-xs uppercase text-muted-foreground">
                        Republic of the Philippines
                      </p>
                      <p className="font-bold">BARANGAY 902</p>
                      <p className="text-xs text-muted-foreground">Official Receipt (Sample)</p>
                    </div>
                    <dl className="mt-4 border-t border-border pt-3">
                      {row("Receipt no.", selected.payment.receipt)}
                      {row("Date", selected.payment.date)}
                      {row("Received from", selected.resident)}
                      {row("For", selected.service)}
                      {row("Amount", peso(selected.fee))}
                      {row("Status", selected.payment.status)}
                    </dl>
                    <p className="mt-4 text-center text-[11px] text-muted-foreground">
                      NOT VALID FOR OFFICIAL USE
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {selected.payment.status === "No Fee"
                      ? "No receipt needed. This document is free of charge."
                      : "A receipt will appear once payment is recorded."}
                  </p>
                )}
              </section>
              <section>
                <h3 className="mb-3 text-sm font-bold text-primary">Document Status Timeline</h3>
                {/* Sourced from the real audit_log (see CLAUDE.md) — plain
                    worded actions, not the from/to pairs the original mock
                    used; same rendering as Document Requests/Problem Reports. */}
                <ol className="relative space-y-4 border-l-2 border-border pl-5">
                  {(timelines[selected.rawRequestId] ?? []).map((entry) => (
                    <li key={entry.id} className="relative">
                      <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-card bg-primary" />
                      <p className="text-sm font-semibold">{entry.action}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {entry.at} · {entry.by}
                      </p>
                    </li>
                  ))}
                  {(timelines[selected.rawRequestId] ?? []).length === 0 && (
                    <li className="text-xs text-muted-foreground">No activity recorded yet.</li>
                  )}
                </ol>
              </section>
              <DialogFooter>
                <p className="mr-auto text-xs text-muted-foreground">
                  Document status is updated in Document Requests.
                </p>
                <Button variant="outline" asChild>
                  <Link to="/admin/document-requests" search={{ status: undefined }}>
                    Go to Document Requests
                  </Link>
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
export function AdminProfilePage() {
  const { admin, updateAdmin } = useAdmin();
  const [saved, setSaved] = useState(false);
  if (!admin) return null;
  function submit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    updateAdmin({
      fullName: String(data.get("name")),
      email: String(data.get("email")),
      contact: String(data.get("contact")),
    });
    setSaved(true);
  }
  return (
    <div>
      <AdminPageHeader
        eyebrow="Account"
        title="Profile"
        description="Manage the administrator details shown within this mock portal."
      />
      <AdminCard className="max-w-3xl p-6">
        <div className="mb-6 flex items-center gap-4 border-b border-border pb-6">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground">
            {admin.fullName.charAt(0)}
          </span>
          <div>
            <h2 className="text-lg font-bold">{admin.fullName}</h2>
            <p className="text-sm text-muted-foreground">{admin.role}</p>
          </div>
        </div>
        <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2">
          <label className="text-sm font-semibold">
            Full name
            <input
              name="name"
              defaultValue={admin.fullName}
              className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
            />
          </label>
          <label className="text-sm font-semibold">
            Role
            <input
              disabled
              defaultValue={admin.role}
              className="mt-2 h-11 w-full rounded-md border border-input bg-muted px-3 text-muted-foreground"
            />
          </label>
          <label className="text-sm font-semibold">
            Email address
            <input
              name="email"
              type="email"
              defaultValue={admin.email}
              className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
            />
          </label>
          <label className="text-sm font-semibold">
            Contact number
            <input
              name="contact"
              defaultValue={admin.contact}
              className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
            />
          </label>
          <div className="flex items-center gap-3 sm:col-span-2">
            <Button type="submit">
              <ShieldCheck className="h-4 w-4" />
              Save profile
            </Button>
            {saved && <span className="text-sm font-semibold text-success">Changes saved.</span>}
          </div>
        </form>
      </AdminCard>
    </div>
  );
}
