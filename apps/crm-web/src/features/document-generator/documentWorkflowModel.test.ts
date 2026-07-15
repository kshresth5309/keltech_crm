import { describe, expect, it } from "vitest";
import {
  activeAllocationTotal,
  canEditDocumentState,
  materialDraftChanged,
  reminderEligibility,
  validateDevelopmentDraft,
} from "./documentWorkflowModel";

describe("document workflow foundation", () => {
  it("permits edits only for draft and rejected states", () => {
    expect(canEditDocumentState("draft")).toBe(true);
    expect(canEditDocumentState("rejected")).toBe(true);
    expect(canEditDocumentState("issued")).toBe(false);
  });

  it("always marks the development fixture as template-blocked", () => {
    const result = validateDevelopmentDraft({
      customerDisplayName: "Masked Customer",
      paymentMilestone: "Development milestone",
      manualNote: "",
      overrideReason: "",
    });
    expect(result.state).toBe("blocked_template");
    expect(result.messages.join(" ")).toContain("Approved DOCX template");
  });

  it("detects material changes independent of object key order", () => {
    expect(materialDraftChanged({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(false);
    expect(materialDraftChanged({ a: 1 }, { a: 2 })).toBe(true);
  });

  it("counts confirmed receipt allocations only", () => {
    expect(activeAllocationTotal([
      { state: "confirmed", amount: 25_000 },
      { state: "reversed", amount: 5_000 },
      { state: "confirmed", amount: 10_000 },
    ])).toBe(35_000);
  });

  it("uses issuance rather than draft time for reminder eligibility", () => {
    expect(reminderEligibility({ issuedAt: null, outstandingBalance: 100, reminderDays: 15, now: new Date("2026-08-01") }).eligible).toBe(false);
    expect(reminderEligibility({ issuedAt: "2026-07-01T00:00:00Z", outstandingBalance: 100, reminderDays: 15, now: new Date("2026-07-16T00:00:00Z") }).eligible).toBe(true);
    expect(reminderEligibility({ issuedAt: "2026-07-01T00:00:00Z", outstandingBalance: 0, reminderDays: 15, now: new Date("2026-08-01") }).eligible).toBe(false);
  });
});
