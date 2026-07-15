import type { DocumentCategory, DocumentDraft, DocumentStatus, UnitDocumentRow } from "./types";

export const documentCategoryLabels: Record<DocumentCategory, string> = {
  bba: "BBA",
  allotment: "Allotment",
  kyc: "KYC",
  demand_letter: "Demand Letter",
  receipt: "Receipt",
  registry: "Registry",
  loan: "Loan",
  possession: "Possession",
  legal: "Legal / Court Document",
  misc: "Miscellaneous",
};

export const documentStatusLabels: Record<DocumentStatus, string> = {
  active: "Active",
  needs_update: "Needs update",
  archived: "Archived",
};

export function createEmptyDocumentDraft(unitId = ""): DocumentDraft {
  return {
    documentId: null,
    unitId,
    title: "",
    category: "misc",
    documentUrl: "",
    documentStatus: "active",
    notes: "",
  };
}

export function createDocumentDraft(row: UnitDocumentRow): DocumentDraft {
  return {
    documentId: row.document_id,
    unitId: row.unit_id,
    title: row.title,
    category: row.category,
    documentUrl: row.document_url,
    documentStatus: row.document_status === "needs_update" ? "needs_update" : "active",
    notes: row.notes ?? "",
  };
}

export function validateDocumentDraft(draft: DocumentDraft) {
  const errors: string[] = [];
  if (!draft.unitId.trim()) errors.push("Choose a unit.");
  if (!draft.title.trim()) errors.push("Enter a document title.");
  if (!isGoogleDocumentUrl(draft.documentUrl)) errors.push("Enter a valid Google Drive or Google Docs HTTPS link.");
  if (draft.title.trim().length > 160) errors.push("Keep the title within 160 characters.");
  if (draft.notes.trim().length > 1000) errors.push("Keep notes within 1000 characters.");
  return errors;
}

export function isGoogleDocumentUrl(value: string) {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && !url.username && !url.password
      && (url.hostname === "drive.google.com" || url.hostname === "docs.google.com");
  } catch {
    return false;
  }
}

export function matchesUnitSearch(unitId: string, query: string) {
  return unitId.toLowerCase().includes(query.trim().toLowerCase());
}
