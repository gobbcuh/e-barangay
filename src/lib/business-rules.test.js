// NFR-11: "The business rules enforced by the system, from BR-02 to BR-05,
// shall have automated tests that pass before the demonstration."
//
// These exercise the exact functions request-document.jsx,
// DocumentRequestsWorkspace.jsx, and AdminPages.jsx call at runtime (see
// business-rules.js) — not a reimplementation of the rules, the real one.

import { describe, it, expect } from "vitest";
import {
  monthsResident,
  checkResidencyEligibility,
  checkRequiredProofs,
  checkDuplicatePending,
  checkRejectionReason,
} from "./business-rules";

describe("monthsResident", () => {
  it("returns 0 for no date on file", () => {
    expect(monthsResident(null)).toBe(0);
    expect(monthsResident(undefined)).toBe(0);
    expect(monthsResident("")).toBe(0);
  });

  it("returns 0 for an unparseable date", () => {
    expect(monthsResident("not-a-date")).toBe(0);
  });

  it("counts exactly 6 whole months for a date 6 months ago today", () => {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    const iso = sixMonthsAgo.toISOString().slice(0, 10);
    expect(monthsResident(iso)).toBe(6);
  });

  it("does not round up a partial month", () => {
    const almostSixMonths = new Date();
    almostSixMonths.setMonth(almostSixMonths.getMonth() - 6);
    almostSixMonths.setDate(almostSixMonths.getDate() + 1); // one day short of 6 months
    const iso = almostSixMonths.toISOString().slice(0, 10);
    expect(monthsResident(iso)).toBe(5);
  });
});

// BR-02: "A Certificate of Residency is issued only to a person who has
// resided in the barangay for at least six months."
describe("checkResidencyEligibility (BR-02)", () => {
  it("passes when the document type has no residency requirement", () => {
    const result = checkResidencyEligibility({
      documentName: "Barangay Clearance",
      minimumResidencyMonths: null,
      residentSince: null,
    });
    expect(result.ok).toBe(true);
  });

  it("rejects a resident of less than the required months", () => {
    const oneMonthAgo = new Date();
    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
    const result = checkResidencyEligibility({
      documentName: "Certificate of Residency",
      minimumResidencyMonths: 6,
      residentSince: oneMonthAgo.toISOString().slice(0, 10),
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("6 months");
  });

  it("passes a resident of exactly the required months", () => {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    const result = checkResidencyEligibility({
      documentName: "Certificate of Residency",
      minimumResidencyMonths: 6,
      residentSince: sixMonthsAgo.toISOString().slice(0, 10),
    });
    expect(result.ok).toBe(true);
  });

  it("passes a long-time resident", () => {
    const result = checkResidencyEligibility({
      documentName: "Certificate of Residency",
      minimumResidencyMonths: 6,
      residentSince: "2015-01-01",
    });
    expect(result.ok).toBe(true);
  });
});

// BR-03: "The required proofs for each document type are set by the
// barangay, and a request cannot be submitted without them."
describe("checkRequiredProofs (BR-03)", () => {
  it("passes when the document type requires no proofs", () => {
    const result = checkRequiredProofs({ requiredProofs: "", proofCount: 0 });
    expect(result.ok).toBe(true);
  });

  it("rejects a submission with required proofs but none uploaded", () => {
    const result = checkRequiredProofs({
      requiredProofs: "Valid ID, Proof of residency",
      proofCount: 0,
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("Valid ID");
    expect(result.reason).toContain("Proof of residency");
  });

  it("passes once at least one proof file is attached", () => {
    const result = checkRequiredProofs({ requiredProofs: "Valid ID", proofCount: 1 });
    expect(result.ok).toBe(true);
  });
});

// BR-04: "A resident may have only one pending request per document type."
describe("checkDuplicatePending (BR-04)", () => {
  it("passes with no existing requests", () => {
    const result = checkDuplicatePending({
      documentName: "Barangay Clearance",
      existingRequests: [],
    });
    expect(result.ok).toBe(true);
  });

  it("rejects when the same type is already Submitted", () => {
    const result = checkDuplicatePending({
      documentName: "Barangay Clearance",
      existingRequests: [{ type: "Barangay Clearance", status: "Submitted" }],
    });
    expect(result.ok).toBe(false);
  });

  it("rejects when the same type is already Under review", () => {
    const result = checkDuplicatePending({
      documentName: "Barangay Clearance",
      existingRequests: [{ type: "Barangay Clearance", status: "Under review" }],
    });
    expect(result.ok).toBe(false);
  });

  it("passes when the only existing request of that type was already decided", () => {
    const result = checkDuplicatePending({
      documentName: "Barangay Clearance",
      existingRequests: [
        { type: "Barangay Clearance", status: "Released" },
        { type: "Barangay Clearance", status: "Rejected" },
        { type: "Barangay Clearance", status: "Cancelled" },
      ],
    });
    expect(result.ok).toBe(true);
  });

  it("passes when a different document type is pending", () => {
    const result = checkDuplicatePending({
      documentName: "Barangay Clearance",
      existingRequests: [{ type: "Certificate of Indigency", status: "Submitted" }],
    });
    expect(result.ok).toBe(true);
  });
});

// BR-05: "A rejected verification or request must state a reason." Shared
// by both the document-request and resident-verification reject paths.
describe("checkRejectionReason (BR-05)", () => {
  it("rejects an empty reason", () => {
    expect(checkRejectionReason("").ok).toBe(false);
    expect(checkRejectionReason(undefined).ok).toBe(false);
    expect(checkRejectionReason(null).ok).toBe(false);
  });

  it("rejects a whitespace-only reason", () => {
    expect(checkRejectionReason("   \n  ").ok).toBe(false);
  });

  it("passes a real reason", () => {
    expect(checkRejectionReason("ID photo does not match records on file.").ok).toBe(true);
  });
});
