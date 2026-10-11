import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useApp } from "@/lib/barangay-store";
import { supabase } from "@/supabaseClient";
import { createProvisionClient } from "@/lib/supabaseProvisionClient";
import { BUCKETS, getPublicUrl, getSignedUrl, uploadFile, uploadPdfBytes } from "@/lib/storage";
import {
  sendStatusEmail,
  documentStatusEmail,
  reportStatusEmail,
  verificationStatusEmail,
} from "@/lib/email-notifications";
import { buildCertificatePdf } from "@/lib/certificate-pdf";

// profiles.role values that may open the admin portal.
const STAFF_ROLES = ["staff", "admin"];

// Display labels for profiles.verification_status — mirrors ACCOUNT_STATUS in
// barangay-store.jsx (kept local so this file has no UI-only coupling).
const VERIFICATION_LABEL = {
  verified: "Verified",
  pending: "Pending Verification",
  rejected: "Rejected",
};

export function nowStamp() {
  const d = new Date();
  return `${d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
}
function formatDate(value) {
  if (!value) return "";
  const d = new Date(String(value));
  return Number.isNaN(d.getTime())
    ? String(value)
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function formatDateTime(value) {
  if (!value) return "";
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value);
  return `${d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} · ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
}
function ageFromBirthday(value) {
  if (!value) return "";
  const dob = new Date(String(value));
  if (Number.isNaN(dob.getTime())) return "";
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const notYetBirthday =
    now.getMonth() < dob.getMonth() ||
    (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate());
  if (notYetBirthday) age -= 1;
  return String(age);
}

// Generic, resident/staff-safe fallback for any write failure whose cause
// isn't one of the specific cases already mapped to a friendly sentence
// below (e.g. a duplicate name, an already-registered email). Never shows
// the raw Postgres/Supabase error text (constraint names, column names,
// etc.) — those are meaningless to someone filling out a form.
const GENERIC_SAVE_ERROR =
  "We couldn't save that just now. Please try again — if it keeps happening, let the barangay office know.";

export const DOCUMENT_FEES = {}; // superseded by document_types.fee; kept only for feeFor() fallback below
export const feeFor = (typeOrRow) => {
  if (typeOrRow && typeof typeOrRow === "object") return typeOrRow.fee ?? 0;
  return 0;
};
export const peso = (n) => (n === 0 || n == null ? "₱0.00 / No Fee" : `₱${Number(n).toFixed(2)}`);

// document_requests.status enum — exact real casing, see CLAUDE.md.
export const DOCUMENT_STATUSES = [
  "Submitted",
  "Under review",
  "Approved",
  "Rejected",
  "Ready for pickup",
  "Released",
];
// problem_reports.status enum — exact real casing.
export const REPORT_STATUSES = ["Pending Review", "In Progress", "Resolved", "Referred", "Closed"];
export const REPORT_PRIORITIES = ["Low", "Medium", "High"];

// FR-02/FR-03: proofUrl is a short-lived signed link to the uploaded
// proof-of-residency/valid-ID file (registration flow in register.jsx /
// barangay-store.jsx's register()). Older accounts registered before this
// was built have no file on record, so proofUrl is null for them.
async function toResident(profile) {
  const proofUrl = profile.proof_of_residency_path
    ? await getSignedUrl(BUCKETS.residencyProofs, profile.proof_of_residency_path)
    : null;
  return {
    id: `REG-${String(profile.id).slice(0, 8).toUpperCase()}`,
    rawId: profile.id,
    name: profile.full_name,
    birthday: formatDate(profile.date_of_birth),
    address: profile.address,
    contact: profile.contact_number ?? "",
    email: profile.email,
    submitted: formatDateTime(profile.created_at),
    residentSince: profile.resident_since,
    remarks: profile.verification_note ?? "",
    status: VERIFICATION_LABEL[profile.verification_status] ?? VERIFICATION_LABEL.pending,
    idType: profile.id_type ?? "",
    idNumber: profile.id_number ?? "",
    proofUrl,
  };
}

// FR-06: admin-facing list of staff/admin accounts (profiles.role in
// ('staff','admin')), plus is_active for the deactivate toggle.
function toStaffAccount(profile) {
  return {
    id: profile.id,
    name: profile.full_name,
    email: profile.email,
    role: profile.role,
    isActive: profile.is_active !== false,
    createdAt: formatDate(profile.created_at),
  };
}

// FR-07: document_types catalog (name, required_proofs, validity_days,
// fee, minimum_residency_months) — admin-managed, read by every resident
// at request-document.jsx.
function toDocumentType(row) {
  return {
    id: row.id,
    name: row.name,
    requiredProofs: row.required_proofs,
    validityDays: row.validity_days,
    fee: row.fee,
    minimumResidencyMonths: row.minimum_residency_months,
    createdAt: formatDate(row.created_at),
  };
}

