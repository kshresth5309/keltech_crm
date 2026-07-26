import { useQuery } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import type { ConstructionReportRow, IssuedDemandReportRow, ReceiptReportRow, ReportingUnitRow } from "./types";

async function readAll<T>(view: string, orderColumn: string) {
  const rows: T[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase.from(view).select("*").order(orderColumn).range(from, from + pageSize - 1);
    if (error) throw error;
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export function useManagementReportingUnits(enabled: boolean) {
  return useQuery({ queryKey: ["management-reporting", "units"], enabled, queryFn: () => readAll<ReportingUnitRow>("management_reporting_units", "unit_id") });
}

export function useManagementIssuedDemands(enabled: boolean) {
  return useQuery({ queryKey: ["management-reporting", "demands"], enabled, queryFn: () => readAll<IssuedDemandReportRow>("management_issued_demand_report", "unit_id") });
}

export function useManagementReceipts(enabled: boolean) {
  return useQuery({ queryKey: ["management-reporting", "receipts"], enabled, queryFn: () => readAll<ReceiptReportRow>("management_receipt_report", "receipt_date") });
}

export function useManagementConstruction(enabled: boolean) {
  return useQuery({ queryKey: ["management-reporting", "construction"], enabled, queryFn: () => readAll<ConstructionReportRow>("management_construction_report", "display_order") });
}
