import { describe, expect, it } from "vitest";
import type { AppRole } from "../../lib/roles";
import { appRoles, capabilitiesForRole, simulatedNavigation, validateSensitiveAccessChange } from "./adminModel";
import type { CapabilityRow } from "./types";

const rows: CapabilityRow[] = appRoles.flatMap((role, roleIndex) => [
  { role, module_key: "units", module_label: "Units", can_view: true, can_edit: role === "admin", can_approve: false, display_order: 20 },
  { role, module_key: "admin", module_label: "Users & Roles", can_view: role === "admin", can_edit: role === "admin", can_approve: role === "admin", display_order: 110 + roleIndex },
]);

describe("admin permission preview", () => {
  it.each(appRoles)("returns only %s capabilities without changing the real role", (role) => {
    const result = capabilitiesForRole(rows, role);
    expect(result).toHaveLength(2);
    expect(result.every((entry) => entry.role === role)).toBe(true);
    expect(simulatedNavigation(rows, role)).toContain("Units");
    expect(simulatedNavigation(rows, role).includes("Users & Roles")).toBe(role === "admin");
  });

  it("gives inactive users no previewed access", () => {
    for (const role of appRoles) expect(capabilitiesForRole(rows, role, false)).toEqual([]);
    expect(capabilitiesForRole(rows, null)).toEqual([]);
  });

  it("requires a meaningful reason and exact email confirmation", () => {
    expect(validateSensitiveAccessChange({ email: "user@example.com", reason: "short", confirmation: "user@example.com" })).toMatch(/reason/i);
    expect(validateSensitiveAccessChange({ email: "user@example.com", reason: "Required access change", confirmation: "other@example.com" })).toMatch(/email/i);
    expect(validateSensitiveAccessChange({ email: "user@example.com", reason: "Required access change", confirmation: "USER@example.com" })).toBeNull();
  });

  it("covers every supported role", () => {
    const expected: AppRole[] = ["admin", "management", "crm_staff", "accounts", "legal", "construction_head"];
    expect(appRoles).toEqual(expected);
  });
});
