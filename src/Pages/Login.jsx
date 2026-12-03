import { useState } from "react";
import { useNavigate } from "react-router-dom";

const DEMO_LOGIN_ID = "VASU001";
const DEMO_LOGIN_EMAIL = "vasu@yantrika.in";
const DEMO_LOGIN_PASSWORD = "Yantrika@123";

// Custom Crisp Geometric YANTRIKA Monogram Logo
const YantrikaLogo = ({ className = "w-10 h-10" }) => (
  <svg viewBox="0 0 40 40" className={className} fill="none">
    <defs>
      <linearGradient id="logoBg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#1E1B4B" />
        <stop offset="100%" stopColor="#4338CA" />
      </linearGradient>
    </defs>
    <rect width="40" height="40" rx="12" fill="url(#logoBg)" />
    {/* Subtle Inner Yantra Diamond */}
    <rect
      x="20"
      y="5.5"
      width="20.5"
      height="20.5"
      rx="2.5"
      transform="rotate(45 20 5.5)"
      stroke="#A5B4FC"
      strokeOpacity="0.4"
      strokeWidth="1.1"
    />
    {/* Bold Geometric 'Y' */}
    <path
      d="M12.5 12L20 20.8L27.5 12M20 20.8V29"
      stroke="#FFFFFF"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Warm Gold Bindu */}
    <circle cx="20" cy="11.2" r="2.2" fill="#F59E0B" />
  </svg>
);

