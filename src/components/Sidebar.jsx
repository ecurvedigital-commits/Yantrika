import { Link, useLocation } from "react-router-dom";

export function YantrikaLogo({ className = "w-9 h-9" }) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="dashboardLogoBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1E1B4B" />
          <stop offset="100%" stopColor="#4338CA" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill="url(#dashboardLogoBg)" />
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
      <path
        d="M12.5 12L20 20.8L27.5 12M20 20.8V29"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="11.2" r="2.2" fill="#F59E0B" />
    </svg>
  );
}

function Navigation({ items, onNavigate }) {
  const { pathname } = useLocation();

  return (
    <nav aria-label="Main navigation" className="space-y-1.5">
      {items.map((nav) => {
        const isActive = pathname === nav.path;

        return (
          <Link
            key={nav.name}
            aria-current={isActive ? "page" : undefined}
            to={nav.path}
            onClick={onNavigate}
            className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-medium transition-colors ${
              isActive
                ? "bg-indigo-50 text-indigo-700 shadow-sm shadow-indigo-500/5"
                : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isActive ? "bg-indigo-600 scale-125" : "bg-slate-300"
                }`}
              />
              {nav.name}
            </span>
            {nav.badge !== null && (
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                  isActive
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {nav.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function WorkspaceStatus() {
  return (
    <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50 via-white to-amber-50/70 border border-indigo-100">
      <div className="flex items-center gap-2 mb-1.5">
        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        <span className="text-xs font-semibold text-slate-800">
          Main Godown Synced
        </span>
      </div>
      <p className="text-[11px] text-slate-500 leading-relaxed">
        Vasu&apos;s workspace is up to date. All stock movements active.
      </p>
    </div>
  );
}

function SignOutButton({ onSignOut }) {
  return (
    <button
      type="button"
      onClick={onSignOut}
      className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 text-slate-600 text-sm font-medium transition-colors"
    >
      <svg
        aria-hidden="true"
        className="w-4 h-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
        />
      </svg>
      Sign out
    </button>
  );
}

function Sidebar({ items, mobileOpen, onSignOut, onClose }) {
  return (
    <>
      <aside className="hidden border-r border-slate-200/80 bg-white/85 p-6 backdrop-blur-xl lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:justify-between lg:overflow-y-auto">
        <div>
          <div className="flex items-center gap-3 px-2 mb-9">
            <YantrikaLogo className="w-10 h-10 rounded-xl shadow-md shadow-indigo-500/15" />
            <div>
              <span className="font-bold tracking-[0.16em] text-sm text-slate-900 block leading-none">
                YANTRIKA
              </span>
              <span className="text-[11px] font-medium text-indigo-600 mt-1 block">
                Inventory OS
              </span>
            </div>
          </div>
          <Navigation
            items={items}
            onNavigate={onClose}
          />
        </div>
        <div className="space-y-3">
          <WorkspaceStatus />
          <SignOutButton onSignOut={onSignOut} />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="absolute inset-0 h-full w-full bg-slate-950/40 backdrop-blur-[2px]"
            onClick={onClose}
          />
          <aside
            aria-label="Mobile navigation"
            aria-modal="true"
            className="absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col justify-between border-r border-slate-200 bg-white p-5 shadow-2xl"
            role="dialog"
          >
            <div>
              <div className="mb-8 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <YantrikaLogo className="h-10 w-10 rounded-xl" />
                  <div>
                    <span className="block text-sm font-bold tracking-[0.16em] text-slate-900">
                      YANTRIKA
                    </span>
                    <span className="mt-1 block text-[11px] font-medium text-indigo-600">
                      Inventory OS
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={onClose}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                >
                  <svg
                    aria-hidden="true"
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <path
                      d="m6 6 12 12M18 6 6 18"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeWidth="2"
                    />
                  </svg>
                </button>
              </div>
              <Navigation
                items={items}
                onNavigate={onClose}
              />
            </div>
            <div className="space-y-3">
              <WorkspaceStatus />
              <SignOutButton onSignOut={onSignOut} />
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

export default Sidebar;
