export const documentCategories = [
  "bba",
  "allotment",
  "kyc",
  "demand_letter",
  "receipt",
  "registry",
  "loan",
  "possession",
  "legal",
  "misc",
] as const;

export type DocumentCategory = (typeof documentCategories)[number];
export type DocumentStatus = "active" | "needs_update" | "archived";
export type DocumentDeletionStatus = "pending" | "approved" | "rejected";

export type DocumentDraft = {
  documentId: string | null;
  unitId: string;
  title: string;
  category: DocumentCategory;
  documentUrl: string;
  documentStatus: Exclude<DocumentStatus, "archived">;
  notes: string;
};

export type UnitDocumentRow = {
  document_id: string;
  unit_id: string;
  tower: string;
  floor_raw: string | null;
  version_id: string;
  version_no: number;
  title: string;
  category: DocumentCategory;
  document_url: string;
  document_status: DocumentStatus;
  notes: string | null;
  added_by: string;
  added_by_name: string | null;
  added_at: string;
  updated_by: string;
  updated_by_name: string | null;
  updated_at: string;
  deletion_request_id: string | null;
  deletion_request_status: DocumentDeletionStatus | null;
  deletion_requested_by: string | null;
  deletion_requested_by_name: string | null;
  deletion_requested_at: string | null;
};

export type UnitDocumentHistoryRow = {
  document_id: string;
  unit_id: string;
  version_id: string;
  version_no: number;
  version_status: "active" | "superseded";
  title: string;
  category: DocumentCategory;
  document_url: string;
  document_status: DocumentStatus;
  notes: string | null;
  created_by: string;
  created_by_name: string | null;
  created_at: string;
  superseded_at: string | null;
};

export type DocumentDeletionQueueRow = {
  request_id: string;
  document_id: string;
  unit_id: string;
  tower: string;
  title: string;
  category: DocumentCategory;
  document_status: DocumentStatus;
  request_status: DocumentDeletionStatus;
  requested_by: string;
  requested_by_name: string | null;
  requested_at: string;
  reviewed_by: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  review_note: string | null;
};

export type SaveDocumentResult = {
  result: "created" | "updated" | "unchanged" | "deletion_requested" | "deletion_approved" | "deletion_rejected";
  document_id: string;
  version_no?: number;
  request_id?: string;
};
