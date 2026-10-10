// Pure, framework-free implementations of BR-02 through BR-05, pulled out
// of request-document.jsx / DocumentRequestsWorkspace.jsx / AdminPages.jsx
// so they can be unit-tested directly (NFR-11: "the business rules
// enforced by the system, from BR-02 to BR-05, shall have automated tests
// that pass before the demonstration"). The UI components below import
// and call these instead of re-implementing the checks inline, so the
// tested logic is exactly the logic that runs in the app — see
// src/lib/business-rules.test.js.

// document_types.required_proofs is a free-text field (e.g. "Valid ID,
// Proof of residency") — split it for display/validation as a checklist.
export const splitProofs = (value) =>
  String(value ?? "")
    .split(/[,;\n]/)
    .map((p) => p.trim())
    .filter(Boolean);

// FR-09/BR-04: statuses that still count as "pending" for the
// one-pending-request-per-type check.
export const PENDING_STATUSES = ["Submitted", "Under review"];

// Whole months between a date string and now. Null/invalid input is
// treated as "not a resident yet" (0 months) rather than throwing, since a
// resident record predating this field may have no date on file.
export function monthsResident(residentSince) {
  if (!residentSince) return 0;
  const since = new Date(residentSince);
  if (Number.isNaN(since.getTime())) return 0;
  const now = new Date();
  let months = (now.getFullYear() - since.getFullYear()) * 12 + (now.getMonth() - since.getMonth());
  if (now.getDate() < since.getDate()) months -= 1;
  return Math.max(0, months);
}

// BR-02: "A Certificate of Residency is issued only to a person who has
// resided in the barangay for at least six months" — generalized via
// document_types.minimum_residency_months so any document type with a
// residency requirement is covered the same way, not just that one.
// Returns { ok: true } or { ok: false, reason }.
export function checkResidencyEligibility({ documentName, minimumResidencyMonths, residentSince }) {
  if (!minimumResidencyMonths) return { ok: true };
  if (monthsResident(residentSince) >= minimumResidencyMonths) return { ok: true };
  return {
    ok: false,
    reason: `${documentName} requires at least ${minimumResidencyMonths} months of residency in the barangay. Your account doesn't yet meet this.`,
  };
}

// BR-03: "The required proofs for each document type are set by the
// barangay, and a request cannot be submitted without them."
export function checkRequiredProofs({ requiredProofs, proofCount }) {
  const required = splitProofs(requiredProofs);
  if (required.length === 0) return { ok: true };
  if (proofCount > 0) return { ok: true };
  return {
    ok: false,
    reason: `Please upload the required proof(s): ${required.join(", ")}.`,
  };
}

// BR-04: "A resident may have only one pending request per document type."
export function checkDuplicatePending({ documentName, existingRequests }) {
  const hasPending = (existingRequests ?? []).some(
    (r) => r.type === documentName && PENDING_STATUSES.includes(r.status),
  );
  if (!hasPending) return { ok: true };
  return {
    ok: false,
    reason: `You already have a pending ${documentName} request. Please wait for a decision, or cancel it, before submitting another.`,
  };
}

// BR-05: "A rejected verification or request must state a reason." Used by
// both the document-request rejection path (DocumentRequestsWorkspace) and
// the resident-verification rejection path (ResidentVerificationPage) —
// one rule, one implementation, instead of two hand-written copies that
// could drift (which is exactly how the verification side was found
// missing this check earlier in the project).
export function checkRejectionReason(reason) {
  if (String(reason ?? "").trim()) return { ok: true };
  return { ok: false, reason: "A rejection reason is required." };
}
