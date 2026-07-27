import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import type { AppRole } from "../../lib/roles";
import {
  buildCancelCollectionFollowUpPayload,
  buildCancelCollectionInteractionPayload,
  buildCollectionCaseUpdatePayload,
  buildCompleteCollectionFollowUpPayload,
  buildCreateCollectionFollowUpPayload,
  buildCreateCollectionInteractionPayload,
  buildUpdateCollectionFollowUpPayload,
  buildUpdateCollectionInteractionPayload,
} from "./collectionWorkflowModel";
import type {
  CollectionAssignableUser,
  CollectionCancellationDraft,
  CollectionCaseHistoryRow,
  CollectionCaseUpdateDraft,
  CollectionConstructionTriggerRow,
  CollectionCompletionDraft,
  CollectionFollowUpDraft,
  CollectionFollowUpHistoryRow,
  CollectionInteractionDraft,
  CollectionInteractionHistoryRow,
  CollectionTimelineEntry,
  CollectionWorklistRow,
} from "./types";
import { mergeConstructionTriggers } from "./constructionTriggerModel";
import { fetchLoanSearchMetadata } from "../units/searchMetadata";

export function useCollectionWorklist(userId: string, role: AppRole | null | undefined) {
  return useQuery({
    queryKey: ["collections", "worklist", userId, role],
    enabled: Boolean(userId && role),
    queryFn: async () => {
      const [{ data, error }, triggers, loans] = await Promise.all([
        supabase
        .from("collection_worklist")
        .select("*")
        .order("is_hot", { ascending: false })
        .order("financial_pending_amount", { ascending: false })
        .order("unit_id", { ascending: true }),
        fetchCollectionConstructionTriggers(),
        fetchLoanSearchMetadata(),
      ]);

      if (error) throw error;
      return mergeConstructionTriggers((data ?? []) as CollectionWorklistRow[], triggers).map((row) => ({
        ...row,
        lender_raw: loans.get(row.unit_id)?.lender_raw ?? null,
        loan_branch_raw: loans.get(row.unit_id)?.loan_branch_raw ?? null,
      }));
    },
  });
}

export function useCollectionConstructionTriggers(unitId: string | null) {
  return useQuery({
    queryKey: ["collections", "construction-triggers", unitId],
    enabled: Boolean(unitId),
    queryFn: () => fetchCollectionConstructionTriggers(unitId!),
  });
}

async function fetchCollectionConstructionTriggers(unitId?: string) {
  const rows: CollectionConstructionTriggerRow[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    let query = supabase
      .from("collection_construction_trigger_workspace")
      .select("*")
      .order("became_eligible_at", { ascending: false })
      .range(from, from + pageSize - 1);
    if (unitId) query = query.eq("unit_id", unitId);
    const { data, error } = await query;
    if (error) throw error;
    const page = (data ?? []) as CollectionConstructionTriggerRow[];
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return rows;
}

export async function saveCollectionConstructionTriggerDisposition(request: {
  trigger_key: string;
  disposition_status: "pending" | "acknowledged" | "dismissed";
  disposition_note?: string;
}) {
  const { data, error } = await supabase.rpc("save_collection_construction_trigger_disposition", { request });
  if (error) throw error;
  return data as string;
}

export function useCollectionAssignableUsers() {
  return useQuery({
    queryKey: ["collections", "assignable-users"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("collection_assignable_users")
        .select("*")
        .order("display_name", { ascending: true });

      if (error) throw error;
      return (data ?? []) as CollectionAssignableUser[];
    },
  });
}

export function useCollectionCaseHistory(unitId: string | null) {
  return useQuery({
    queryKey: ["collections", "case-history", unitId],
    enabled: Boolean(unitId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("collection_case_history")
        .select("*")
        .eq("unit_id", unitId!)
        .order("version_no", { ascending: false });

      if (error) throw error;
      return (data ?? []) as CollectionCaseHistoryRow[];
    },
  });
}

export function useCollectionInteractionHistory(unitId: string | null) {
  return useQuery({
    queryKey: ["collections", "interactions", unitId],
    enabled: Boolean(unitId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("collection_interaction_history")
        .select("*")
        .eq("unit_id", unitId!)
        .order("updated_at", { ascending: false });

      if (error) throw error;
      return (data ?? []) as CollectionInteractionHistoryRow[];
    },
  });
}

export function useCollectionFollowUpHistory(unitId: string | null) {
  return useQuery({
    queryKey: ["collections", "follow-ups", unitId],
    enabled: Boolean(unitId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("collection_follow_up_history")
        .select("*")
        .eq("unit_id", unitId!)
        .order("updated_at", { ascending: false });

      if (error) throw error;
      return (data ?? []) as CollectionFollowUpHistoryRow[];
    },
  });
}

export function useCollectionTimelineHistory(unitId: string | null) {
  return useQuery({
    queryKey: ["collections", "timeline", unitId],
    enabled: Boolean(unitId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("collection_timeline_history")
        .select("*")
        .eq("unit_id", unitId!)
        .order("event_at", { ascending: false })
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data ?? []) as CollectionTimelineEntry[];
    },
  });
}

export function useRefreshCollections() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["collections"] }),
      queryClient.invalidateQueries({ queryKey: ["ledger"] }),
      queryClient.invalidateQueries({ queryKey: ["unit-detail"] }),
      queryClient.invalidateQueries({ queryKey: ["units"] }),
    ]);
}

export async function saveCollectionCaseUpdate(draft: CollectionCaseUpdateDraft) {
  const { data, error } = await supabase.rpc("save_collection_case_update", {
    request: buildCollectionCaseUpdatePayload(draft),
  });

  if (error) throw error;
  return data as string;
}

export async function createCollectionInteraction(draft: CollectionInteractionDraft) {
  const { data, error } = await supabase.rpc("create_collection_interaction", {
    request: buildCreateCollectionInteractionPayload(draft),
  });

  if (error) throw error;
  return data as string;
}

export async function updateCollectionInteraction(draft: CollectionInteractionDraft) {
  const { data, error } = await supabase.rpc("update_collection_interaction", {
    request: buildUpdateCollectionInteractionPayload(draft),
  });

  if (error) throw error;
  return data as string;
}

export async function cancelCollectionInteraction(draft: CollectionCancellationDraft) {
  const { data, error } = await supabase.rpc("cancel_collection_interaction", {
    request: buildCancelCollectionInteractionPayload(draft),
  });

  if (error) throw error;
  return data as string;
}

export async function createCollectionFollowUp(draft: CollectionFollowUpDraft) {
  const { data, error } = await supabase.rpc("create_collection_follow_up", {
    request: buildCreateCollectionFollowUpPayload(draft),
  });

  if (error) throw error;
  return data as string;
}

export async function updateCollectionFollowUp(draft: CollectionFollowUpDraft) {
  const { data, error } = await supabase.rpc("update_collection_follow_up", {
    request: buildUpdateCollectionFollowUpPayload(draft),
  });

  if (error) throw error;
  return data as string;
}

export async function completeCollectionFollowUp(draft: CollectionCompletionDraft) {
  const { data, error } = await supabase.rpc("complete_collection_follow_up", {
    request: buildCompleteCollectionFollowUpPayload(draft),
  });

  if (error) throw error;
  return data as string;
}

export async function cancelCollectionFollowUp(draft: CollectionCancellationDraft) {
  const { data, error } = await supabase.rpc("cancel_collection_follow_up", {
    request: buildCancelCollectionFollowUpPayload(draft),
  });

  if (error) throw error;
  return data as string;
}
