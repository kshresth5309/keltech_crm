import { describe, expect, it } from "vitest";
import { emptyInvestorFilters, investorStatusParts, matchesInvestorFilters, type UnitInvestorDetails } from "./investorDetails";

const entry: UnitInvestorDetails = {
  unit_id: "K1-501",
  investor_name: "Example Investor",
  investor_status_raw: "OC | RC",
  net_payable_inr: 2500.25,
};

describe("investor details", () => {
  it("normalizes display labels without merging with sales status", () => {
    expect(investorStatusParts(" Invester | Security ")).toEqual(["Investor", "Security"]);
    expect(investorStatusParts("0 | RC")).toEqual(["RC"]);
    expect(investorStatusParts("0")).toEqual([]);
  });

  it("combines a normalized name, status component and inclusive payable range", () => {
    const filters = { ...emptyInvestorFilters, name: "example investor", status: "RC", min: "2500.25", max: "2500.25" };
    expect(matchesInvestorFilters(entry, filters)).toBe(true);
    expect(matchesInvestorFilters(entry, { ...filters, name: "Other Investor" })).toBe(false);
    expect(matchesInvestorFilters(entry, { ...filters, status: "Investor" })).toBe(false);
    expect(matchesInvestorFilters(entry, { ...filters, min: "2500.26", max: "" })).toBe(false);
  });

  it("distinguishes absent amounts from zero and requires an amount for ranges", () => {
    const zero = { ...entry, net_payable_inr: 0 };
    expect(matchesInvestorFilters(zero, { ...emptyInvestorFilters, payable: "recorded", max: "0" })).toBe(true);
    expect(matchesInvestorFilters(zero, { ...emptyInvestorFilters, payable: "blank" })).toBe(false);
    expect(matchesInvestorFilters(undefined, { ...emptyInvestorFilters, payable: "blank" })).toBe(true);
    expect(matchesInvestorFilters(undefined, { ...emptyInvestorFilters, max: "0" })).toBe(false);
  });
});
