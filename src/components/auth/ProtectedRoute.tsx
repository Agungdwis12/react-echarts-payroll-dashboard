import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import type { UserRole } from "../../types/auth";

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
}

const ProtectedRoute = ({ allowedRoles }: ProtectedRouteProps) => {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  // Tunggu sampai pemeriksaan session selesai
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p>Memeriksa autentikasi...</p>
      </div>
    );
  }

  // Jika belum login
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Jika role tidak memiliki izin
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    if (user.role === "employee") {
      return <Navigate to="/dashboard/my-performance" replace />;
    }

    return <Navigate to="/home" replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;