// document_requests has no resident-info columns of its own — those come
// from the joined profiles row (see CLAUDE.md). Two FKs point at profiles
// (resident_id, reviewed_by), so the join must disambiguate — done with the
// column-name hint (!resident_id), not a guessed constraint name.
async function toDocument(row) {
  const resident = row.resident ?? {};
  const proofs = await Promise.all(
    (row.proofs ?? []).map(async (p) => ({
      type: p.proof_type,
      url: await getSignedUrl(BUCKETS.proofs, p.file_path),
    })),
  );
  const signature = row.signature_path
    ? await getSignedUrl(BUCKETS.signatures, row.signature_path)
    : null;
  // FR-13: certificates is a 1:1 relation (unique document_request_id) —
  // PostgREST may still hand it back as a single-item array depending on
  // the join shape, so accept either.
  const certificate = Array.isArray(row.certificates) ? row.certificates[0] : row.certificates;
  const certificateUrl = certificate?.pdf_path
    ? await getSignedUrl(BUCKETS.certificates, certificate.pdf_path)
    : null;
  return {
    id: row.reference_number,
    rawId: row.id,
    residentId: resident.id ? `RES-${String(resident.id).slice(0, 8).toUpperCase()}` : "",
    resident: resident.full_name ?? "",
    birthday: formatDate(resident.date_of_birth),
    age: ageFromBirthday(resident.date_of_birth),
    address: resident.address ?? "",
    contact: resident.contact_number ?? "",
    email: resident.email ?? "",
    type: row.document_types?.name ?? "",
    fee: row.document_types?.fee ?? 0,
    validityDays: row.document_types?.validity_days ?? null,
    purpose: row.purpose,
    isForMinor: row.is_for_minor,
    minorName: row.minor_name,
    status: row.status,
    remarks: row.decision_reason ?? "",
    releasedTo: row.released_to ?? "",
    confirmation: signature
      ? `Confirmed accurate by applicant on ${formatDate(row.submitted_at)}`
      : "",
    confirmed: Boolean(signature),
    signature,
    proofs,
    certificateUrl,
    date: formatDate(row.submitted_at),
    reportedAt: formatDateTime(row.submitted_at),
    updatedAt: row.decided_at ? formatDateTime(row.decided_at) : formatDateTime(row.submitted_at),
  };
}

async function toAdminReport(row) {
  const resident = row.resident ?? {};
  const [first, ...rest] = String(row.description ?? "").split("\n\n");
  const title = rest.length ? first : "";
  const description = rest.length ? rest.join("\n\n") : first;
  const photo = row.photo_path ? await getSignedUrl(BUCKETS.photos, row.photo_path) : null;
  const signature = row.signature_path
    ? await getSignedUrl(BUCKETS.signatures, row.signature_path)
    : null;
  return {
    id: `RPT-${row.id.slice(0, 8).toUpperCase()}`,
    rawId: row.id,
    residentId: resident.id ? `RES-${String(resident.id).slice(0, 8).toUpperCase()}` : "",
    resident: resident.full_name ?? "",
    contact: resident.contact_number ?? "",
    email: resident.email ?? "",
    type: row.type,
    title,
    description,
    observedOn: formatDate(row.observed_on),
    landmark: row.landmark,
    location: row.location,
    photo,
    signature,
    confirmation: signature
      ? `Confirmed accurate by applicant on ${formatDate(row.submitted_at)}`
      : "",
    status: row.status,
    priority: row.priority,
    remarks: row.remarks ?? "",
    // FR-23: which office a "Referred" report was sent to.
    referredTo: row.referred_to ?? "",
    date: formatDate(row.submitted_at),
    reportedAt: formatDateTime(row.submitted_at),
    updatedAt: formatDateTime(row.submitted_at),
  };
}

function toAnnouncement(row) {
  return {
    id: row.id,
    title: row.title,
    category: row.category ?? "General",
    description: row.body,
    date: formatDate(row.published_at),
    postedAt: formatDateTime(row.published_at),
    status: "Published",
    // Public bucket — getPublicUrl is a plain string build, no network
    // call, so toAnnouncement can stay a sync function.
    attachmentUrl: getPublicUrl(BUCKETS.announcementAttachments, row.attachment_path),
    attachmentName: row.attachment_name,
  };
}

function toFeedback(row) {
  const resident = row.resident ?? {};
  return {
    id: row.id,
    residentId: resident.id ?? "",
    resident: resident.full_name ?? "Resident",
    subject: row.subject,
    message: row.message,
    category: row.category,
    rating: row.rating,
    status: row.status,
    date: formatDate(row.submitted_at),
  };
}

// One row per document_request (see CLAUDE.md `transactions`, pending
// migration). `requestId` is the human reference_number shown elsewhere;
// `rawRequestId` is the document_requests UUID, used to look up
// `timelines[rawRequestId]` for the Document Status Timeline panel.
function toTransaction(row) {
  const request = row.document_requests ?? {};
  const resident = request.resident ?? {};
  return {
    id: `TXN-${String(row.id).slice(0, 8).toUpperCase()}`,
    requestId: request.reference_number ?? "",
    rawRequestId: request.id ?? "",
    resident: resident.full_name ?? "",
    service: request.document_types?.name ?? "",
    purpose: request.purpose ?? "",
    submitted: formatDate(request.submitted_at),
    status: request.status ?? "",
    fee: Number(row.amount ?? 0),
    payment: {
      status: row.status,
      date: row.paid_at ? formatDate(row.paid_at) : null,
      method: row.method ?? null,
      receipt: row.receipt_number ?? null,
    },
  };
}

// Builds the {targetId: [{id, action, at, by}]} shape the admin UI's
// "Activity"/"Status History" panels read, from real audit_log rows —
// audit_log has no structured from/to or remarks columns, so each entry is
// a plain, already-worded action string (see CLAUDE.md audit_log schema).
function groupAuditLog(rows, actorNames) {
  const grouped = {};
  for (const row of rows) {
    const list = grouped[row.target_id] ?? (grouped[row.target_id] = []);
    list.push({
      id: row.id,
      action: row.action,
      at: formatDateTime(row.created_at),
      by: actorNames.get(row.actor_id) ?? "Barangay Office",
    });
  }
  return grouped;
}

