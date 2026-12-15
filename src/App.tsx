import "./App.css";

import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

// Authentication
import ProtectedRoute from "./components/auth/ProtectedRoute";

// Dashboard Layout
import DashboardLayout from "./components/dashboard/DashboardLayout";

// Authentication Pages
import Login from "./pages/auth/Login";
import ChangePassword from "./pages/auth/ChangePassword";

// Dashboard Pages
import Home from "./pages/Home";
import KinerjaLayananDashboard from "./pages/KinerjaLayananDivisi";
import BappDashboard from "./pages/BappDashboard";
import CostDashboard from "./pages/CostDashboard";
import TeamPerformance from "./pages/TeamPerformance";
import MyPerformance from "./pages/MyPerformance";
import PerformanceInput from "./pages/PerformanceInput";

// DMS Pages
import DMSLayout from "./pages/DMS/DMSLayout";
import ImportData from "./pages/DMS/ImportData";
import DataManagement from "./pages/DMS/DataManagement";
import HistoryPage from "./pages/DMS/HistoryPage";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* LOGIN */}
        <Route path="/login" element={<Login />} />

        {/* AUTHENTICATED USERS */}
        <Route element={<ProtectedRoute allowedRoles={["admin", "employee"]} />}>
          <Route element={<DashboardLayout />}>
            {/* ADMIN ONLY */}
            <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
              <Route path="/home" element={<Home />} />
              <Route path="/dashboard/kinerja-layanan" element={<KinerjaLayananDashboard />} />
              <Route path="/dashboard/bapp" element={<BappDashboard />} />
              <Route path="/dashboard/cost" element={<CostDashboard />} />
              <Route path="/dashboard/team-performance" element={<TeamPerformance />} />
              <Route path="/dashboard/performance-input" element={<PerformanceInput />} />

              {/* DMS */}
              <Route path="/dashboard/dms" element={<DMSLayout />}>
                <Route index element={<Navigate to="/dashboard/dms/import" replace />} />
                <Route path="import" element={<ImportData />} />
                <Route path="management" element={<DataManagement />} />
                <Route path="history" element={<HistoryPage />} />
              </Route>
            </Route>

            {/* ADMIN & EMPLOYEE */}
            <Route path="/dashboard/my-performance" element={<MyPerformance />} />
            <Route path="/dashboard/change-password" element={<ChangePassword />} />
          </Route>
        </Route>

        {/* DEFAULT ROUTE */}
        <Route path="/" element={<Navigate to="/home" replace />} />

        {/* UNKNOWN ROUTE */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
