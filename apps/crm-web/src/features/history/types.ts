export type HistorySourceKind = "imported_evidence" | "operational_edit" | "generated_document_event";

export type HistoryRow = {
  history_id: string;
  source_id: string;
  unit_id: string | null;
  module: string;
  entity_type: string;
  entity_id: string | null;
  action: string;
  occurred_at: string;
  actor_user_id: string | null;
  actor_label: string;
  source_kind: HistorySourceKind;
  source_label: string;
  source_table: string;
  summary: string;
  before_values: Record<string, unknown> | null;
  after_values: Record<string, unknown> | null;
  changed_fields: string[];
  related_path: string | null;
  related_label: string | null;
};

export type HistoryFilters = {
  unit: string;
  module: string;
  entityType: string;
  action: string;
  actor: string;
  dateFrom: string;
  dateTo: string;
};

export type HistoryPageResult = {
  rows: HistoryRow[];
  count: number;
};
