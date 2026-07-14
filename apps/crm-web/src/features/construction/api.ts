import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import { buildProgressPayload } from "./constructionWorkflowModel";
import type {
  ConstructionHistoryRow,
  ConstructionMilestoneCatalogRow,
  ConstructionPaymentPlanMappingRow,
  ConstructionProgressDraft,
  ConstructionProgressResult,
  ConstructionWorkspaceRow,
} from "./types";

export function useConstructionMilestoneCatalog(enabled: boolean) {
  return useQuery({
    queryKey: ["construction", "milestone-catalog"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("construction_milestone_catalog")
        .select("*")
        .order("display_order", { ascending: true })
        .order("milestone_label", { ascending: true });
      if (error) throw error;
      return (data ?? []) as ConstructionMilestoneCatalogRow[];
    },
  });
}

export function useConstructionWorkspace(enabled: boolean) {
  return useQuery({
    queryKey: ["construction", "workspace"],
    enabled,
    queryFn: async () => {
      const rows: ConstructionWorkspaceRow[] = [];
      const pageSize = 1000;
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from("construction_progress_workspace")
          .select("*")
          .order("display_order", { ascending: true })
          .order("tower", { ascending: true })
          .order("unit_id", { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        const page = (data ?? []) as ConstructionWorkspaceRow[];
        rows.push(...page);
        if (page.length < pageSize) break;
      }
      return rows;
    },
  });
}

export function useConstructionHistory(unitId: string | null, milestoneId: string | null) {
  return useQuery({
    queryKey: ["construction", "history", unitId, milestoneId],
    enabled: Boolean(unitId && milestoneId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("construction_progress_history")
        .select("*")
        .eq("unit_id", unitId!)
        .eq("milestone_id", milestoneId!)
        .order("version_no", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ConstructionHistoryRow[];
    },
  });
}

export function useConstructionPaymentMappings(enabled: boolean) {
  return useQuery({
    queryKey: ["construction", "payment-mappings"],
    enabled,
    queryFn: async () => {
      const rows: ConstructionPaymentPlanMappingRow[] = [];
      const pageSize = 1000;
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await supabase
          .from("construction_payment_plan_mapping_review")
          .select("*")
          .order("tower", { ascending: true })
          .order("unit_id", { ascending: true })
          .order("sequence_no", { ascending: true })
          .range(from, from + pageSize - 1);
        if (error) throw error;
        const page = (data ?? []) as ConstructionPaymentPlanMappingRow[];
        rows.push(...page);
        if (page.length < pageSize) break;
      }
      return rows;
    },
  });
}

export function useRefreshConstruction() {
  const client = useQueryClient();
  return () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["construction"] }),
      client.invalidateQueries({ queryKey: ["collections"] }),
      client.invalidateQueries({ queryKey: ["ledger"] }),
      client.invalidateQueries({ queryKey: ["dashboard"] }),
      client.invalidateQueries({ queryKey: ["unit-detail"] }),
    ]);
}

export async function recordConstructionProgress(draft: ConstructionProgressDraft) {
  const { data, error } = await supabase.rpc("record_construction_progress", {
    request: buildProgressPayload(draft),
  });
  if (error) throw error;
  return data as ConstructionProgressResult;
}

export async function saveConstructionMilestone(request: {
  milestone_id?: string;
  code?: string;
  label: string;
  description?: string;
  display_order: number;
  is_active: boolean;
  collection_relevant: boolean;
  change_note?: string;
}) {
  const { data, error } = await supabase.rpc("save_construction_milestone", { request });
  if (error) throw error;
  return data as string;
}

export async function reviewConstructionPaymentLink(request: {
  payment_plan_source_kind: "imported_excel" | "operational_booking";
  payment_plan_row_id: string;
  milestone_id: string;
  review_status: "suggested" | "approved" | "rejected";
  match_method: "exact_rule" | "normalized_rule" | "manual";
  confidence: "exact" | "inferred" | "manual_review" | "unparsed";
  review_note?: string;
}) {
  const { data, error } = await supabase.rpc("review_construction_payment_link", { request });
  if (error) throw error;
  return data as string;
}