const Login = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    rememberMe: false,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
    setError("");
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!formData.email.trim() || !formData.password.trim()) {
      setError("Please enter your email or employee ID and password.");
      setShake(true);
      setTimeout(() => setShake(false), 450);
      return;
    }

    const enteredId = formData.email.trim().toLowerCase();
    const validId = [
      DEMO_LOGIN_ID.toLowerCase(),
      DEMO_LOGIN_EMAIL.toLowerCase(),
    ].includes(enteredId);

    if (!validId || formData.password !== DEMO_LOGIN_PASSWORD) {
      setError("Demo ID or password is incorrect. Use the demo credentials below.");
      setShake(true);
      setTimeout(() => setShake(false), 450);
      return;
    }

    setLoading(true);
    setTimeout(() => {
      navigate("/dashboard", {
        state: {
          toast: {
            id: `login-${Date.now()}`,
            title: "Login successful",
            description: "Welcome back, Vasu. Your inventory workspace is ready.",
          },
        },
      });
    }, 700);
  };

  return (
    <div className="min-h-screen w-full bg-white text-slate-900 flex items-center justify-center p-4 sm:p-6 lg:p-10 relative overflow-hidden selection:bg-indigo-100 selection:text-indigo-900">
      {/* Rich & Silky-Smooth Animations */}
      <style>{`
        @keyframes spinCW {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes spinCCW {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        @keyframes floatMedallion {
          0%, 100% { transform: translateY(0px) scale(1); }
          50% { transform: translateY(-7px) scale(1.02); }
        }
        @keyframes rippleWave {
          0% { transform: scale(0.75); opacity: 0.65; }
          100% { transform: scale(1.55); opacity: 0; }
        }
        @keyframes auroraDrift1 {
          0%, 100% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(28px, -22px) scale(1.08); }
        }
        @keyframes auroraDrift2 {
          0%, 100% { transform: translate(0px, 0px) scale(1); }
          50% { transform: translate(-24px, 24px) scale(1.1); }
        }
        @keyframes fadeSlideUp {
          from { opacity: 0; transform: translateY(16px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes shakeSubtle {
          0%, 100% { transform: translateX(0); }
          25%, 75% { transform: translateX(-5px); }
          50% { transform: translateX(5px); }
        }
        @keyframes buttonSweep {
          0% { transform: translateX(-130%) skewX(-18deg); }
          100% { transform: translateX(270%) skewX(-18deg); }
        }

        .animate-orbit-cw { animation: spinCW 28s linear infinite; }
        .animate-orbit-ccw { animation: spinCCW 20s linear infinite; }
        .animate-orbit-fast { animation: spinCW 14s linear infinite; }
        .animate-medallion { animation: floatMedallion 5s ease-in-out infinite; }
        .animate-ripple-1 { animation: rippleWave 4.2s cubic-bezier(0.2, 0.6, 0.3, 1) infinite; }
        .animate-ripple-2 { animation: rippleWave 4.2s cubic-bezier(0.2, 0.6, 0.3, 1) 1.4s infinite; }
        .animate-ripple-3 { animation: rippleWave 4.2s cubic-bezier(0.2, 0.6, 0.3, 1) 2.8s infinite; }
        .animate-aurora-1 { animation: auroraDrift1 11s ease-in-out infinite; }
        .animate-aurora-2 { animation: auroraDrift2 13s ease-in-out infinite; }
        .animate-enter { animation: fadeSlideUp 0.75s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        .animate-enter-1 { opacity: 0; animation: fadeSlideUp 0.75s cubic-bezier(0.22, 1, 0.36, 1) 0.1s forwards; }
        .animate-enter-2 { opacity: 0; animation: fadeSlideUp 0.75s cubic-bezier(0.22, 1, 0.36, 1) 0.18s forwards; }
        .animate-enter-3 { opacity: 0; animation: fadeSlideUp 0.75s cubic-bezier(0.22, 1, 0.36, 1) 0.26s forwards; }
        .animate-shake { animation: shakeSubtle 0.4s ease-in-out; }
        .group:hover .animate-btn-sweep { animation: buttonSweep 0.9s ease-in-out; }
      `}</style>

      {/* Outer White Page Soft Ambient Color Glows */}
      <div className="absolute -top-36 -left-24 w-[30rem] h-[30rem] bg-indigo-100/70 rounded-full blur-3xl pointer-events-none animate-aurora-1" />
      <div className="absolute -bottom-36 -right-24 w-[30rem] h-[30rem] bg-amber-100/60 rounded-full blur-3xl pointer-events-none animate-aurora-2" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[36rem] h-[36rem] bg-teal-50/60 rounded-full blur-3xl pointer-events-none" />

      {/* Main White Card Container */}
      <div
        className={`relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-[2rem] bg-white border border-slate-200/80 shadow-[0_25px_75px_-15px_rgba(67,56,202,0.12)] overflow-hidden animate-enter ${
          shake ? "animate-shake" : ""
        }`}
      >
        {/* LEFT PANEL: Luminous Color Aurora + Animated Yantra Orbitals */}
        <div className="hidden lg:flex lg:col-span-6 flex-col justify-between p-10 bg-gradient-to-br from-indigo-50/80 via-white to-amber-50/50 border-r border-slate-100 relative overflow-hidden">
          {/* Drifting Rich Pastel Aurora Blobs inside Left Panel */}
          <div className="absolute top-10 -left-10 w-64 h-64 bg-indigo-200/50 rounded-full blur-3xl pointer-events-none animate-aurora-1" />
          <div className="absolute bottom-12 -right-10 w-64 h-64 bg-amber-200/45 rounded-full blur-3xl pointer-events-none animate-aurora-2" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-56 h-56 bg-teal-200/35 rounded-full blur-3xl pointer-events-none" />

          {/* Top Bar */}
          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <YantrikaLogo className="w-10 h-10 shadow-md shadow-indigo-500/20 rounded-xl" />
              <div>
                <span className="font-bold tracking-[0.18em] text-sm text-slate-900 block leading-none">
                  YANTRIKA
                </span>
                <span className="text-[11px] font-medium text-indigo-600 mt-1 block">
                  Inventory &amp; Control
                </span>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/80 backdrop-blur-md border border-amber-200/80 text-amber-700 text-xs font-semibold shadow-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              ॐ शुभ आरम्भ
            </span>
          </div>

          {/* Centerpiece: Serene Ripples + Sacred Geometry Orbitals + Floating Medallion */}
          <div className="relative z-10 my-8 h-72 flex items-center justify-center">
            {/* 3 Smooth Expanding Meditation Ripples */}
            <div className="absolute w-44 h-44 rounded-full border border-indigo-400/35 animate-ripple-1" />
            <div className="absolute w-44 h-44 rounded-full border border-teal-400/30 animate-ripple-2" />
            <div className="absolute w-44 h-44 rounded-full border border-amber-400/35 animate-ripple-3" />

            {/* Outer Rotating Yantra Orbit Ring with Glowing Cobalt & Gold Nodes */}
            <div className="absolute w-64 h-64 rounded-full border border-indigo-200/80 animate-orbit-cw">
              <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-indigo-600 shadow-[0_0_12px_rgba(79,70,229,0.7)]" />
              <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.7)]" />
            </div>

            {/* Middle Rotating Sacred Geometry Square Frame (Yantra Bhupura) */}
            <div className="absolute w-48 h-48 rounded-3xl border border-teal-400/45 rotate-45 animate-orbit-ccw">
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-teal-500 shadow-[0_0_10px_rgba(20,184,166,0.7)]" />
            </div>

            {/* Inner Fast Subtle Ring */}
            <div className="absolute w-36 h-36 rounded-full border border-dashed border-amber-400/60 animate-orbit-fast" />

            {/* Center Floating Glass Medallion with YANTRIKA Logo */}
            <div className="relative z-10 w-24 h-24 rounded-3xl bg-white/90 backdrop-blur-xl border border-white shadow-[0_20px_50px_-10px_rgba(79,70,229,0.28)] flex items-center justify-center animate-medallion">
              <div className="absolute inset-0 rounded-3xl bg-gradient-to-tr from-indigo-500/10 via-transparent to-amber-500/10 pointer-events-none" />
              <YantrikaLogo className="w-12 h-12 rounded-2xl shadow-sm" />
            </div>
          </div>

          {/* Bottom Clean Editorial Copy */}
          <div className="relative z-10">
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight leading-snug">
              Precision meets{" "}
              <span className="text-indigo-600">peace of mind.</span>
            </h2>
            <p className="text-slate-600 text-sm leading-relaxed mt-2">
              Manage stock, track dispatches, and keep every warehouse in
              effortless harmony inside Vasu&apos;s YANTRIKA.
            </p>
          </div>
        </div>

        {/* RIGHT PANEL: Crisp White Login Form with Vibrant Polish */}
        <div className="lg:col-span-6 p-8 sm:p-12 lg:p-14 flex flex-col justify-center bg-white">
          {/* Mobile Brand Header */}
          <div className="flex lg:hidden items-center justify-between mb-8 animate-enter-1">
            <div className="flex items-center gap-3">
              <YantrikaLogo className="w-10 h-10 rounded-xl shadow-sm" />
              <div>
                <span className="font-bold tracking-[0.16em] text-base text-slate-900 block leading-none">
                  YANTRIKA
                </span>
                <span className="text-xs text-indigo-600 font-medium">
                  Inventory &amp; Control
                </span>
              </div>
            </div>
            <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200/70 px-2.5 py-1 rounded-full">
              ॐ शुभ आरम्भ
            </span>
          </div>

          <div className="mb-8 animate-enter-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-100 text-indigo-700 text-xs font-semibold mb-3">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 animate-pulse" />
              Workspace Sign In
            </div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">
              Welcome back
            </h1>
            <p className="text-slate-500 text-sm mt-1.5">
              Enter your details to open your inventory dashboard.
            </p>
          </div>

          {/* Error Alert */}
          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm flex items-center gap-2.5">
              <svg
                className="w-4 h-4 shrink-0 text-rose-500"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
                />
              </svg>
              <span className="font-medium">{error}</span>
            </div>
          )}

          <div className="mb-5 rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/90 to-violet-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-indigo-950">Demo access</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Use these credentials to explore the workspace.
                </p>
              </div>
              <button
                className="rounded-lg border border-indigo-200 bg-white/80 px-2.5 py-1.5 text-[10px] font-bold text-indigo-700 transition hover:bg-white"
                onClick={() => {
                  setFormData({
                    email: DEMO_LOGIN_ID,
                    password: DEMO_LOGIN_PASSWORD,
                    rememberMe: false,
                  });
                  setError("");
                }}
                type="button"
              >
                Fill for me
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                  Demo ID
                </p>
                <p className="mt-1 font-mono text-xs font-semibold text-slate-800">
                  {DEMO_LOGIN_ID}
                </p>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                  Password
                </p>
                <p className="mt-1 font-mono text-xs font-semibold text-slate-800">
                  {DEMO_LOGIN_PASSWORD}
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Email / Employee ID */}
            <div className="animate-enter-2">
              <label
                htmlFor="email"
                className="block text-xs font-semibold text-slate-700 mb-2"
              >
                Email or Employee ID
              </label>
              <div className="relative group">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 group-focus-within:text-indigo-600 transition-colors duration-200">
                  <svg
                    className="w-[18px] h-[18px]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207"
                    />
                  </svg>
                </span>
                <input
                  id="email"
                  type="text"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="VASU001 or vasu@yantrika.in"
                  className="w-full pl-10 pr-4 py-3.5 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-900 placeholder-slate-400 text-sm focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15 focus:border-indigo-600 transition-all duration-200"
                />
              </div>
            </div>

            {/* Password */}
            <div className="animate-enter-3">
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Password
                </label>
                <a
                  href="#forgot"
                  onClick={(e) => e.preventDefault()}
                  className="text-xs font-semibold text-indigo-600 hover:text-violet-700 transition-colors"
                >
                  Forgot password?
                </a>
              </div>
              <div className="relative group">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 group-focus-within:text-indigo-600 transition-colors duration-200">
                  <svg
                    className="w-[18px] h-[18px]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                    />
                  </svg>
                </span>
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-11 py-3.5 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-900 placeholder-slate-400 text-sm focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-500/15 focus:border-indigo-600 transition-all duration-200"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? (
                    <svg
                      className="w-[18px] h-[18px]"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                      />
                    </svg>
                  ) : (
                    <svg
                      className="w-[18px] h-[18px]"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                      />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {/* Remember Me */}
            <div className="flex items-center animate-enter-3">
              <label className="flex items-center gap-2 cursor-pointer text-slate-600 text-xs sm:text-sm select-none">
                <input
                  type="checkbox"
                  name="rememberMe"
                  checked={formData.rememberMe}
                  onChange={handleChange}
                  className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Keep me signed in</span>
              </label>
            </div>

            {/* Rich Gradient Submit Button with Light Sweep */}
            <div className="pt-1 animate-enter-3">
              <button
                type="submit"
                disabled={loading}
                className="group relative overflow-hidden w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-700 hover:from-indigo-500 hover:via-violet-500 hover:to-indigo-600 text-white font-semibold text-sm shadow-lg shadow-indigo-500/25 hover:shadow-xl hover:shadow-indigo-500/35 active:scale-[0.99] transition-all duration-200 disabled:opacity-75 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2"
              >
                <span className="animate-btn-sweep absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent pointer-events-none" />

                {loading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign in to YANTRIKA</span>
                    <svg
                      className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-200"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M13 7l5 5m0 0l-5 5m5-5H6"
                      />
                    </svg>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Clean Footer */}
          <div className="mt-10 pt-6 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400 animate-enter-3">
            <span>© {new Date().getFullYear()} YANTRIKA</span>
            <span className="text-slate-500 font-medium">
              Vasu Inventory Software
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
