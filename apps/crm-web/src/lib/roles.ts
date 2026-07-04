export type AppRole = "admin" | "management" | "accounts" | "crm_staff" | "legal";

const piiRoles = new Set<AppRole>(["admin", "management", "accounts"]);
const bookingManagerRoles = new Set<AppRole>(["admin", "management"]);
const receiptManagerRoles = new Set<AppRole>(["admin", "management", "accounts"]);

const roleLabels: Record<AppRole, string> = {
  admin: "Admin",
  management: "Management",
  accounts: "Accounts",
  crm_staff: "CRM Staff",
  legal: "Legal",
};

export function canViewPii(role: AppRole | null | undefined) {
  return role ? piiRoles.has(role) : false;
}

export function canManageBookings(role: AppRole | null | undefined) {
  return role ? bookingManagerRoles.has(role) : false;
}

export function canManageReceipts(role: AppRole | null | undefined) {
  return role ? receiptManagerRoles.has(role) : false;
}

export function roleLabel(role: AppRole | null | undefined) {
  return role ? roleLabels[role] : "Inactive";
}
