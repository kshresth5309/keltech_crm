import { Navigate, Route, Routes } from "react-router-dom";
import { LoginPage } from "./features/auth/LoginPage";
import { ProtectedRoute } from "./features/auth/ProtectedRoute";
import { AppShell } from "./features/layout/AppShell";
import { LedgerPage } from "./features/ledger/LedgerPage";
import { UnitsPage } from "./features/units/UnitsPage";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<Navigate to="/units" replace />} />
          <Route path="/units" element={<UnitsPage />} />
          <Route path="/ledger" element={<LedgerPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/units" replace />} />
    </Routes>
  );
}
