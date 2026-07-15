import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import type { DocumentGeneratorCandidate, DocumentGeneratorContext, GeneratedDocumentWorkspaceRow } from "./types";

export function useDemandActionInbox(enabled: boolean) {
  return useQuery({
    queryKey: ["document-generator", "actions"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from("demand_action_inbox").select("*").order("action_due_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as DocumentGeneratorCandidate[];
    },
  });
}
export function useDemandGeneratorContext(triggerKey: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["document-generator", "context", triggerKey],
    enabled: Boolean(enabled && triggerKey),
    queryFn: async () => {
      const { data, error } = await supabase.from("document_generator_context").select("*").eq("trigger_key", triggerKey!).maybeSingle();
      if (error) throw error;
      return data as DocumentGeneratorContext | null;
    },
  });
}

export function useGeneratedDocument(documentId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["document-generator", "document", documentId],
    enabled: Boolean(enabled && documentId),
    queryFn: async () => {
      const { data, error } = await supabase.from("generated_document_workspace").select("*").eq("document_id", documentId!).maybeSingle();
      if (error) throw error;
      return data as GeneratedDocumentWorkspaceRow | null;
    },
  });
}

export async function createDemandDraft(triggerKey: string, finalValues: Record<string, unknown>) {
  const { data, error } = await supabase.rpc("create_demand_draft", { request: { trigger_key: triggerKey, final_values: finalValues } });
  if (error) throw error;
  return data as { result: "created" | "existing"; demand_case_id: string; document_id: string; version_id?: string; version_no?: number };
}

export async function saveDemandDraft(documentId: string, finalValues: Record<string, unknown>, overrideMap: Record<string, unknown>) {
  const { data, error } = await supabase.rpc("save_generated_document_draft", { request: { document_id: documentId, final_values: finalValues, override_map: overrideMap } });
  if (error) throw error;
  return data as { result: "updated" | "unchanged"; document_id: string; version_id: string; version_no: number };
}

export function useRefreshDocumentGenerator() {
  const client = useQueryClient();
  return () => Promise.all([
    client.invalidateQueries({ queryKey: ["document-generator"] }),
    client.invalidateQueries({ queryKey: ["collections"] }),
    client.invalidateQueries({ queryKey: ["notifications"] }),
  ]);
}
