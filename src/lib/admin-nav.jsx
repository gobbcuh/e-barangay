import {
  ClipboardCheck,
  FileClock,
  FileStack,
  History,
  LayoutDashboard,
  Megaphone,
  MessageSquareText,
  ShieldCheck,
  UserCog,
  UserRoundCheck,
} from "lucide-react";
export const ADMIN_NAV = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, statuses: [] },
  {
    // Must match VERIFICATION_LABEL's output in admin-store.jsx exactly —
    // these are compared against profiles.verification_status's mapped
    // display label, not the raw enum ('pending'/'verified'/'rejected').
    // "Additional Information Required" was removed: there's no 4th
    // verification_status value backing it (the check constraint only
    // allows pending/verified/rejected), so it never matched a real row —
    // a dead filter left over from the original Lovable demo.
    to: "/admin/resident-verification",
    label: "Resident Verification",
    icon: UserRoundCheck,
    statuses: ["Pending Verification", "Verified", "Rejected"],
  },
  {
    // Must match problem_reports.status exactly (REPORT_STATUSES in
    // admin-store.jsx) — was "Pending"/"Under Review"/"Rejected", none of
    // which are real values, so clicking those filters always showed an
    // empty list; "Referred"/"Closed" exist in the data but had no filter
    // link at all. Fixed to the real enum.
    to: "/admin/problem-reports",
    label: "Problem Reports",
    icon: ClipboardCheck,
    statuses: ["Pending Review", "In Progress", "Resolved", "Referred", "Closed"],
  },
  {
    // Must match document_requests.status exactly (DOCUMENT_STATUSES in
    // admin-store.jsx) — was "Pending"/"Under Review"/"Ready for Pickup",
    // none of which are real values (real casing is "Submitted"/"Under
    // review"/"Ready for pickup"), so those three filters always showed an
    // empty list. Fixed to the real enum, plus "Cancelled" for FR-19.
    to: "/admin/document-requests",
    label: "Document Requests",
    icon: FileClock,
    statuses: [
      "Submitted",
      "Under review",
      "Approved",
      "Ready for pickup",
      "Released",
      "Rejected",
      "Cancelled",
    ],
  },
  {
    // "Draft" removed: announcements have no draft state in the schema or
    // data layer — toAnnouncement() in admin-store.jsx hardcodes every row
    // to "Published", so that filter could never match anything.
    to: "/admin/announcements",
    label: "Announcements",
    icon: Megaphone,
    statuses: ["Published"],
  },
  {
    to: "/admin/resident-feedback",
    label: "Resident Feedback",
    icon: MessageSquareText,
    statuses: ["New", "Reviewed"],
  },
  {
    to: "/admin/transaction-history",
    label: "Transaction History",
    icon: History,
    statuses: ["Unpaid", "Paid", "No Fee", "Refunded"],
  },
  // FR-06: "Admin creates/deactivates staff accounts" — admin only, not staff.
  {
    to: "/admin/staff-accounts",
    label: "Staff Accounts",
    icon: UserCog,
    statuses: [],
    roles: ["admin"],
  },
  // FR-07: "Admin defines document types, proofs, validity, fee" — admin
  // only, same gate as Staff Accounts.
  {
    to: "/admin/document-types",
    label: "Document Types",
    icon: FileStack,
    statuses: [],
    roles: ["admin"],
  },
  { to: "/admin/profile", label: "Profile", icon: ShieldCheck, statuses: [] },
];
export const statusSearchSchema = (search) => {
  const value = search["status"];
  return { status: typeof value === "string" && value.trim() ? value : undefined };
};
