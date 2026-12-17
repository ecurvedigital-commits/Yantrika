import { ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { BubbleIcon } from "../components/BubbleIcon.jsx";
import { Panel, PrimaryButton } from "../components/PageHeader.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { hasTabAccess } from "../config/permissions.js";

export default function AccessDenied() {
  const { user } = useAuth();
  const fallback = hasTabAccess(user, "dashboard")
    ? "/dashboard"
    : hasTabAccess(user, "pos")
      ? "/pos"
      : hasTabAccess(user, "receive")
        ? "/receive"
        : "/lookup";

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg items-center justify-center p-6">
      <Panel className="w-full space-y-4 p-8 text-center">
        <div className="mx-auto flex justify-center">
          <BubbleIcon icon={ShieldAlert} tone="rose" size="lg" />
        </div>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Access Denied</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Your account ({user?.userId}) does not have permission to view this page. Contact an administrator to update your tab access.
        </p>
        <div className="pt-2">
          <Link to={fallback}>
            <PrimaryButton>Go to allowed workspace</PrimaryButton>
          </Link>
        </div>
      </Panel>
    </div>
  );
}
