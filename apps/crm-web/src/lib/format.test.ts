import { describe, expect, it } from "vitest";
import { formatCurrency, formatDate, formatPercent } from "./format";

describe("format helpers", () => {
  it("formats rupee values for compact CRM tables", () => {
    expect(formatCurrency(645230)).toBe("₹6,45,230");
    expect(formatCurrency(null)).toBe("—");
  });

  it("formats dates without throwing on blanks", () => {
    expect(formatDate("2024-03-15")).toBe("15 Mar 2024");
    expect(formatDate(null)).toBe("—");
  });

  it("formats percentages with sensible precision", () => {
    expect(formatPercent(19.67)).toBe("19.67%");
    expect(formatPercent(null)).toBe("—");
  });
});
