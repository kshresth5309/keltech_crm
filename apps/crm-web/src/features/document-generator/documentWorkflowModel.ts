import type { DemandDocumentType, DevelopmentDemandDraft, DocumentAutofill, DocumentLifecycleState, DocumentValidationState } from "./types";

const editableStates = new Set<DocumentLifecycleState>(["draft", "rejected"]);

export const placeholderGroups = [
  { title: "Letter and customer", fields: [
    ["issue_date", "Letter date"], ["customer_name", "Customer name"], ["customer_address_line_1", "Address line 1"],
    ["customer_address_line_2", "Address line 2"], ["customer_mobile", "Mobile"], ["salutation", "Salutation"],
    ["unit_no", "Unit / flat"], ["floor", "Floor"], ["tower", "Tower / block"],
  ] },
  { title: "Project and letter settings", fields: [
    ["project_name", "Project name"], ["project_address", "Project address"], ["due_pct", "Due percentage"],
    ["payment_days", "Payment period (days)"], ["payment_days_words", "Payment period (words)"],
    ["demand_letter_date", "Original demand date"], ["previous_reminder_dates", "Previous reminder dates"], ["reminder_no", "Reminder number"],
  ] },
  { title: "Demand table", fields: [
    ...[1,2,3,4].flatMap((row) => [[`r${row}_particular`, `Row ${row} milestone`], [`r${row}_pct`, `Row ${row} %`], [`r${row}_demand`, `Row ${row} demand`], [`r${row}_sgst`, `Row ${row} SGST`], [`r${row}_cgst`, `Row ${row} CGST`], [`r${row}_total`, `Row ${row} total`]]),
    ["gst_rate", "GST rate"], ["sgst_rate", "SGST rate"], ["cgst_rate", "CGST rate"],
    ["gross_demand", "Gross demand"], ["gross_sgst", "Gross SGST"], ["gross_cgst", "Gross CGST"], ["gross_total", "Gross total"],
    ["received_base", "Received base"], ["received_sgst", "Received SGST"], ["received_cgst", "Received CGST"], ["received_total", "Received total"],
    ["credit1_date", "Credit 1 date"], ["credit1_pct", "Credit 1 %"], ["credit1_base", "Credit 1 base"], ["credit1_sgst", "Credit 1 SGST"], ["credit1_cgst", "Credit 1 CGST"], ["credit1_total", "Credit 1 total"],
    ["credit2_date", "Credit 2 date"], ["credit2_pct", "Credit 2 %"], ["credit2_base", "Credit 2 base"], ["credit2_sgst", "Credit 2 SGST"], ["credit2_cgst", "Credit 2 CGST"], ["credit2_total", "Credit 2 total"],
    ["net_base", "Net base"], ["net_sgst", "Net SGST"], ["net_cgst", "Net CGST"], ["net_amount", "Net amount"], ["net_amount_words", "Net amount in words"],
  ] },
  { title: "Contact and signatory", fields: [
    ["crm_phone", "CRM phone"], ["signatory_name", "Signatory name"], ["signatory_role", "Signatory role"], ["signatory_phone", "Signatory phone"],
  ] },
] as const;

export function canEditDocumentState(state: DocumentLifecycleState) { return editableStates.has(state); }

export function validateDevelopmentDraft(
  draft: DevelopmentDemandDraft,
  financial?: Pick<DocumentAutofill["financial_summary"], "status" | "messages">,
): { state: DocumentValidationState; messages: string[] } {
  const messages: string[] = [];
  if (financial?.status === "blocked") {
    return { state: "blocked_template", messages: financial.messages.length ? financial.messages : ["Financial source values could not be resolved. Generation is blocked."] };
  }
  for (const [key, label] of [["customer_name","Customer name"],["unit_no","Unit / flat"],["project_name","Project name"],["net_amount","Net amount"]]) {
    if (!draft.values[key]?.trim()) messages.push(`${label} is missing.`);
  }
  if (!draft.bankAccountVersionId) messages.push("Select the bank account to print in the document.");
  if (draft.overrideReason.trim() && draft.overrideReason.trim().length < 8) messages.push("Override reason must be at least 8 characters.");
  if (messages.length) return { state: "incomplete", messages };
  return { state: "warnings", messages: [
    ...(financial?.messages ?? []),
    "Draft DOCX generation is available for internal review.",
    "The calculation is cumulative tax-inclusive dues less receipts. Interest is excluded; approval, numbering, legal sign-off, and issuance remain blocked.",
  ] };
}

