import { Navigate, Route, Routes } from "react-router-dom";
import { LoginPage } from "./features/auth/LoginPage";
import { SetPasswordPage } from "./features/auth/SetPasswordPage";
import { isPasswordSetupPending } from "./features/auth/authFlow";
import { ProtectedRoute } from "./features/auth/ProtectedRoute";
import { AppShell } from "./features/layout/AppShell";
import { CollectionPage } from "./features/collections/CollectionPage";
import { DashboardPage } from "./features/dashboard/DashboardPage";
import { LedgerPage } from "./features/ledger/LedgerPage";
import { UnitsPage } from "./features/units/UnitsPage";
import { ConstructionPage } from "./features/construction/ConstructionPage";
import { NotificationsPage } from "./features/notifications/NotificationsPage";
import { DocumentsPage } from "./features/documents/DocumentsPage";
import { DocumentGeneratorPage } from "./features/document-generator/DocumentGeneratorPage";
import { DemandGeneratorPage } from "./features/document-generator/DemandGeneratorPage";
import { HistoryPage } from "./features/history/HistoryPage";
import { AdminPage } from "./features/admin/AdminPage";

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
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/units" element={<UnitsPage />} />
          <Route path="/ledger" element={<LedgerPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/collections" element={<CollectionPage />} />
          <Route path="/construction" element={<ConstructionPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/documents" element={<DocumentsPage />} />
          <Route path="/document-generator" element={<DocumentGeneratorPage />} />
          <Route path="/document-generator/demand" element={<DemandGeneratorPage />} />
          <Route path="/admin/users" element={<AdminPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/units" replace />} />
    </Routes>
  );
}
