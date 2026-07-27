import { useQuery } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import type { HistoryFilters, HistoryPageResult, HistoryRow } from "./types";

export const HISTORY_PAGE_SIZE = 25;

export function useHistory(filters: HistoryFilters, page: number) {
  return useQuery({
    queryKey: ["history", filters, page],
    queryFn: () => readHistory(filters, page, HISTORY_PAGE_SIZE),
  });
}

export function useUnitHistory(unitId: string | null, limit = 8) {
  return useQuery({
    queryKey: ["history", "unit", unitId, limit],
    enabled: Boolean(unitId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("unified_history")
        .select("*")
        .eq("unit_id", unitId!)
        .order("occurred_at", { ascending: false })
        .order("history_id", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as HistoryRow[];
    },
  });
}

async function readHistory(filters: HistoryFilters, page: number, pageSize: number): Promise<HistoryPageResult> {
  let query = supabase
    .from("unified_history")
    .select("*", { count: "exact" })
    .order("occurred_at", { ascending: false })
    .order("history_id", { ascending: false })
    .range(page * pageSize, page * pageSize + pageSize - 1);

  if (filters.unit.trim()) query = query.ilike("unit_id", `%${filters.unit.trim()}%`);
  if (filters.module) query = query.eq("module", filters.module);
  if (filters.entityType) query = query.eq("entity_type", filters.entityType);
  if (filters.action) query = query.eq("action", filters.action);
  if (filters.actor.trim()) query = query.ilike("actor_label", `%${filters.actor.trim()}%`);
  if (filters.dateFrom) query = query.gte("occurred_at", `${filters.dateFrom}T00:00:00.000Z`);
  if (filters.dateTo) query = query.lte("occurred_at", `${filters.dateTo}T23:59:59.999Z`);

  const { data, error, count } = await query;
  if (error) throw error;
  return { rows: (data ?? []) as HistoryRow[], count: count ?? 0 };
}
