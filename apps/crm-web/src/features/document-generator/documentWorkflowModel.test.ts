import { describe, expect, it } from "vitest";
import {
  activeAllocationTotal,
  calculateCumulativeDemand,
  canEditDocumentState,
  buildAutofillValues,
  materialDraftChanged,
  mergeSavedDraftWithAutofill,
  reminderEligibility,
  validateDevelopmentDraft,
} from "./documentWorkflowModel";
import type { DocumentAutofill } from "./types";

const k1Autofill: DocumentAutofill = {
  trigger_key:"trigger",unit_id:"K1-1003",tower:"K1",floor:"10",milestone:"Casting of Super Structure",due_percent:15,
  current_due_amount:939487.5,previous_unpaid_candidate:2921625,candidate_net_demand:3861112.5,
  customer:{name:"Test Customer",mobile:"9999999999",address:"Address, Ghaziabad",city:"Ghaziabad"},
  payment_plan_rows:[
    {sequence_no:1,milestone:"On Booking",due_percent:10,base_amount:596500,sgst_amount:35790,cgst_amount:35790,tax_amount:71580,total_amount:668080,percent_source:"raw_evidence",amount_source:"raw_evidence",requires_review:false},
    {sequence_no:2,milestone:"Within 30 Days",due_percent:50,base_amount:2982500,sgst_amount:178950,cgst_amount:178950,tax_amount:357900,total_amount:3340400,percent_source:"raw_evidence",amount_source:"raw_evidence",requires_review:false},
    {sequence_no:3,milestone:"Casting of Super Structure",due_percent:15,base_amount:894750,sgst_amount:53685,cgst_amount:53685,tax_amount:107370,total_amount:1002120,percent_source:"raw_evidence",amount_source:"raw_evidence",requires_review:false},
  ],
  received_total:836325,
  financial_summary:{status:"ready",messages:[],base_due_total:4473750,tax_rate_percent:5,sgst_rate_percent:6,cgst_rate_percent:6,tax_total:223687.5,gross_tax_rate_percent:12,gross_tax_total:536850,gross_due_total:5010600,effective_tax_total:223687.5,cumulative_due_after_credit:4697437.5,input_credit_rate_percent:7,input_credit_total:313162.5,received_base:796500,received_sgst:19912.5,received_cgst:19912.5,received_total:836325,net_base:3677250,net_sgst:91875,net_cgst:91875,net_amount:3861112.5,advance_credit:0,interest:0,tax_source:"unit_summary_reconciled",gross_tax_source:"latest_positive_basic_demand",receipt_source:"unit_summary"},
  defaults:{project_name:"Kumar Imperial Greens",project_address:"Project address",crm_phone:"9811914750",payment_days:"7",payment_days_words:"Seven",salutation:"Sir"},
  development_only:true,preview_notice:"DRAFT",
};

describe("document workflow foundation", () => {
  it("permits edits only for draft and rejected states", () => {
    expect(canEditDocumentState("draft")).toBe(true);
    expect(canEditDocumentState("rejected")).toBe(true);
    expect(canEditDocumentState("issued")).toBe(false);
  });

  it("allows a complete form to generate a review draft with warnings", () => {
    const result = validateDevelopmentDraft({
      values: { customer_name: "Customer", unit_no: "K3-504", project_name: "Kumar Imperial Greens", net_amount: "27,94,194" },
      overrideReason: "",
      bankAccountVersionId: "21000000-0000-4000-8000-000000000002",
    });
    expect(result.state).toBe("warnings");
    expect(result.messages.join(" ")).toContain("Draft DOCX generation");
  });

  it("requires an explicit bank selection", () => {
    const result = validateDevelopmentDraft({ values: { customer_name: "Customer", unit_no: "K3-504", project_name: "Project", net_amount: "100" }, overrideReason: "", bankAccountVersionId: "" });
    expect(result.messages.join(" ")).toContain("Select the bank account");
  });

  it("maps recovered K1-1003 base, GST, receipts, and net demand into editable fields",()=>{
    const values=buildAutofillValues(k1Autofill,"demand_letter");
    expect(values).toMatchObject({gross_demand:"44,73,750",gross_total:"50,10,600",received_total:"8,36,325",credit1_total:"3,13,162.5",net_amount:"38,61,112.5",gst_rate:"5%",sgst_rate:"6%",r3_particular:"Casting of Super Structure",r3_total:"10,02,120"});
  });

  it("repairs a previously saved all-zero financial snapshot without replacing customer edits",()=>{
    const result=mergeSavedDraftWithAutofill({customer_name:"Corrected Name",gross_total:"0",net_amount:"0",r1_demand:"0"},k1Autofill,"demand_letter");
    expect(result.repaired).toBe(true);
    expect(result.values.customer_name).toBe("Corrected Name");
    expect(result.values.net_amount).toBe("38,61,112.5");
    expect(result.values.r1_demand).toBe("5,96,500");
  });

  it("blocks generation when financial evidence cannot be resolved",()=>{
    const result=validateDevelopmentDraft({values:{customer_name:"Customer",unit_no:"K1-1003",project_name:"Project",net_amount:""},overrideReason:"",bankAccountVersionId:"bank"},{status:"blocked",messages:["GST could not be reconciled."]});
    expect(result).toEqual({state:"blocked_template",messages:["GST could not be reconciled."]});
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

  it("applies receipts left after earlier dues to the current milestone", () => {
    expect(calculateCumulativeDemand({ currentMilestone: 50, earlierDues: 100, receipts: 120 })).toEqual({
      cumulativeDue: 150,
      previousUnpaid: 0,
      receiptsAppliedToCurrent: 20,
      netDemand: 30,
      advanceCredit: 0,
      interest: 0,
    });
  });

  it("floors an overpaid demand at zero and carries advance credit", () => {
    expect(calculateCumulativeDemand({ currentMilestone: 50, earlierDues: 100, receipts: 175 })).toMatchObject({
      netDemand: 0,
      advanceCredit: 25,
      interest: 0,
    });
  });

  it("uses issuance rather than draft time for reminder eligibility", () => {
    expect(reminderEligibility({ issuedAt: null, outstandingBalance: 100, reminderDays: 15, now: new Date("2026-08-01") }).eligible).toBe(false);
    expect(reminderEligibility({ issuedAt: "2026-07-01T00:00:00Z", outstandingBalance: 100, reminderDays: 15, now: new Date("2026-07-16T00:00:00Z") }).eligible).toBe(true);
    expect(reminderEligibility({ issuedAt: "2026-07-01T00:00:00Z", outstandingBalance: 0, reminderDays: 15, now: new Date("2026-08-01") }).eligible).toBe(false);
  });
});
