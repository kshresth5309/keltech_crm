import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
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
  Menu,
  Settings,
  Users,
  X,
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

function currentLocation(pathname: string) {
  return navItems.find((item) => item.path.split("?")[0] === pathname)?.label ?? "Workspace";
}

export function AppShell() {
  const { session, signOut } = useAuth();
  const profile = useAppProfile(session?.user.id);
  const location = useLocation();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const buildSha = __BUILD_SHA__ === "untracked" ? "untracked build" : `build ${__BUILD_SHA__.slice(0, 7)}`;

  useEffect(() => setNavigationOpen(false), [location.pathname, location.search]);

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
    <div className={`app-shell${navigationOpen ? " is-navigation-open" : ""}`}>
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="sidebar-brand">
          <div className="brand-tile">
            <Building2 size={22} />
          </div>
          <div>
            <strong>Keltech CRM</strong>
            <span>Imperial Greens</span>
          </div>
          <button type="button" className="icon-button dark sidebar-close" aria-label="Close navigation" onClick={() => setNavigationOpen(false)}>
            <X size={18} />
          </button>
        </div>
        <nav className="sidebar-nav" aria-label="CRM modules">
          {navItems
            .filter((item) => !item.requiresCollections || canViewCollections(activeProfile.role))
            .filter((item) => !item.requiresManagementDashboard || canViewManagementDashboard(activeProfile.role))
            .filter((item) => !item.requiresConstruction || canViewConstruction(activeProfile.role))
            .filter((item) => !item.requiresNotifications || canViewCrmNotifications(activeProfile.role))
            .filter((item) => !item.requiresDocuments || canViewDocuments(activeProfile.role))
            .filter((item) => !item.requiresDocumentGenerator || canViewDocumentGenerator(activeProfile.role))
            .filter((item) => !item.requiresAdmin || canManageUsers(activeProfile.role))
            .map((item) => (
              <NavLink key={item.label} to={item.path} className="sidebar-link" title={item.label}>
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
            <span className="footer-build" title={__BUILD_SHA__}>{buildSha} · {__BUILD_CONTEXT__}</span>
          </div>
          <button type="button" className="icon-button dark" title="Sign out" onClick={signOut}>
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <div className="shell-content">
        <header className="shell-location-bar">
          <div className="shell-location">
            <button type="button" className="icon-button shell-menu-button" aria-label="Open navigation" onClick={() => setNavigationOpen(true)}>
              <Menu size={18} />
            </button>
            <span>Imperial Greens</span>
            <strong aria-current="page">{currentLocation(location.pathname)}</strong>
          </div>
          <div className="shell-user-area">
            <span className="shell-role">{roleLabel(activeProfile.role)}</span>
            <div>
              <strong>{activeProfile.display_name || session?.user.email}</strong>
              <span>{session?.user.email}</span>
            </div>
          </div>
        </header>
        <Outlet context={{ profile: activeProfile }} />
      </div>
      {navigationOpen ? <button type="button" className="sidebar-scrim" aria-label="Close navigation" onClick={() => setNavigationOpen(false)} /> : null}
    </div>
  );
}
