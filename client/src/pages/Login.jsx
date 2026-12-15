import { useState } from "react";
import toast from "react-hot-toast";
import { ArrowRight, Eye, EyeOff, Lock, Moon, ShieldCheck, Sun, User } from "lucide-react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import yantraShastraImg from "../assets/yantra-shastra.webp";
import { PrimaryButton } from "../components/PageHeader.jsx";
import { YantrikaLogo } from "../components/YantrikaLogo.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useTheme } from "../context/ThemeContext.jsx";

export default function Login() {
  const { user, login } = useAuth();
  const { dark, toggle } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    const fallback = user.role === "dealer" ? "/receive" : "/dashboard";
    return <Navigate to={location.state?.from || fallback} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!identifier.trim() || !password) {
      setError("Enter your User ID or email and password.");
      return;
    }
    setSubmitting(true);
    try {
      const signedIn = await login(identifier.trim(), password);
      toast.success(`Welcome back, ${signedIn.name}`);
      const target = location.state?.from || (signedIn.role === "dealer" ? "/receive" : "/dashboard");
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message || "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative grid min-h-screen w-full lg:grid-cols-2">
      <button
        type="button"
        onClick={toggle}
        aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
        className="glass-panel fixed right-5 top-5 z-20 rounded-xl p-2.5 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
      >
        {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      </button>

      {/* Left Half: Full-height Yantra & Shastra Showcase */}
      <div className="relative flex min-h-[300px] flex-col justify-between overflow-hidden bg-slate-950 p-8 text-white sm:p-12 lg:min-h-screen">
        <img
          src={yantraShastraImg}
          alt="Sacred Sri Yantra and Vastu Shastra copper-and-teak geometry"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-90"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/40 to-slate-950/75"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-3.5">
          <YantrikaLogo className="h-11 w-11 rounded-xl shadow-lg shadow-indigo-950/50" />
          <div>
            <span className="block text-lg font-extrabold tracking-[0.14em] text-white">YANTRIKA</span>
            <span className="block text-xs font-medium text-amber-200/90">
              Yantra Shastra · Craft &amp; Inventory
            </span>
          </div>
        </div>

        <div className="relative z-10 mt-12 max-w-lg space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-amber-500/15 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200 backdrop-blur-md">
            Sacred Geometry · Precision BOM
          </div>
          <h1 className="text-3xl font-extrabold leading-tight text-white sm:text-4xl">
            Crafted with Shastra precision. Tracked with QR control.
          </h1>
          <p className="text-sm leading-relaxed text-slate-200/90 sm:text-base">
            Manage copper plates, brass sheets, silver foil, and teak bases across every sacred yantra design—with
            instant mobile QR inbound/outbound tracking.
          </p>
          <div className="flex items-center gap-2 pt-2 text-xs text-slate-300">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>httpOnly JWT sessions, CSRF protection &amp; immutable audit ledger</span>
          </div>
        </div>
      </div>

      {/* Right Half: Full-height Login Window */}
      <div className="flex min-h-[460px] flex-col justify-center bg-white/85 px-6 py-12 backdrop-blur-xl dark:bg-slate-950/95 sm:px-12 lg:min-h-screen lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <YantrikaLogo className="h-10 w-10 rounded-xl" />
            <span className="text-base font-extrabold tracking-[0.14em] text-slate-900 dark:text-white">YANTRIKA</span>
          </div>

          <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-600 dark:text-indigo-400">
            Workshop Portal
          </p>
          <h2 className="mt-1.5 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Sign in to workspace
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Enter your assigned User ID (e.g. <span className="font-mono font-semibold">VASU001</span>) or work email.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
            <div>
              <label className="form-label" htmlFor="login-identifier">
                User ID or Email
              </label>
              <div className="relative flex items-center">
                <User className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="VASU001 or vasu@yantrika.in"
                  className="form-field pl-11"
                  required
                />
              </div>
            </div>

            <div>
              <label className="form-label" htmlFor="login-password">
                Password
              </label>
              <div className="relative flex items-center">
                <Lock className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400" />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="form-field pl-11 pr-11"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error ? (
              <div className="form-error" role="alert">
                {error}
              </div>
            ) : null}

            <PrimaryButton type="submit" disabled={submitting} className="w-full py-3.5 text-sm">
              {submitting ? "Signing in..." : "Sign in"}
              <ArrowRight className="h-4 w-4" />
            </PrimaryButton>
          </form>
        </div>
      </div>
    </div>
  );
}
