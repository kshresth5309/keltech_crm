import { describe, expect, it } from "vitest";
import {
  canManageAllCollections,
  canManageAssignedCollectionWork,
  canManageBookings,
  canManageCollectionProgress,
  canManageCollections,
  canManageConstructionConfiguration,
  canManageConstructionProgress,
  canApproveDocumentDeletion,
  canContributeDocuments,
  canViewManagementDashboard,
  canViewAllCollections,
  canViewAssignedCollections,
  canViewCollections,
  canViewConstruction,
  canViewCrmNotifications,
  canViewDocuments,
  canViewPii,
  canViewDocumentGenerator,
  canEditDemandDocuments,
  canReviewDemandDocuments,
  canManageUsers,
  roleLabel,
} from "./roles";

describe("role helpers", () => {
  it("keeps user management admin-only for every role and inactive users", () => {
    expect(canManageUsers("admin")).toBe(true);
    for (const role of ["management", "crm_staff", "accounts", "legal", "construction_head"] as const) {
      expect(canManageUsers(role)).toBe(false);
    }
    expect(canManageUsers(null)).toBe(false);
  });

  it("allows only privileged roles to read full PII", () => {
    expect(canViewPii("admin")).toBe(true);
    expect(canViewPii("management")).toBe(true);
    expect(canViewPii("accounts")).toBe(true);
    expect(canViewPii("crm_staff")).toBe(false);
    expect(canViewPii("legal")).toBe(false);
  });

  it("renders stable role labels", () => {
    expect(roleLabel("crm_staff")).toBe("CRM Staff");
    expect(roleLabel("construction_head")).toBe("Construction Head");
    expect(roleLabel(null)).toBe("Inactive");
  });

  it("scopes construction access and writes by operational role", () => {
    expect(canViewConstruction("construction_head")).toBe(true);
    expect(canViewConstruction("admin")).toBe(true);
    expect(canViewConstruction("management")).toBe(true);
    expect(canViewConstruction("crm_staff")).toBe(true);
    expect(canViewConstruction("accounts")).toBe(false);
    expect(canViewConstruction("legal")).toBe(false);
    expect(canViewConstruction(null)).toBe(false);

    expect(canManageConstructionProgress("construction_head")).toBe(true);
    expect(canManageConstructionProgress("admin")).toBe(true);
    expect(canManageConstructionProgress("management")).toBe(true);
    expect(canManageConstructionProgress("crm_staff")).toBe(false);
    expect(canManageConstructionProgress("accounts")).toBe(false);

    expect(canManageConstructionConfiguration("admin")).toBe(true);
    expect(canManageConstructionConfiguration("management")).toBe(true);
    expect(canManageConstructionConfiguration("construction_head")).toBe(false);
    expect(canManageConstructionConfiguration("crm_staff")).toBe(false);
  });

  it("allows only admin and management to create operational bookings in v1", () => {
    expect(canManageBookings("admin")).toBe(true);
    expect(canManageBookings("management")).toBe(true);
    expect(canManageBookings("accounts")).toBe(false);
    expect(canManageBookings("crm_staff")).toBe(false);
    expect(canManageBookings("legal")).toBe(false);
    expect(canManageBookings(null)).toBe(false);
  });

  it("allows all document contributors to use every category and scopes deletion approval", () => {
    for (const role of ["admin", "management", "crm_staff", "accounts", "legal"] as const) {
      expect(canViewDocuments(role)).toBe(true);
      expect(canContributeDocuments(role)).toBe(true);
    }
    expect(canViewDocuments("construction_head")).toBe(true);
    expect(canContributeDocuments("construction_head")).toBe(false);
    expect(canViewDocuments(null)).toBe(false);
    expect(canContributeDocuments(null)).toBe(false);

    expect(canApproveDocumentDeletion("admin")).toBe(true);
    expect(canApproveDocumentDeletion("management")).toBe(true);
    expect(canApproveDocumentDeletion("crm_staff")).toBe(false);
    expect(canApproveDocumentDeletion("accounts")).toBe(false);
    expect(canApproveDocumentDeletion("legal")).toBe(false);
    expect(canApproveDocumentDeletion("construction_head")).toBe(false);
  });

  it("scopes document generator workflow actions", () => {
    for (const role of ["admin", "management", "crm_staff", "accounts"] as const) {
      expect(canViewDocumentGenerator(role)).toBe(true);
    }
    expect(canViewDocumentGenerator("legal")).toBe(false);
    expect(canViewDocumentGenerator("construction_head")).toBe(false);
    expect(canEditDemandDocuments("crm_staff")).toBe(true);
    expect(canEditDemandDocuments("accounts")).toBe(false);
    expect(canReviewDemandDocuments("admin")).toBe(true);
    expect(canReviewDemandDocuments("management")).toBe(true);
    expect(canReviewDemandDocuments("crm_staff")).toBe(false);
  });

  it("shows the CRM notification inbox to collection decision and assigned-work roles", () => {
    expect(canViewCrmNotifications("admin")).toBe(true);
    expect(canViewCrmNotifications("management")).toBe(true);
    expect(canViewCrmNotifications("crm_staff")).toBe(true);
    expect(canViewCrmNotifications("construction_head")).toBe(false);
    expect(canViewCrmNotifications("accounts")).toBe(true);
    expect(canViewCrmNotifications("legal")).toBe(true);
  });

  it("allows only admin and management to view the management dashboard", () => {
    expect(canViewManagementDashboard("admin")).toBe(true);
    expect(canViewManagementDashboard("management")).toBe(true);
    expect(canViewManagementDashboard("accounts")).toBe(false);
    expect(canViewManagementDashboard("crm_staff")).toBe(false);
    expect(canViewManagementDashboard("legal")).toBe(false);
    expect(canViewManagementDashboard(null)).toBe(false);
  });

  it("allows collection workspace access by operational role", () => {
    expect(canViewCollections("admin")).toBe(true);
    expect(canViewCollections("management")).toBe(true);
    expect(canViewCollections("accounts")).toBe(true);
    expect(canViewCollections("crm_staff")).toBe(true);
    expect(canViewCollections("legal")).toBe(true);
    expect(canViewCollections(null)).toBe(false);

    expect(canViewAllCollections("admin")).toBe(true);
    expect(canViewAllCollections("management")).toBe(true);
    expect(canViewAllCollections("crm_staff")).toBe(true);
    expect(canViewAllCollections("accounts")).toBe(false);
    expect(canViewAllCollections("legal")).toBe(false);
    expect(canViewAllCollections(null)).toBe(false);

    expect(canViewAssignedCollections("admin")).toBe(true);
    expect(canViewAssignedCollections("management")).toBe(true);
    expect(canViewAssignedCollections("crm_staff")).toBe(true);
    expect(canViewAssignedCollections("accounts")).toBe(true);
    expect(canViewAssignedCollections("legal")).toBe(true);
    expect(canViewAssignedCollections(null)).toBe(false);

    expect(canManageCollections("admin")).toBe(true);
    expect(canManageCollections("management")).toBe(true);
    expect(canManageCollections("crm_staff")).toBe(true);
    expect(canManageCollections("accounts")).toBe(false);
    expect(canManageCollections("legal")).toBe(false);
    expect(canManageCollections(null)).toBe(false);

    expect(canManageAllCollections("admin")).toBe(true);
    expect(canManageAllCollections("management")).toBe(true);
    expect(canManageAllCollections("crm_staff")).toBe(false);
    expect(canManageAllCollections("accounts")).toBe(false);
    expect(canManageAllCollections("legal")).toBe(false);
    expect(canManageAllCollections(null)).toBe(false);

    expect(canManageCollectionProgress("admin")).toBe(true);
    expect(canManageCollectionProgress("management")).toBe(true);
    expect(canManageCollectionProgress("crm_staff")).toBe(true);
    expect(canManageCollectionProgress("accounts")).toBe(false);
    expect(canManageCollectionProgress("legal")).toBe(false);
    expect(canManageCollectionProgress(null)).toBe(false);

    expect(canManageAssignedCollectionWork("admin")).toBe(true);
    expect(canManageAssignedCollectionWork("management")).toBe(true);
    expect(canManageAssignedCollectionWork("crm_staff")).toBe(true);
    expect(canManageAssignedCollectionWork("accounts")).toBe(true);
    expect(canManageAssignedCollectionWork("legal")).toBe(true);
    expect(canManageAssignedCollectionWork(null)).toBe(false);
  });
});
