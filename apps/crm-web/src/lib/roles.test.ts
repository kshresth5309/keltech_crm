import { describe, expect, it } from "vitest";
import { canManageBookings, canViewPii, roleLabel } from "./roles";

describe("role helpers", () => {
  it("allows only privileged roles to read full PII", () => {
    expect(canViewPii("admin")).toBe(true);
    expect(canViewPii("management")).toBe(true);
    expect(canViewPii("accounts")).toBe(true);
    expect(canViewPii("crm_staff")).toBe(false);
    expect(canViewPii("legal")).toBe(false);
  });

  it("renders stable role labels", () => {
    expect(roleLabel("crm_staff")).toBe("CRM Staff");
    expect(roleLabel(null)).toBe("Inactive");
  });

  it("allows only admin and management to create operational bookings in v1", () => {
    expect(canManageBookings("admin")).toBe(true);
    expect(canManageBookings("management")).toBe(true);
    expect(canManageBookings("accounts")).toBe(false);
    expect(canManageBookings("crm_staff")).toBe(false);
    expect(canManageBookings("legal")).toBe(false);
    expect(canManageBookings(null)).toBe(false);
  });
});
