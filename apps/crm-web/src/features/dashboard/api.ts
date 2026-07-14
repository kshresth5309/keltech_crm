import { useQuery } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import type { CollectionConstructionTriggerRow } from "../collections/types";
import { buildManagementConstructionSnapshot } from "./constructionDashboardModel";
import type {
  ConstructionProgressSummaryRow,
  ManagementCollectionSummary,
  ManagementHotCollectionRow,
  ManagementStaffCollectionSummary,
  ManagementTowerCollectionSummary,
} from "./types";

const emptySummary: ManagementCollectionSummary = {
  pending_amount_total: 0,
  pending_unit_count: 0,
  hot_count: 0,
  overdue_follow_up_count: 0,
  promise_due_count: 0,
  promise_missed_count: 0,
  today_follow_up_count: 0,
  collection_row_count: 0,
  receipts_this_month: 0,
};

export function useManagementCollectionSummary(enabled: boolean) {
  return useQuery({
    queryKey: ["management-dashboard", "collection-summary"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from("management_collection_summary").select("*").maybeSingle();
      if (error) throw error;
      return (data ?? emptySummary) as ManagementCollectionSummary;
    },
  });
}

export function useManagementTowerCollectionSummary(enabled: boolean) {
  return useQuery({
    queryKey: ["management-dashboard", "tower-summary"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("management_tower_collection_summary")
        .select("*")
        .order("pending_amount_total", { ascending: false });

      if (error) throw error;
      return (data ?? []) as ManagementTowerCollectionSummary[];
    },
  });
}

export function useManagementStaffCollectionSummary(enabled: boolean) {
  return useQuery({
    queryKey: ["management-dashboard", "staff-summary"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("management_staff_collection_summary")
        .select("*")
        .order("overdue_follow_up_count", { ascending: false })
        .order("pending_amount_total", { ascending: false });

      if (error) throw error;
      return (data ?? []) as ManagementStaffCollectionSummary[];
    },
  });
}

export function useManagementHotCollectionRows(enabled: boolean) {
  return useQuery({
    queryKey: ["management-dashboard", "hot-rows"],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.from("management_hot_collection_rows").select("*");
      if (error) throw error;
      return (data ?? []) as ManagementHotCollectionRow[];
    },
  });
}

export function useManagementConstructionVisibility(enabled: boolean) {
  return useQuery({
    queryKey: ["management-dashboard", "construction-visibility"],
    enabled,
    queryFn: async () => {
      const [progressResult, triggers] = await Promise.all([
        supabase
          .from("construction_progress_summary")
          .select("*")
          .order("display_order", { ascending: true })
          .order("tower", { ascending: true }),
        readAllConstructionTriggers(),
      ]);
      if (progressResult.error) throw progressResult.error;
      const progress = (progressResult.data ?? []) as ConstructionProgressSummaryRow[];
      return {
        snapshot: buildManagementConstructionSnapshot(progress, triggers),
        triggers,
      };
    },
  });
}

async function readAllConstructionTriggers() {
  const rows: CollectionConstructionTriggerRow[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("collection_construction_trigger_workspace")
      .select("*")
      .order("became_eligible_at", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const page = (data ?? []) as CollectionConstructionTriggerRow[];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
