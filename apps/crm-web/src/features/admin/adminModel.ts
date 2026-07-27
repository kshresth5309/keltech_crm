import type { AppRole } from "../../lib/roles";
import type { CapabilityRow } from "./types";

export const appRoles: AppRole[] = [
  "admin",
  "management",
  "crm_staff",
  "accounts",
  "legal",
  "construction_head",
];

export function validateSensitiveAccessChange(input: {
  email: string;
  reason: string;
  confirmation: string;
}) {
  if (input.reason.trim().length < 10) return "Enter a reason of at least 10 characters.";
  if (input.confirmation.trim().toLowerCase() !== input.email.trim().toLowerCase()) {
    return "Type the user's email exactly to confirm this access change.";
  }
  return null;
}

export function capabilitiesForRole(rows: CapabilityRow[], role: AppRole | null, isActive = true) {
  if (!role || !isActive) return [];
  return rows
    .filter((row) => row.role === role)
    .sort((left, right) => left.display_order - right.display_order);
}

export function simulatedNavigation(rows: CapabilityRow[], role: AppRole | null, isActive = true) {
  return capabilitiesForRole(rows, role, isActive)
    .filter((row) => row.can_view)
    .map((row) => row.module_label);
}
