import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import type {
  DocumentDeletionQueueRow,
  DocumentDraft,
  SaveDocumentResult,
  UnitDocumentHistoryRow,
  UnitDocumentRow,
} from "./types";

export function useDocumentWorkspace(enabled: boolean) {
  return useQuery({
    queryKey: ["documents", "workspace"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("unit_document_workspace")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data ?? []) as UnitDocumentRow[];
    },
  });
}

export function useUnitDocuments(unitId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["unit-documents", unitId],
    enabled: Boolean(unitId && enabled),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("unit_document_workspace")
        .select("*")
        .eq("unit_id", unitId!)
        .neq("document_status", "archived")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as UnitDocumentRow[];
    },
  });
}

export function useDocumentHistory(documentId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["documents", "history", documentId],
    enabled: Boolean(documentId && enabled),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("unit_document_history")
        .select("*")
        .eq("document_id", documentId!)
        .order("version_no", { ascending: false });
      if (error) throw error;
      return (data ?? []) as UnitDocumentHistoryRow[];
    },
  });
}

export function useDocumentDeletionQueue(enabled: boolean) {
  return useQuery({
    queryKey: ["documents", "deletion-queue"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("unit_document_deletion_queue")
        .select("*")
        .order("requested_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as DocumentDeletionQueueRow[];
    },
  });
}

export async function saveDocument(draft: DocumentDraft) {
  const { data, error } = await supabase.rpc("save_unit_document", {
    request: {
      action: draft.documentId ? "update" : "create",
      document_id: draft.documentId,
      unit_id: draft.unitId,
      title: draft.title.trim(),
      category: draft.category,
      document_url: draft.documentUrl.trim(),
      document_status: draft.documentStatus,
      notes: draft.notes.trim() || null,
    },
  });
  if (error) throw error;
  return data as SaveDocumentResult;
}

export async function requestDocumentDeletion(documentId: string) {
  const { data, error } = await supabase.rpc("save_unit_document", {
    request: { action: "request_delete", document_id: documentId },
  });
  if (error) throw error;
  return data as SaveDocumentResult;
}

export async function reviewDocumentDeletion(input: {
  documentId: string;
  requestId: string;
  decision: "approve" | "reject";
  reviewNote?: string;
}) {
  const { data, error } = await supabase.rpc("save_unit_document", {
    request: {
      action: "review_delete",
      document_id: input.documentId,
      request_id: input.requestId,
      decision: input.decision,
      review_note: input.reviewNote?.trim() || null,
    },
  });
  if (error) throw error;
  return data as SaveDocumentResult;
}

export function useRefreshDocuments() {
  const queryClient = useQueryClient();
  return () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ["documents"] }),
    queryClient.invalidateQueries({ queryKey: ["unit-documents"] }),
  ]);
}