export function calculateCumulativeDemand(input: { currentMilestone: number; earlierDues: number; receipts: number }) {
  const currentMilestone = finiteAmount(input.currentMilestone);
  const earlierDues = finiteAmount(input.earlierDues);
  const receipts = Math.max(finiteAmount(input.receipts), 0);
  const cumulativeDue = Math.max(currentMilestone + earlierDues, 0);

  return {
    cumulativeDue,
    previousUnpaid: Math.max(earlierDues - receipts, 0),
    receiptsAppliedToCurrent: Math.min(Math.max(receipts - earlierDues, 0), Math.max(currentMilestone, 0)),
    netDemand: Math.max(cumulativeDue - receipts, 0),
    advanceCredit: Math.max(receipts - cumulativeDue, 0),
    interest: 0,
  };
}

export function buildAutofillValues(data: DocumentAutofill, documentType: DemandDocumentType): Record<string,string> {
  const address = (data.customer.address ?? "").split(/,\s*/);
  const financial = data.financial_summary;
  const values: Record<string,string> = {
    issue_date: new Intl.DateTimeFormat("en-GB").format(new Date()).replaceAll("/","."),
    customer_name: data.customer.name ?? "", customer_address_line_1: address.slice(0,2).join(", "),
    customer_address_line_2: [...address.slice(2), data.customer.city].filter(Boolean).join(", "), customer_mobile: data.customer.mobile ?? "",
    salutation: data.defaults.salutation, unit_no: data.unit_id, floor: data.floor ?? "", tower: data.tower,
    project_name: data.defaults.project_name, project_address: data.defaults.project_address,
    due_pct: data.due_percent == null ? "" : `${formatNumber(data.due_percent)}%`, payment_days: data.defaults.payment_days,
    payment_days_words: data.defaults.payment_days_words, demand_letter_date: "", previous_reminder_dates: "",
    reminder_no: reminderOrdinal(documentType),
    crm_phone: data.defaults.crm_phone, signatory_name: "", signatory_role: "", signatory_phone: data.defaults.crm_phone,
    gst_rate: formatPercent(financial.tax_rate_percent), sgst_rate: formatPercent(financial.sgst_rate_percent), cgst_rate: formatPercent(financial.cgst_rate_percent),
    received_base: formatAmount(financial.received_base), received_sgst: formatAmount(financial.received_sgst), received_cgst: formatAmount(financial.received_cgst), received_total: formatAmount(financial.received_total),
    credit1_date: "",
    credit1_pct: data.payment_plan_rows.length ? formatNumber(data.payment_plan_rows.reduce((sum,row)=>sum+Number(row.due_percent??0),0)) + "%" : "",
    credit1_base: "--", credit1_sgst: formatAmount((financial.input_credit_total??0)/2),
    credit1_cgst: formatAmount((financial.input_credit_total??0)/2), credit1_total: formatAmount(financial.input_credit_total),
    credit2_date: "", credit2_pct: "", credit2_base: "0", credit2_sgst: "0", credit2_cgst: "0", credit2_total: "0",
    gross_demand: formatAmount(financial.base_due_total), gross_sgst: formatAmount((financial.gross_tax_total ?? 0) / 2), gross_cgst: formatAmount((financial.gross_tax_total ?? 0) / 2),
    gross_total: formatAmount(financial.gross_due_total),
    net_base: formatAmount(financial.net_base), net_sgst: formatAmount(financial.net_sgst), net_cgst: formatAmount(financial.net_cgst), net_amount: formatAmount(financial.net_amount),
    net_amount_words: amountInIndianWords(Math.round(financial.net_amount ?? 0)),
  };
  data.payment_plan_rows.slice(-4).forEach((row,index) => {
    const n=index+1;
    values[`r${n}_particular`]=row.milestone ?? "";
    values[`r${n}_pct`]=row.due_percent == null ? "" : `${formatNumber(row.due_percent)}%`;
    values[`r${n}_demand`]=formatAmount(row.base_amount); values[`r${n}_sgst`]=formatAmount(row.sgst_amount); values[`r${n}_cgst`]=formatAmount(row.cgst_amount); values[`r${n}_total`]=formatAmount(row.total_amount);
  });
  for (let n=1;n<=4;n++) for (const suffix of ["particular","pct","demand","sgst","cgst","total"]) values[`r${n}_${suffix}`] ??= "";
  return values;
}