export function AdminProvider({ children }) {
  const { user, restored, login, logout } = useApp();

  const admin = useMemo(() => (user && STAFF_ROLES.includes(user.role) ? user : null), [user]);
  const adminRestored = restored;
  const adminIdRef = useRef(null);
  adminIdRef.current = admin?.id ?? null;

  const [residents, setResidents] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [reports, setReports] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [timelines, setTimelines] = useState({});
  const [actorNames, setActorNames] = useState(new Map());

  // feedback/transactions: real tables, added Oct 10 as a scope decision
  // (add to schema rather than cut these screens — see CLAUDE.md "Pending
  // migrations"). Until the migration is applied in Supabase, fetches here
  // will error — that's expected, not a bug.
  const [feedback, setFeedback] = useState([]);
  const [transactions, setTransactions] = useState([]);
  // FR-06: admin-only roster of staff/admin accounts.
  const [staffAccounts, setStaffAccounts] = useState([]);
  // FR-07: admin-only document type catalog.
  const [documentTypes, setDocumentTypes] = useState([]);

  const fetchFeedback = useCallback(async () => {
    const { data, error } = await supabase
      .from("feedback")
      .select("*, resident:profiles!resident_id(id, full_name)")
      .order("submitted_at", { ascending: false });
    if (error) {
      console.error("Failed to load feedback", error);
      return;
    }
    setFeedback((data ?? []).map(toFeedback));
  }, []);

  const fetchTransactions = useCallback(async () => {
    const { data, error } = await supabase
      .from("transactions")
      .select(
        "*, document_requests(id, reference_number, purpose, status, submitted_at, document_types(name), resident:profiles!resident_id(full_name))",
      )
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Failed to load transactions", error);
      return;
    }
    setTransactions((data ?? []).map(toTransaction));
  }, []);

  // category/subject/message/rating from the resident's form; id/status/
  // submitted_at/resident are set by the DB (default + RLS scopes resident_id).
  const addFeedback = useCallback(
    async ({ category, subject, message, rating }) => {
      if (!user) return { ok: false };
      const { data, error } = await supabase
        .from("feedback")
        .insert({ resident_id: user.id, category, subject, message, rating })
        .select("*, resident:profiles!resident_id(id, full_name)")
        .single();
      if (error) {
        console.error("Failed to submit feedback", error);
        return { ok: false, error: GENERIC_SAVE_ERROR };
      }
      const item = toFeedback(data);
      setFeedback((items) => [item, ...items]);
      return { ok: true, item };
    },
    [user],
  );

  const markFeedback = useCallback(
    async (id) => {
      const { error } = await supabase.from("feedback").update({ status: "Reviewed" }).eq("id", id);
      if (error) {
        console.error("Failed to update feedback", error);
        return { ok: false, error: GENERIC_SAVE_ERROR };
      }
      setFeedback((items) =>
        items.map((item) => (item.id === id ? { ...item, status: "Reviewed" } : item)),
      );
      await logAction("Feedback marked reviewed", "feedback", id);
      return { ok: true };
    },
    // logAction is defined further below but stable (empty dep array), so
    // referencing it here before its declaration is safe at call time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // newStatus is "Paid" or "Refunded" (the only two the UI offers — "No Fee"
  // and "Unpaid" are starting states set by the handle_new_document_request
  // trigger, never written here). Paying generates a sample receipt number;
  // refunding keeps the existing receipt so the record stays traceable.
  // FR-21: "allow staff to record the fee paid and the official receipt
  // number for a request." `details` is required (and receiptNumber
  // required within it) on a "Paid" transition — this used to auto-generate
  // a fake `OR-######` receipt number instead of letting staff enter the
  // real one off the physical receipt, which didn't actually meet FR-21 (the
  // system was inventing the record, not staff). `amount` lets staff record
  // what was actually collected (e.g. a partial/adjusted fee) separately
  // from `document_types.fee`, the request's standard fee.
  const recordPayment = useCallback(
    async (rawRequestId, newStatus, details = {}) => {
      const target = transactions.find((t) => t.rawRequestId === rawRequestId);
      if (!target || !adminIdRef.current) return { ok: false, error: "Transaction not found." };
      const patch = { status: newStatus, recorded_by: adminIdRef.current };
      if (newStatus === "Paid") {
        if (!details.receiptNumber?.trim()) {
          return { ok: false, error: "Official receipt number is required." };
        }
        patch.paid_at = new Date().toISOString();
        patch.method = details.method?.trim() || "Cash";
        patch.receipt_number = details.receiptNumber.trim();
        if (details.amount !== undefined && details.amount !== "") {
          patch.amount = Number(details.amount);
        }
      }
      const { error } = await supabase
        .from("transactions")
        .update(patch)
        .eq("document_request_id", rawRequestId);
      if (error) {
        console.error("Failed to record payment", error);
        return { ok: false, error: GENERIC_SAVE_ERROR };
      }
      await fetchTransactions();
      await logAction(`Payment ${newStatus.toLowerCase()}`, "transactions", rawRequestId);
      return { ok: true };
    },
    // logAction/fetchTransactions are declared below but stable; see note on
    // markFeedback above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transactions],
  );

  const loginAdmin = useCallback(
    async (email, password) => {
      const result = await login(email, password);
      if (!result.ok) return false;
      if (STAFF_ROLES.includes(result.role)) return true;
      await logout();
      return false;
    },
    [login, logout],
  );
  const logoutAdmin = useCallback(() => logout(), [logout]);
  const updateAdmin = useCallback(() => {
    // Admin profile edits go through the resident profile flow (same
    // `profiles` row) — nothing admin-specific to store here.
  }, []);

  const fetchResidents = useCallback(async () => {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("role", "resident")
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Failed to load residents", error);
      return;
    }
    setResidents(await Promise.all((data ?? []).map(toResident)));
  }, []);

  const fetchStaffAccounts = useCallback(async () => {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .in("role", STAFF_ROLES)
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Failed to load staff accounts", error);
      return;
    }
    setStaffAccounts((data ?? []).map(toStaffAccount));
  }, []);

  // FR-07: the admin-managed catalog behind request-document.jsx's dropdown.
  const fetchDocumentTypes = useCallback(async () => {
    const { data, error } = await supabase
      .from("document_types")
      .select("*")
      .order("name", { ascending: true });
    if (error) {
      console.error("Failed to load document types", error);
      return;
    }
    setDocumentTypes((data ?? []).map(toDocumentType));
  }, []);

  const fetchDocuments = useCallback(async () => {
    const { data, error } = await supabase
      .from("document_requests")
      .select(
        "*, document_types(name, fee, validity_days), resident:profiles!resident_id(id, full_name, date_of_birth, address, contact_number, email), proofs(file_path, proof_type), certificates(pdf_path)",
      )
      .order("submitted_at", { ascending: false });
    if (error) {
      console.error("Failed to load document requests", error);
      return;
    }
    setDocuments(await Promise.all((data ?? []).map(toDocument)));
  }, []);

  const fetchReports = useCallback(async () => {
    const { data, error } = await supabase
      .from("problem_reports")
      .select("*, resident:profiles!resident_id(id, full_name, contact_number, email)")
      .order("submitted_at", { ascending: false });
    if (error) {
      console.error("Failed to load problem reports", error);
      return;
    }
    setReports(await Promise.all((data ?? []).map(toAdminReport)));
  }, []);

  const fetchAnnouncements = useCallback(async () => {
    const { data, error } = await supabase
      .from("announcements")
      .select("*")
      .order("published_at", { ascending: false });
    if (error) {
      console.error("Failed to load announcements", error);
      return;
    }
    setAnnouncements((data ?? []).map(toAnnouncement));
  }, []);

  const fetchAuditLog = useCallback(async () => {
    const { data, error } = await supabase
      .from("audit_log")
      .select("*")
      .order("created_at", { ascending: true })
      .limit(500);
    if (error) {
      console.error("Failed to load audit log", error);
      return;
    }
    const actorIds = [...new Set((data ?? []).map((r) => r.actor_id).filter(Boolean))];
    let names = new Map();
    if (actorIds.length) {
      const { data: actors } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", actorIds);
      names = new Map((actors ?? []).map((a) => [a.id, a.full_name]));
    }
    setActorNames(names);
    setTimelines(groupAuditLog(data ?? [], names));
  }, []);

  // documents/reports are also read by signed-in residents (my-requests.jsx
  // and my-reports.jsx overlay this onto their own useApp() data for a
  // live status) — RLS already scopes a resident's rows down to their own,
  // so this is safe to run for either role, just redundant for a resident
  // (they already have the same rows from barangay-store.jsx).
  useEffect(() => {
    if (!user) return;
    fetchDocuments();
    fetchReports();
    fetchFeedback();
    fetchTransactions();
  }, [user, fetchDocuments, fetchReports, fetchFeedback, fetchTransactions]);

  // The resident-verification queue and the audit log are staff/admin-only
  // (RLS already enforces this — see CLAUDE.md RLS pattern — this just
  // avoids firing the queries for a signed-in resident who has no use for
  // them).
  useEffect(() => {
    if (!admin) return;
    fetchResidents();
    fetchAuditLog();
  }, [admin, fetchResidents, fetchAuditLog]);

  // FR-06 is "Admin creates/deactivates staff accounts" — staff themselves
  // don't get this page, only the admin role.
  useEffect(() => {
    if (admin?.role !== "admin") return;
    fetchStaffAccounts();
  }, [admin, fetchStaffAccounts]);

  // FR-07: same admin-only gate as Staff Accounts — document_types is only
  // ever written from here.
  useEffect(() => {
    if (admin?.role !== "admin") return;
    fetchDocumentTypes();
  }, [admin, fetchDocumentTypes]);

  // Announcements are also read by residents (the /announcements page uses
  // useApp(), not useAdmin() — barangay-store.jsx should query the real
  // announcements table the same way; this fetch here is for the admin
  // Announcements page regardless of role so a signed-in resident viewing
  // /feedback etc. doesn't need the admin role just to mount this provider).
  useEffect(() => {
    fetchAnnouncements();
  }, [fetchAnnouncements]);

  const logAction = useCallback(
    async (action, targetType, targetId) => {
      if (!adminIdRef.current) return;
      const { error } = await supabase.from("audit_log").insert({
        actor_id: adminIdRef.current,
        action,
        target_type: targetType,
        target_id: targetId,
      });
      if (error) console.error("Failed to write audit log", error);
      else await fetchAuditLog();
    },
    [fetchAuditLog],
  );

  // updates: { status?: 'verified'|'rejected', remarks?: string,
  // residentSince?: string|null }. FR-01 now collects resident_since as a
  // self-reported date at registration; BR-02's 6-month eligibility rule
  // runs off this same column, so staff gets to confirm/correct it here
  // (ResidentVerificationPage) against barangay records before approving —
  // same review step as checking the uploaded proof of residency. Falls
  // back to today's date only if it's somehow still empty at approval.
  const updateResident = useCallback(
    async (id, updates) => {
      const target = residents.find((r) => r.id === id);
      if (!target) return { ok: false, error: "Resident not found." };
      const patch = {};
      if (updates.remarks !== undefined) patch.verification_note = updates.remarks;
      if (updates.residentSince !== undefined) patch.resident_since = updates.residentSince;
      if (updates.status === "Verified") {
        patch.verification_status = "verified";
        if (!updates.residentSince && !target.residentSince) {
          patch.resident_since = new Date().toISOString().slice(0, 10);
        }
      } else if (updates.status === "Rejected") {
        patch.verification_status = "rejected";
      }
      const { error } = await supabase.from("profiles").update(patch).eq("id", target.rawId);
      if (error) {
        // Caught here, not swallowed: without this, the caller (e.g.
        // ResidentVerificationPage.decide()) would go on to show its own
        // "Verified"/"Rejected" success message even though nothing was
        // actually saved — a resident's account would stay stuck pending
        // with no one aware the decision never took effect.
        console.error("Failed to update resident verification", error);
        return { ok: false, error: GENERIC_SAVE_ERROR };
      }
      await fetchResidents();
      if (updates.status) {
        await logAction(`Resident ${updates.status.toLowerCase()}`, "profiles", target.rawId);
        // FR-25: email the resident about the decision, on top of the
        // in-system notification (FR-20). Never awaited into the main
        // flow failing — see sendStatusEmail's own try/catch.
        sendStatusEmail({
          to: target.email,
          name: target.name,
          ...verificationStatusEmail({ status: updates.status }),
        });
      } else if (updates.remarks !== undefined) {
        await logAction("Verification note updated", "profiles", target.rawId);
      }
      return { ok: true };
    },
    [residents, fetchResidents, logAction],
  );

  // FR-06: admin creates a staff/admin account. Uses a throwaway, isolated
  // Supabase client to run the normal sign-up (see
  // supabaseProvisionClient.js for why) so the admin's own session is never
  // touched, then — back on the admin's own client, which already has
  // update rights on any profiles row — promotes the resulting profile
  // (handle_new_user() always creates it as role: 'resident') to the
  // chosen role. profiles requires full_name/date_of_birth/address (one
  // unified Account class per the Class Diagram), so the form collects the
  // same fields registration does, plus role and a temp password.
  const createStaffAccount = useCallback(
    async ({ fullName, email, password, role, address, birthday, contact }) => {
      const provisionClient = createProvisionClient();
      const { data, error } = await provisionClient.auth.signUp({
        email: String(email).trim(),
        password,
        options: {
          data: {
            full_name: fullName,
            date_of_birth: birthday,
            address,
            resident_since: null,
            contact_number: contact ?? "",
          },
        },
      });
      await provisionClient.auth.signOut();
      if (error) {
        return {
          ok: false,
          error:
            error.code === "user_already_exists"
              ? "This email is already registered."
              : GENERIC_SAVE_ERROR,
        };
      }
      if (data.user && data.user.identities?.length === 0) {
        return { ok: false, error: "This email is already registered." };
      }
      const { error: promoteError } = await supabase
        .from("profiles")
        .update({ role, is_active: true })
        .eq("owner_id", data.user.id);
      if (promoteError) {
        console.error("Failed to assign staff role", promoteError);
        return {
          ok: false,
          error:
            "Account was created but could not be assigned a staff role. Check the Supabase Table Editor.",
        };
      }
      await fetchStaffAccounts();
      await logAction(`Created ${role} account: ${fullName}`, "profiles", data.user.id);
      return { ok: true };
    },
    [fetchStaffAccounts, logAction],
  );

  // FR-06: deactivate/reactivate — blocks sign-in (see login()/syncSession()
  // in barangay-store.jsx), does not delete the account.
  const toggleStaffActive = useCallback(
    async (profileId, isActive) => {
      const { error } = await supabase
        .from("profiles")
        .update({ is_active: isActive })
        .eq("id", profileId);
      if (error) {
        console.error("Failed to update staff account status", error);
        return { ok: false, error: GENERIC_SAVE_ERROR };
      }
      setStaffAccounts((items) =>
        items.map((item) => (item.id === profileId ? { ...item, isActive } : item)),
      );
      await logAction(
        isActive ? "Staff account reactivated" : "Staff account deactivated",
        "profiles",
        profileId,
      );
      return { ok: true };
    },
    [logAction],
  );

  // FR-07: "defining document types... including required proofs,
  // validity period, and fee." fee/validityDays/minimumResidencyMonths
  // come in as strings from <input> elements, so this always coerces
  // before hitting numeric/int columns.
  const createDocumentType = useCallback(
    async ({ name, requiredProofs, validityDays, fee, minimumResidencyMonths }) => {
      const { data, error } = await supabase
        .from("document_types")
        .insert({
          name: name.trim(),
          required_proofs: requiredProofs.trim(),
          validity_days: Number(validityDays),
          fee: Number(fee) || 0,
          minimum_residency_months: minimumResidencyMonths ? Number(minimumResidencyMonths) : null,
        })
        .select("*")
        .single();
      if (error) {
        console.error("Failed to create document type", error);
        return {
          ok: false,
          error:
            error.code === "23505"
              ? "A document type with this name already exists."
              : GENERIC_SAVE_ERROR,
        };
      }
      setDocumentTypes((items) =>
        [...items, toDocumentType(data)].sort((a, b) => a.name.localeCompare(b.name)),
      );
      await logAction(`Added document type: ${name}`, "document_types", data.id);
      return { ok: true };
    },
    [logAction],
  );

  const updateDocumentType = useCallback(
    async (id, { name, requiredProofs, validityDays, fee, minimumResidencyMonths }) => {
      const { data, error } = await supabase
        .from("document_types")
        .update({
          name: name.trim(),
          required_proofs: requiredProofs.trim(),
          validity_days: Number(validityDays),
          fee: Number(fee) || 0,
          minimum_residency_months: minimumResidencyMonths ? Number(minimumResidencyMonths) : null,
        })
        .eq("id", id)
        .select("*")
        .single();
      if (error) {
        console.error("Failed to update document type", error);
        return {
          ok: false,
          error:
            error.code === "23505"
              ? "A document type with this name already exists."
              : GENERIC_SAVE_ERROR,
        };
      }
      setDocumentTypes((items) =>
        items
          .map((item) => (item.id === id ? toDocumentType(data) : item))
          .sort((a, b) => a.name.localeCompare(b.name)),
      );
      await logAction(`Updated document type: ${name}`, "document_types", id);
      return { ok: true };
    },
    [logAction],
  );

  // updates: { status?: one of DOCUMENT_STATUSES, remarks?: string,
  // releasedTo?: string }. decision_reason is the one general-purpose
  // admin-note column document_requests has, so "remarks" in the UI maps
  // to it. Reaching "Ready for pickup" also issues the certificate row
  // (FR/BR on certificates table). releasedTo (-> released_to) captures
  // who actually claimed the document on the "Released" transition, same
  // written-record pattern as rejection reasons and payment receipts.
  const updateDocument = useCallback(
    async (id, updates) => {
      const target = documents.find((d) => d.id === id);
      if (!target || !adminIdRef.current) return { ok: false, error: "Request not found." };
      const patch = {};
      if (updates.remarks !== undefined) patch.decision_reason = updates.remarks;
      if (updates.releasedTo !== undefined) patch.released_to = updates.releasedTo || null;
      if (updates.status) {
        patch.status = updates.status;
        patch.reviewed_by = adminIdRef.current;
        patch.decided_at = new Date().toISOString();
      }
      const { error } = await supabase
        .from("document_requests")
        .update(patch)
        .eq("id", target.rawId);
      if (error) {
        // See the matching comment in updateResident() above — without
        // this, DocumentRequestsWorkspace would still show "approved"/
        // "rejected" even though the database write failed.
        console.error("Failed to update document request", error);
        return { ok: false, error: GENERIC_SAVE_ERROR };
      }
      if (updates.status === "Ready for pickup") {
        const issue = new Date();
        const validUntil = new Date(issue);
        validUntil.setDate(validUntil.getDate() + (target.validityDays ?? 180));
        const issueDateStr = issue.toISOString().slice(0, 10);
        const validUntilStr = validUntil.toISOString().slice(0, 10);

        // FR-13: generate the actual certificate PDF (pdf-lib, entirely
        // client-side — no backend needed) and store only its path, never
        // the bytes themselves, in the certificates row (see CLAUDE.md
        // "File handling"). A PDF failure shouldn't block the status
        // change itself — staff can still see the request moved forward,
        // and the certificate row is still issued with pdf_path left
        // null rather than silently dropping the whole update.
        let pdfPath = null;
        try {
          const bytes = await buildCertificatePdf({
            referenceNumber: target.id,
            documentType: target.type,
            applicantName: target.resident,
            applicantAddress: target.address,
            purpose: target.purpose,
            issueDate: issueDateStr,
            validUntil: validUntilStr,
            preparedBy: admin?.fullName ?? "Barangay Staff",
            isForMinor: target.isForMinor,
            minorName: target.minorName,
          });
          pdfPath = await uploadPdfBytes(BUCKETS.certificates, target.rawId, bytes);
        } catch (pdfError) {
          console.error("Failed to generate/upload certificate PDF", pdfError);
        }

        const { error: certError } = await supabase.from("certificates").insert({
          document_request_id: target.rawId,
          issue_date: issueDateStr,
          valid_until: validUntilStr,
          prepared_by: adminIdRef.current,
          pdf_path: pdfPath,
        });
        if (certError) console.error("Failed to issue certificate record", certError);
      }
      await fetchDocuments();
      if (updates.status) {
        await logAction(`Status changed to ${updates.status}`, "document_requests", target.rawId);
        // FR-25.
        sendStatusEmail({
          to: target.email,
          name: target.resident,
          ...documentStatusEmail({
            referenceNumber: target.id,
            documentType: target.type,
            status: updates.status,
          }),
        });
      } else if (updates.remarks !== undefined)
        await logAction("Remarks updated", "document_requests", target.rawId);
      return { ok: true };
    },
    [documents, fetchDocuments, logAction, admin],
  );

  // updates: { status?: one of REPORT_STATUSES, remarks?: string, priority?:
  // one of REPORT_PRIORITIES, referredTo?: string }
  const updateReport = useCallback(
    async (id, updates) => {
      const target = reports.find((r) => r.id === id);
      if (!target || !adminIdRef.current) return { ok: false, error: "Report not found." };
      const patch = {};
      if (updates.remarks !== undefined) patch.remarks = updates.remarks;
      if (updates.priority !== undefined) patch.priority = updates.priority;
      if (updates.referredTo !== undefined) patch.referred_to = updates.referredTo || null;
      if (updates.status) {
        patch.status = updates.status;
        patch.reviewed_by = adminIdRef.current;
      }
      const { error } = await supabase.from("problem_reports").update(patch).eq("id", target.rawId);
      if (error) {
        // See the matching comment in updateResident() above.
        console.error("Failed to update problem report", error);
        return { ok: false, error: GENERIC_SAVE_ERROR };
      }
      await fetchReports();
      if (updates.status) {
        await logAction(`Status changed to ${updates.status}`, "problem_reports", target.rawId);
        // FR-25.
        sendStatusEmail({
          to: target.email,
          name: target.resident,
          ...reportStatusEmail({
            referenceNumber: target.id,
            type: target.type,
            status: updates.status,
          }),
        });
      } else await logAction("Report updated", "problem_reports", target.rawId);
      return { ok: true };
    },
    [reports, fetchReports, logAction],
  );

  // file is an optional File (image/PDF) from the composer's new file
  // input. Upload is wrapped in try/catch — same approach as FR-02's
  // proof-of-residency upload and FR-13's certificate PDF — so a Storage
  // hiccup doesn't block publishing the announcement text itself; the
  // announcement still goes out, just without the attachment.
  const uploadAnnouncementAttachment = useCallback(async (file) => {
    if (!file) return { path: null, name: null };
    try {
      const path = await uploadFile(BUCKETS.announcementAttachments, adminIdRef.current, file);
      return { path, name: file.name };
    } catch (err) {
      console.error("Failed to upload announcement attachment", err);
      return { path: null, name: null, error: true };
    }
  }, []);

  const addAnnouncement = useCallback(
    async (title, category, description, file) => {
      if (!adminIdRef.current) return { ok: false, error: "Not signed in." };
      const { path: attachmentPath, name: attachmentName } =
        await uploadAnnouncementAttachment(file);
      const { data, error } = await supabase
        .from("announcements")
        .insert({
          title,
          category,
          body: description,
          author_id: adminIdRef.current,
          attachment_path: attachmentPath,
          attachment_name: attachmentName,
        })
        .select("*")
        .single();
      if (error) {
        console.error("Failed to publish announcement", error);
        return { ok: false, error: GENERIC_SAVE_ERROR };
      }
      setAnnouncements((items) => [toAnnouncement(data), ...items]);
      await logAction(`Published announcement: ${title}`, "announcements", data.id);
      return { ok: true };
    },
    [logAction, uploadAnnouncementAttachment],
  );

  // FR-16: "create, edit, and publish announcements" — addAnnouncement
  // above only ever covered create+publish (there's no draft state, every
  // row is published immediately). This is the missing "edit" half.
  //
  // file: a new File to upload and attach (replaces any existing one).
  // removeAttachment: true clears the existing attachment with no
  // replacement. Passing neither leaves the current attachment as-is.
  const updateAnnouncement = useCallback(
    async (id, title, category, description, file, removeAttachment = false) => {
      const updates = { title, category, body: description };
      if (file) {
        const { path: attachmentPath, name: attachmentName } =
          await uploadAnnouncementAttachment(file);
        updates.attachment_path = attachmentPath;
        updates.attachment_name = attachmentName;
      } else if (removeAttachment) {
        updates.attachment_path = null;
        updates.attachment_name = null;
      }
      const { data, error } = await supabase
        .from("announcements")
        .update(updates)
        .eq("id", id)
        .select("*")
        .single();
      if (error) {
        console.error("Failed to update announcement", error);
        return { ok: false, error: GENERIC_SAVE_ERROR };
      }
      setAnnouncements((items) =>
        items.map((item) => (item.id === id ? toAnnouncement(data) : item)),
      );
      await logAction(`Edited announcement: ${title}`, "announcements", id);
      return { ok: true };
    },
    [logAction, uploadAnnouncementAttachment],
  );

  // FR-20: in-system status notification for residents. `documents`/
  // `reports` above are already fetched for any signed-in user (RLS scopes
  // a resident to just their own rows — see the comment on fetchDocuments),
  // so this only needs to pick out the statuses a resident would actually
  // want to be told about, not every status.
  const NOTABLE_DOC_STATUSES = useMemo(
    () => ["Approved", "Rejected", "Ready for pickup", "Released", "Cancelled"],
    [],
  );
  const NOTABLE_REPORT_STATUSES = useMemo(
    () => ["In Progress", "Resolved", "Referred", "Closed"],
    [],
  );
  const DOC_NOTIF_MESSAGE = {
    Approved: "Your request has been approved and is being processed.",
    Rejected: "Your request was rejected. Open My Document Requests for the reason.",
    "Ready for pickup": "Your document is ready for pickup at the Barangay Hall.",
    Released: "Your document has been released.",
    Cancelled: "This request has been cancelled.",
  };
  const REPORT_NOTIF_MESSAGE = {
    "In Progress": "Your problem report is now being acted on.",
    Resolved: "Your problem report has been marked resolved.",
    Referred: "Your problem report has been referred to another office.",
    Closed: "Your problem report has been closed.",
  };

  // There's no "read" column anywhere in the schema (and adding one for a
  // notification that's entirely derived from existing status columns
  // would mean a new table just to track read/unread). Read state is kept
  // client-side instead, per resident, so a notification a resident has
  // already opened the bell for doesn't keep re-appearing as unread — but
  // a NEW status change on the same request always does, since the key
  // below includes the status itself.
  const [seenNotificationKeys, setSeenNotificationKeys] = useState(() => new Set());
  useEffect(() => {
    if (!user?.id) {
      setSeenNotificationKeys(new Set());
      return;
    }
    try {
      const stored = JSON.parse(localStorage.getItem(`eb-notifications-seen-${user.id}`) ?? "[]");
      setSeenNotificationKeys(new Set(stored));
    } catch {
      setSeenNotificationKeys(new Set());
    }
  }, [user?.id]);

  const notifications = useMemo(() => {
    if (!user) return [];
    const docNotifs = documents
      .filter((d) => d.resident === user.fullName && NOTABLE_DOC_STATUSES.includes(d.status))
      .map((d) => {
        const key = `doc:${d.rawId}:${d.status}`;
        return {
          id: key,
          resident: user.fullName,
          documentType: d.type,
          requestId: d.id,
          date: d.updatedAt ?? d.date,
          message: DOC_NOTIF_MESSAGE[d.status] ?? `Status updated to ${d.status}.`,
          read: seenNotificationKeys.has(key),
        };
      });
    const reportNotifs = reports
      .filter((r) => r.resident === user.fullName && NOTABLE_REPORT_STATUSES.includes(r.status))
      .map((r) => {
        const key = `report:${r.rawId}:${r.status}`;
        return {
          id: key,
          resident: user.fullName,
          documentType: r.type,
          requestId: r.id,
          date: r.updatedAt ?? r.date,
          message: REPORT_NOTIF_MESSAGE[r.status] ?? `Status updated to ${r.status}.`,
          read: seenNotificationKeys.has(key),
        };
      });
    return [...docNotifs, ...reportNotifs].sort((a, b) => (a.date < b.date ? 1 : -1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documents, reports, user, seenNotificationKeys]);

  const markNotificationsRead = useCallback(
    (resident) => {
      if (!user?.id) return;
      setSeenNotificationKeys((prev) => {
        const next = new Set(prev);
        notifications.filter((n) => n.resident === resident).forEach((n) => next.add(n.id));
        try {
          localStorage.setItem(`eb-notifications-seen-${user.id}`, JSON.stringify([...next]));
        } catch {
          // Private/incognito mode or storage disabled — read state just
          // won't persist across reloads, not worth failing the action for.
        }
        return next;
      });
    },
    [notifications, user?.id],
  );

  // Same reasoning as the resident-side seenNotificationKeys above: no
  // schema column for "read," and adminAlerts is derived entirely from
  // live status columns (not a stored notification log), so read state
  // lives client-side per admin. `key` is namespaced by kind so a
  // document and a report that happen to share a display id (`id`,
  // still shown as-is in the popover below) don't collide.
  const [adminSeenKeys, setAdminSeenKeys] = useState(() => new Set());
  useEffect(() => {
    if (!admin?.id) {
      setAdminSeenKeys(new Set());
      return;
    }
    try {
      const stored = JSON.parse(localStorage.getItem(`eb-admin-alerts-seen-${admin.id}`) ?? "[]");
      setAdminSeenKeys(new Set(stored));
    } catch {
      setAdminSeenKeys(new Set());
    }
  }, [admin?.id]);

  const adminAlerts = useMemo(() => {
    const raw = [
      ...documents
        .filter((d) => d.status === "Submitted")
        .map((d) => ({
          id: d.id,
          key: `document:${d.id}`,
          kind: "document",
          title: `New document request: ${d.type}`,
          resident: d.resident,
          at: d.reportedAt,
        })),
      ...reports
        .filter((r) => r.status === "Pending Review")
        .map((r) => ({
          id: r.id,
          key: `report:${r.id}`,
          kind: "report",
          title: `New problem report: ${r.type}`,
          resident: r.resident,
          at: r.reportedAt,
        })),
      ...residents
        .filter((r) => r.status === "Pending Verification")
        .map((r) => ({
          id: r.id,
          key: `registration:${r.id}`,
          kind: "registration",
          title: "New resident registration",
          resident: r.name,
          at: r.submitted,
        })),
    ];
    return raw.map((a) => ({ ...a, read: adminSeenKeys.has(a.key) }));
  }, [documents, reports, residents, adminSeenKeys]);

  // Marks alerts as read — a single kind (AdminShell's useEffect, when the
  // admin leaves that kind's page) or all of them (the bell's "Mark all as
  // read" button). This used to be a no-op (() => {}), so neither of those
  // ever actually did anything — the button and the per-page tracking were
  // both dead.
  const markAdminSeen = useCallback(
    (kind) => {
      if (!admin?.id) return;
      setAdminSeenKeys((prev) => {
        const next = new Set(prev);
        adminAlerts.filter((a) => !kind || a.kind === kind).forEach((a) => next.add(a.key));
        try {
          localStorage.setItem(`eb-admin-alerts-seen-${admin.id}`, JSON.stringify([...next]));
        } catch {
          // Private/incognito mode or storage disabled — same tradeoff as
          // the resident-side read state above.
        }
        return next;
      });
    },
    [admin?.id, adminAlerts],
  );

  const value = useMemo(
    () => ({
      admin,
      adminRestored,
      residents,
      reports,
      documents,
      announcements,
      feedback,
      transactions,
      timelines,
      recordPayment,
      staffAccounts,
      createStaffAccount,
      toggleStaffActive,
      documentTypes,
      createDocumentType,
      updateDocumentType,
      notifications,
      markNotificationsRead,
      adminAlerts,
      markAdminSeen,
      loginAdmin,
      logoutAdmin,
      updateResident,
      updateReport,
      updateDocument,
      markFeedback,
      addFeedback,
      addAnnouncement,
      updateAnnouncement,
      updateAdmin,
    }),
    [
      admin,
      adminRestored,
      residents,
      reports,
      documents,
      announcements,
      feedback,
      transactions,
      timelines,
      recordPayment,
      staffAccounts,
      createStaffAccount,
      toggleStaffActive,
      documentTypes,
      createDocumentType,
      updateDocumentType,
      notifications,
      markNotificationsRead,
      adminAlerts,
      markAdminSeen,
      loginAdmin,
      logoutAdmin,
      updateResident,
      updateReport,
      updateDocument,
      markFeedback,
      addFeedback,
      addAnnouncement,
      updateAnnouncement,
      updateAdmin,
    ],
  );

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

const globalForAdmin = globalThis;
const AdminContext =
  globalForAdmin.__adminContext ?? (globalForAdmin.__adminContext = createContext(null));

export function useAdmin() {
  const value = useContext(AdminContext);
  if (!value) throw new Error("useAdmin must be used inside AdminProvider");
  return value;
}
