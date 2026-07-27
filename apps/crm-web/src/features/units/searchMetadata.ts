import { canViewPii, type AppRole } from "../../lib/roles";
import { supabase } from "../../lib/supabase";

export type UnitSearchMetadata = {
  customer_name_search: string | null;
  customer_mobile_search: string | null;
  customer_email_search: string | null;
  customer_city_search: string | null;
  lender_raw: string | null;
  loan_branch_raw: string | null;
};

export async function fetchUnitSearchMetadata(role: AppRole | null | undefined) {
  const [customers, loans] = await Promise.all([fetchCustomerSearchMetadata(role), fetchLoanSearchMetadata()]);
  const unitIds = new Set([...customers.keys(), ...loans.keys()]);
  const metadata = new Map<string, UnitSearchMetadata>();

  unitIds.forEach((unitId) => {
    metadata.set(unitId, {
      customer_name_search: null,
      customer_mobile_search: null,
      customer_email_search: null,
      customer_city_search: null,
      lender_raw: null,
      loan_branch_raw: null,
      ...customers.get(unitId),
      ...loans.get(unitId),
    });
  });

  return metadata;
}

export async function fetchLoanSearchMetadata() {
  const { data, error } = await supabase.from("loans").select("unit_id,lender_raw,loan_branch_raw");
  if (error) throw error;
  return new Map(
    (data ?? []).map((row) => [
      row.unit_id,
      { lender_raw: row.lender_raw as string | null, loan_branch_raw: row.loan_branch_raw as string | null },
    ]),
  );
}

export function attachUnitSearchMetadata<T extends { unit_id: string }>(
  rows: readonly T[],
  metadata: ReadonlyMap<string, Partial<UnitSearchMetadata>>,
) {
  return rows.map((row) => ({
    ...row,
    customer_name_search: null,
    customer_mobile_search: null,
    customer_email_search: null,
    customer_city_search: null,
    lender_raw: null,
    loan_branch_raw: null,
    ...metadata.get(row.unit_id),
  }));
}

async function fetchCustomerSearchMetadata(role: AppRole | null | undefined) {
  if (canViewPii(role)) {
    const { data, error } = await supabase
      .from("effective_customers_privileged")
      .select("unit_id,name_raw,mobile_raw,email_raw,city_raw");
    if (error) throw error;
    return new Map(
      (data ?? []).map((row) => [
        row.unit_id,
        {
          customer_name_search: row.name_raw as string | null,
          customer_mobile_search: row.mobile_raw as string | null,
          customer_email_search: row.email_raw as string | null,
          customer_city_search: row.city_raw as string | null,
        },
      ]),
    );
  }

  const { data, error } = await supabase
    .from("customer_redactions")
    .select("unit_id,name_masked,mobile_masked,email_masked,city_raw");
  if (error) throw error;
  return new Map(
    (data ?? []).map((row) => [
      row.unit_id,
      {
        customer_name_search: row.name_masked as string | null,
        customer_mobile_search: row.mobile_masked as string | null,
        customer_email_search: row.email_masked as string | null,
        customer_city_search: row.city_raw as string | null,
      },
    ]),
  );
}
