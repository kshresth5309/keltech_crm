import { NavLink, Outlet } from "react-router-dom";
import {
  AlertTriangle,
  BarChart3,
  BellRing,
  Building2,
  ClipboardList,
  HardHat,
  Database,
  FileText,
  Files,
  FolderOpen,
  Gavel,
  History,
  LogOut,
  Settings,
  Users,
} from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useAppProfile } from "../auth/profile";
import { canManageUsers, canViewCollections, canViewConstruction, canViewCrmNotifications, canViewDocumentGenerator, canViewDocuments, canViewManagementDashboard, roleLabel } from "../../lib/roles";

const navItems = [
  { label: "Dashboard", path: "/dashboard", icon: BarChart3, requiresManagementDashboard: true },
  { label: "Units", path: "/units", icon: Building2 },
  { label: "Ledger", path: "/ledger", icon: FileText },
  { label: "History", path: "/history", icon: History },
  { label: "Issues", path: "/units?focus=issues", icon: AlertTriangle },
  { label: "Collections", path: "/collections", icon: Database, requiresCollections: true },
  { label: "Notifications", path: "/notifications", icon: BellRing, requiresNotifications: true },
  { label: "Construction", path: "/construction", icon: HardHat, requiresConstruction: true },
  { label: "Legal", path: "/units?focus=legal", icon: Gavel },
  { label: "Tasks", path: "/units?focus=tasks", icon: ClipboardList },
  { label: "Documents", path: "/documents", icon: FolderOpen, requiresDocuments: true },
  { label: "Document Generator", path: "/document-generator", icon: Files, requiresDocumentGenerator: true },
  { label: "Reports", path: "/units?focus=reports", icon: BarChart3 },
  { label: "Master Data", path: "/units?focus=master", icon: FileText },
  { label: "Users & Roles", path: "/admin/users", icon: Users, requiresAdmin: true },
  { label: "Settings", path: "/units?focus=settings", icon: Settings },
];

export function AppShell() {
  const { session, signOut } = useAuth();
  const profile = useAppProfile(session?.user.id);

  if (profile.isLoading) {
    return <div className="auth-state">Loading profile</div>;
  }

  const activeProfile = profile.data;

  if (!activeProfile?.is_active) {
    return (
      <main className="inactive-screen">
        <section className="inactive-panel">
          <Building2 size={28} />
          <h1>Access pending</h1>
          <p>
            Your login exists, but an admin still needs to activate your CRM profile and assign a
            role.
          </p>
          <button type="button" className="secondary-button" onClick={signOut}>
            <LogOut size={16} />
            Sign out
          </button>
        </section>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-tile">
            <Building2 size={22} />
          </div>
          <div>
            <strong>Keltech CRM</strong>
            <span>Imperial Greens</span>
          </div>
        </div>
        <nav className="sidebar-nav">
          {navItems
            .filter((item) => !item.requiresCollections || canViewCollections(activeProfile.role))
            .filter((item) => !item.requiresManagementDashboard || canViewManagementDashboard(activeProfile.role))
            .filter((item) => !item.requiresConstruction || canViewConstruction(activeProfile.role))
            .filter((item) => !item.requiresNotifications || canViewCrmNotifications(activeProfile.role))
            .filter((item) => !item.requiresDocuments || canViewDocuments(activeProfile.role))
            .filter((item) => !item.requiresDocumentGenerator || canViewDocumentGenerator(activeProfile.role))
            .filter((item) => !item.requiresAdmin || canManageUsers(activeProfile.role))
            .map((item) => (
              <NavLink key={item.label} to={item.path} className="sidebar-link">
                <item.icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            ))}
        </nav>
        <div className="sidebar-footer">
          <div>
            <span className="footer-label">Signed in</span>
            <strong>{activeProfile.display_name || session?.user.email}</strong>
            <span>{roleLabel(activeProfile.role)}</span>
          </div>
          <button type="button" className="icon-button dark" title="Sign out" onClick={signOut}>
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <Outlet context={{ profile: activeProfile }} />
    </div>
  );
}