const financialValueKeys = new Set([
  "gst_rate","sgst_rate","cgst_rate","gross_demand","gross_sgst","gross_cgst","gross_total",
  "received_base","received_sgst","received_cgst","received_total","net_base","net_sgst","net_cgst","net_amount","net_amount_words",
  ...[1,2,3,4].flatMap((row)=>["particular","pct","demand","sgst","cgst","total"].map((suffix)=>`r${row}_${suffix}`)),
]);

export function mergeSavedDraftWithAutofill(
  saved: Record<string,string>, data: DocumentAutofill, documentType: DemandDocumentType,
) {
  const autofilled=buildAutofillValues(data,documentType);
  const recoveredNet=data.financial_summary.net_amount ?? 0;
  const savedNet=parseAmount(saved.net_amount);
  const savedGross=parseAmount(saved.gross_total);
  const repaired=recoveredNet>0 && savedNet===0 && savedGross===0;
  const values={...autofilled,...saved};
  if(repaired) for(const key of financialValueKeys) values[key]=autofilled[key] ?? "";
  return {values,repaired};
}

export function materialDraftChanged(before: Record<string, unknown>, after: Record<string, unknown>) {
  return JSON.stringify(sortObject(before)) !== JSON.stringify(sortObject(after));
}

export function activeAllocationTotal(rows: Array<{ state: string; amount: number }>) {
  return rows.filter((row)=>row.state==="confirmed").reduce((sum,row)=>sum+row.amount,0);
}

export function reminderEligibility(input: { issuedAt: string|null; outstandingBalance: number; reminderDays: number; now: Date }) {
  if(!input.issuedAt||input.outstandingBalance<=0) return {eligible:false,dueAt:null};
  const dueAt=new Date(input.issuedAt); dueAt.setUTCDate(dueAt.getUTCDate()+input.reminderDays);
  return {eligible:input.now>=dueAt,dueAt};
}

function formatNumber(value: number) { return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(value); }
function formatAmount(value: number | null | undefined) { return value == null ? "" : formatNumber(value); }
function formatPercent(value: number | null | undefined) { return value == null ? "" : `${formatNumber(value)}%`; }
function parseAmount(value: string | undefined) { const parsed=Number((value??"").replaceAll(",","")); return Number.isFinite(parsed)?parsed:0; }
function reminderOrdinal(type:DemandDocumentType){return ({reminder_1:"First",reminder_2:"Second",reminder_3:"Third"} as Partial<Record<DemandDocumentType,string>>)[type]??"";}
function finiteAmount(value: number) { return Number.isFinite(value) ? value : 0; }
function sortObject(value: unknown): unknown {
  if(Array.isArray(value)) return value.map(sortObject);
  if(value&&typeof value==="object") return Object.fromEntries(Object.entries(value as Record<string,unknown>).sort(([a],[b])=>a.localeCompare(b)).map(([key,item])=>[key,sortObject(item)]));
  return value;
}

function amountInIndianWords(value: number): string {
  if (!value) return "Zero";
  const ones=["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"];
  const tens=["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];
  const under100=(n:number)=>n<20?ones[n]:`${tens[Math.floor(n/10)]}${n%10?` ${ones[n%10]}`:""}`;
  const under1000=(n:number)=>n<100?under100(n):`${ones[Math.floor(n/100)]} Hundred${n%100?` ${under100(n%100)}`:""}`;
  const parts:string[]=[]; let remaining=value;
  for (const [size,label] of [[10000000,"Crore"],[100000,"Lakh"],[1000,"Thousand"]] as const) {
    const part=Math.floor(remaining/size); if(part){parts.push(`${under1000(part)} ${label}`);remaining%=size;}
  }
  if(remaining) parts.push(under1000(remaining));
  return parts.join(" ");
}
