export type UnitInvestorDetails = {
  unit_id: string;
  investor_name: string | null;
  investor_status_raw: string | null;
  net_payable_inr: number | null;
};

export type InvestorFilters = {
  name: string;
  status: string;
  payable: "all" | "recorded" | "blank";
  min: string;
  max: string;
};

export const emptyInvestorFilters: InvestorFilters = { name: "", status: "", payable: "all", min: "", max: "" };

export function investorStatusParts(raw: string | null | undefined) {
  return (raw ?? "").split("|").map((part) => part.trim()).filter((part) => part && part !== "0")
    .map((part) => /^invester$/i.test(part) ? "Investor" : part);
}

function investorNameKey(value: string | null | undefined) {
  return value?.trim().toLowerCase() ?? "";
}

export function investorNameOptions(rows: readonly UnitInvestorDetails[]) {
  const names = new Map<string, string>();
  for (const row of rows) {
    const label = row.investor_name?.trim();
    if (label && !names.has(investorNameKey(label))) names.set(investorNameKey(label), label);
  }
  return [...names].sort(([, left], [, right]) => left.localeCompare(right));
}

export function matchesInvestorFilters(row: UnitInvestorDetails | undefined, filters: InvestorFilters) {
  if (filters.name && investorNameKey(row?.investor_name) !== filters.name) return false;
  if (filters.status && !investorStatusParts(row?.investor_status_raw).includes(filters.status)) return false;
  const amount = row?.net_payable_inr ?? null;
  if (filters.payable === "recorded" && amount === null) return false;
  if (filters.payable === "blank") return amount === null;
  if (filters.min !== "" && (amount === null || amount < Number(filters.min))) return false;
  if (filters.max !== "" && (amount === null || amount > Number(filters.max))) return false;
  return true;
}

const payableFormat = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export function formatInvestorPayable(amount: number | null) {
  return amount === null ? "Not specified" : payableFormat.format(amount);
}
