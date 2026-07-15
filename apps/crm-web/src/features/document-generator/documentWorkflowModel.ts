import type { DevelopmentDemandDraft, DocumentLifecycleState, DocumentValidationState } from "./types";

const editableStates = new Set<DocumentLifecycleState>(["draft", "rejected"]);

export function canEditDocumentState(state: DocumentLifecycleState) {
  return editableStates.has(state);
}
export function validateDevelopmentDraft(draft: DevelopmentDemandDraft): {
  state: DocumentValidationState;
  messages: string[];
} {
  const messages: string[] = [];
  if (!draft.customerDisplayName.trim()) messages.push("Customer display name is missing.");
  if (!draft.paymentMilestone.trim()) messages.push("Payment milestone is missing.");
  if (draft.overrideReason.trim() && draft.overrideReason.trim().length < 8) {
    messages.push("Override reason must be at least 8 characters.");
  }
  messages.push("Approved DOCX template and placeholder mapping are pending.");
  messages.push("Approved calculation, numbering, legal wording, and reminder rules are pending.");
  return { state: "blocked_template", messages };
}

export function materialDraftChanged(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
) {
  return stableJson(before) !== stableJson(after);
}

export function activeAllocationTotal(
  rows: Array<{ state: "confirmed" | "reversed"; amount: number }>,
) {
  return rows.reduce((total, row) => row.state === "confirmed" ? total + row.amount : total, 0);
}

export function reminderEligibility(input: {
  issuedAt: string | null;
  outstandingBalance: number;
  reminderDays: number | null;
  now: Date;
  isVoided?: boolean;
}) {
  if (!input.issuedAt || input.outstandingBalance <= 0 || input.isVoided || input.reminderDays == null) {
    return { eligible: false, dueAt: null };
  }
  const issuedAt = new Date(input.issuedAt);
  if (Number.isNaN(issuedAt.getTime())) return { eligible: false, dueAt: null };
  const dueAt = new Date(issuedAt.getTime() + input.reminderDays * 86_400_000);
  return { eligible: input.now.getTime() >= dueAt.getTime(), dueAt: dueAt.toISOString() };
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
