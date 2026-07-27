import { useQuery } from "@tanstack/react-query";
import type { AppRole } from "../../lib/roles";
import { supabase } from "../../lib/supabase";
import { useUnitDetail, type UnitDetailData } from "../units/api";
import { attachUnitSearchMetadata, fetchUnitSearchMetadata } from "../units/searchMetadata";
import type { LedgerRow, LedgerTab, LedgerUnitSummary } from "./types";

export function useLedgerSummaries(role: AppRole | null | undefined) {
  return useQuery({
    queryKey: ["ledger", "summary", role],
    enabled: Boolean(role),
    queryFn: async () => {
      const [{ data, error }, metadata] = await Promise.all([
        supabase
          .from("ledger_unit_summaries")
          .select("*")
          .order("tower", { ascending: true })
          .order("unit_id", { ascending: true }),
        fetchUnitSearchMetadata(role),
      ]);

      if (error) throw error;
      return attachUnitSearchMetadata((data ?? []) as LedgerUnitSummary[], metadata) as LedgerUnitSummary[];
    },
  });
}

export function useLedgerRows(tab: LedgerTab, role: AppRole | null | undefined) {
  return useQuery({
    queryKey: ["ledger", tab, role],
    enabled: tab !== "summary" && Boolean(role),
    queryFn: async () => {
      const table = tableForTab(tab);
      const [{ data, error }, metadata] = await Promise.all([
        supabase
          .from(table)
          .select("*")
          .order("tower", { ascending: true })
          .order("unit_id", { ascending: true })
          .order("sequence_no", { ascending: true }),
        fetchUnitSearchMetadata(role),
      ]);

      if (error) throw error;
      return attachUnitSearchMetadata((data ?? []) as LedgerRow[], metadata) as LedgerRow[];
    },
  });
}

export function useLedgerUnitDetail(unitId: string | null, role: AppRole | null | undefined) {
  return useUnitDetail(unitId, role) as ReturnType<typeof useUnitDetail> & { data?: UnitDetailData };
}

function tableForTab(tab: LedgerTab) {
  if (tab === "demands") return "ledger_demand_rows";
  if (tab === "receipts") return "ledger_receipt_rows";
  if (tab === "paymentPlan") return "ledger_payment_plan_rows";
  throw new Error(`No ledger row table for tab ${tab}`);
}
