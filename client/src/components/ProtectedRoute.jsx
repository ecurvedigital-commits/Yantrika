import { Navigate, useLocation } from "react-router-dom";
import { hasTabAccess } from "../config/permissions.js";
import { useAuth } from "../context/AuthContext.jsx";
import { PageSkeleton } from "./Skeleton.jsx";

export function ProtectedRoute({ children, roles, tab }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <PageSkeleton />;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/access-denied" replace />;
  }

  if (tab && !hasTabAccess(user, tab)) {
    return <Navigate to="/access-denied" replace />;
  }

  return children;
}
