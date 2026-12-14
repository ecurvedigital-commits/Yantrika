import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { PageSkeleton } from "./Skeleton.jsx";

export function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <PageSkeleton />;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  if (roles && !roles.includes(user.role)) {
    const home = user.role === "cashier" ? "/pos" : user.role === "dealer" ? "/receive" : "/dashboard";
    return <Navigate to={home} replace />;
  }

  return children;
}
