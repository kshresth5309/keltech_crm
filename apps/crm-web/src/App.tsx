import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { LoginPage } from "./features/auth/LoginPage";
import { SetPasswordPage } from "./features/auth/SetPasswordPage";
import { isPasswordSetupPending } from "./features/auth/authFlow";
import { ProtectedRoute } from "./features/auth/ProtectedRoute";
import { AppShell } from "./features/layout/AppShell";

const CollectionPage = lazy(() =>
  import("./features/collections/CollectionPage").then((module) => ({ default: module.CollectionPage })),
);
const DashboardPage = lazy(() =>
  import("./features/dashboard/DashboardPage").then((module) => ({ default: module.DashboardPage })),
);
const LedgerPage = lazy(() =>
  import("./features/ledger/LedgerPage").then((module) => ({ default: module.LedgerPage })),
);
const UnitsPage = lazy(() =>
  import("./features/units/UnitsPage").then((module) => ({ default: module.UnitsPage })),
);
const ConstructionPage = lazy(() =>
  import("./features/construction/ConstructionPage").then((module) => ({ default: module.ConstructionPage })),
);
const NotificationsPage = lazy(() =>
  import("./features/notifications/NotificationsPage").then((module) => ({ default: module.NotificationsPage })),
);
const DocumentsPage = lazy(() =>
  import("./features/documents/DocumentsPage").then((module) => ({ default: module.DocumentsPage })),
);
const DocumentGeneratorPage = lazy(() =>
  import("./features/document-generator/DocumentGeneratorPage").then((module) => ({
    default: module.DocumentGeneratorPage,
  })),
);
const DemandGeneratorPage = lazy(() =>
  import("./features/document-generator/DemandGeneratorPage").then((module) => ({
    default: module.DemandGeneratorPage,
  })),
);
const HistoryPage = lazy(() =>
  import("./features/history/HistoryPage").then((module) => ({ default: module.HistoryPage })),
);
const AdminPage = lazy(() =>
  import("./features/admin/AdminPage").then((module) => ({ default: module.AdminPage })),
);

function routeContent(content: ReactNode) {
  return (
    <Suspense fallback={<div className="auth-state" role="status">Loading workspace</div>}>
      {content}
    </Suspense>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/auth/set-password" element={<SetPasswordPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route
            index
            element={<Navigate to={isPasswordSetupPending() ? "/auth/set-password" : "/units"} replace />}
          />
          <Route path="/dashboard" element={routeContent(<DashboardPage />)} />
          <Route path="/units" element={routeContent(<UnitsPage />)} />
          <Route path="/ledger" element={routeContent(<LedgerPage />)} />
          <Route path="/history" element={routeContent(<HistoryPage />)} />
          <Route path="/collections" element={routeContent(<CollectionPage />)} />
          <Route path="/construction" element={routeContent(<ConstructionPage />)} />
          <Route path="/notifications" element={routeContent(<NotificationsPage />)} />
          <Route path="/documents" element={routeContent(<DocumentsPage />)} />
          <Route path="/document-generator" element={routeContent(<DocumentGeneratorPage />)} />
          <Route path="/document-generator/demand" element={routeContent(<DemandGeneratorPage />)} />
          <Route path="/admin/users" element={routeContent(<AdminPage />)} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/units" replace />} />
    </Routes>
  );
}
