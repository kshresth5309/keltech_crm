export type AppRole = "admin" | "management" | "accounts" | "crm_staff" | "legal" | "construction_head";

const piiRoles = new Set<AppRole>(["admin", "management", "accounts"]);
const bookingManagerRoles = new Set<AppRole>(["admin", "management"]);
const receiptManagerRoles = new Set<AppRole>(["admin", "management", "accounts"]);
const collectionViewerRoles = new Set<AppRole>(["admin", "management", "accounts", "crm_staff", "legal"]);
const collectionManagerRoles = new Set<AppRole>(["admin", "management", "crm_staff"]);
const collectionAdminRoles = new Set<AppRole>(["admin", "management"]);
const collectionAllViewerRoles = new Set<AppRole>(["admin", "management", "crm_staff"]);
const collectionAssignedViewerRoles = new Set<AppRole>(["accounts", "legal"]);
const collectionAssignedWorkerRoles = new Set<AppRole>(["admin", "management", "crm_staff", "accounts", "legal"]);
const managementDashboardViewerRoles = new Set<AppRole>(["admin", "management"]);
const constructionViewerRoles = new Set<AppRole>(["admin", "management", "construction_head", "crm_staff"]);
const constructionProgressManagerRoles = new Set<AppRole>(["admin", "management", "construction_head"]);
const constructionConfigurationManagerRoles = new Set<AppRole>(["admin", "management"]);
const crmNotificationViewerRoles = new Set<AppRole>(["admin", "management", "crm_staff", "accounts", "legal"]);
const documentViewerRoles = new Set<AppRole>(["admin", "management", "crm_staff", "accounts", "legal", "construction_head"]);
const documentContributorRoles = new Set<AppRole>(["admin", "management", "crm_staff", "accounts", "legal"]);
const documentDeletionApproverRoles = new Set<AppRole>(["admin", "management"]);
const documentGeneratorViewerRoles = new Set<AppRole>(["admin", "management", "crm_staff", "accounts"]);
const demandDocumentEditorRoles = new Set<AppRole>(["admin", "management", "crm_staff"]);
const demandDocumentReviewerRoles = new Set<AppRole>(["admin", "management"]);
const userManagerRoles = new Set<AppRole>(["admin"]);

const roleLabels: Record<AppRole, string> = {
  admin: "Admin",
  management: "Management",
  accounts: "Accounts",
  crm_staff: "CRM Staff",
  legal: "Legal",
  construction_head: "Construction Head",
};

export function canViewPii(role: AppRole | null | undefined) {
  return role ? piiRoles.has(role) : false;
}

export function canManageBookings(role: AppRole | null | undefined) {
  return role ? bookingManagerRoles.has(role) : false;
}

export function canViewManagementDashboard(role: AppRole | null | undefined) {
  return role ? managementDashboardViewerRoles.has(role) : false;
}

export function canViewConstruction(role: AppRole | null | undefined) {
  return role ? constructionViewerRoles.has(role) : false;
}

export function canManageConstructionProgress(role: AppRole | null | undefined) {
  return role ? constructionProgressManagerRoles.has(role) : false;
}

export function canManageConstructionConfiguration(role: AppRole | null | undefined) {
  return role ? constructionConfigurationManagerRoles.has(role) : false;
}

export function canViewCrmNotifications(role: AppRole | null | undefined) {
  return role ? crmNotificationViewerRoles.has(role) : false;
}

export function canViewDocuments(role: AppRole | null | undefined) {
  return role ? documentViewerRoles.has(role) : false;
}

export function canContributeDocuments(role: AppRole | null | undefined) {
  return role ? documentContributorRoles.has(role) : false;
}

export function canApproveDocumentDeletion(role: AppRole | null | undefined) {
  return role ? documentDeletionApproverRoles.has(role) : false;
}

export function canViewDocumentGenerator(role: AppRole | null | undefined) {
  return role ? documentGeneratorViewerRoles.has(role) : false;
}

export function canEditDemandDocuments(role: AppRole | null | undefined) {
  return role ? demandDocumentEditorRoles.has(role) : false;
}

export function canReviewDemandDocuments(role: AppRole | null | undefined) {
  return role ? demandDocumentReviewerRoles.has(role) : false;
}

export function canManageUsers(role: AppRole | null | undefined) {
  return role ? userManagerRoles.has(role) : false;
}

export function canManageReceipts(role: AppRole | null | undefined) {
  return role ? receiptManagerRoles.has(role) : false;
}

export function canViewCollections(role: AppRole | null | undefined) {
  return role ? collectionViewerRoles.has(role) : false;
}

export function canViewAllCollections(role: AppRole | null | undefined) {
  return role ? collectionAllViewerRoles.has(role) : false;
}

export function canViewAssignedCollections(role: AppRole | null | undefined) {
  return role ? collectionAssignedViewerRoles.has(role) || collectionAllViewerRoles.has(role) : false;
}

export function canManageCollections(role: AppRole | null | undefined) {
  return role ? collectionManagerRoles.has(role) : false;
}

export function canManageCollectionProgress(role: AppRole | null | undefined) {
  return role ? collectionManagerRoles.has(role) : false;
}

export function canManageAssignedCollectionWork(role: AppRole | null | undefined) {
  return role ? collectionAssignedWorkerRoles.has(role) : false;
}

export function canManageAllCollections(role: AppRole | null | undefined) {
  return role ? collectionAdminRoles.has(role) : false;
}

export function roleLabel(role: AppRole | null | undefined) {
  return role ? roleLabels[role] : "Inactive";
}
