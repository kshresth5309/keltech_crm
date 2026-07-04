import { useQuery } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import type { AppRole } from "../../lib/roles";
import { useUnitDetail, type UnitDetailData } from "../units/api";
import type {
  LedgerDemandRow,
  LedgerPaymentPlanRow,
  LedgerReceiptRow,
  LedgerTab,
  LedgerUnitSummary,
} from "./types";

export function useLedgerSummaries() {
  return useQuery({
    queryKey: ["ledger", "summary"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ledger_unit_summaries")
        .select("*")
        .order("tower", { ascending: true })
        .order("unit_id", { ascending: true });

      if (error) throw error;
      return (data ?? []) as LedgerUnitSummary[];
    },
  });
}

export function useLedgerRows(tab: LedgerTab) {
  return useQuery({
    queryKey: ["ledger", tab],
    enabled: tab !== "summary",
    queryFn: async () => {
      const table = tableForTab(tab);
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .order("tower", { ascending: true })
        .order("unit_id", { ascending: true })
        .order("sequence_no", { ascending: true });

      if (error) throw error;
      if (tab === "demands") return (data ?? []) as LedgerDemandRow[];
      if (tab === "receipts") return (data ?? []) as LedgerReceiptRow[];
      return (data ?? []) as LedgerPaymentPlanRow[];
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
