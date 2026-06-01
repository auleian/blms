import { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { Icon, Button, Chip, cx } from "./ui.jsx";

function shorten(addr) {
  return addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : "";
}

export default function NavBar() {
  const { user, isAuthenticated, isConnecting, signIn, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (drawerOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = prev; };
    }
  }, [drawerOpen]);

  const navLinks = [
    { to: "/verify", label: "Verify" },
    { to: "/search", label: "Search" },
    ...(isAuthenticated
      ? [{ to: "/dashboard", label: "Dashboard" }, { to: "/dashboard/settings", label: "Settings" }]
      : []),
  ];

  const isActive = (to) =>
    to === "/dashboard"
      ? location.pathname.startsWith("/dashboard")
      : location.pathname === to;

  return (
    <header className="sticky top-0 z-40 bg-uganda-black text-white border-b-2 border-uganda-yellow">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center gap-2 sm:gap-4 h-14 md:h-16">
          <Link
            to="/"
            className="font-headline text-lg sm:text-xl font-extrabold tracking-tight text-uganda-yellow shrink-0"
          >
            BLMS
          </Link>

          <nav className="hidden md:flex items-center gap-1 flex-1 ml-4">
            {navLinks.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className={cx(
                  "px-3 py-2 rounded-md text-sm font-semibold transition-colors",
                  isActive(l.to)
                    ? "text-uganda-yellow"
                    : "text-white/80 hover:text-white hover:bg-white/5"
                )}
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="flex-1 md:hidden" />

          <div className="flex items-center gap-2">
            {isAuthenticated ? (
              <>
                <span className="hidden lg:inline-flex">
                  <Chip variant="primary">
                    {user?.role ?? "USER"} · {shorten(user?.walletAddress)}
                  </Chip>
                </span>
                <button
                  type="button"
                  onClick={() => { signOut(); navigate("/"); }}
                  className="px-3 py-1.5 text-sm font-semibold text-white/80 hover:text-white hover:bg-white/5 rounded-md transition-colors"
                >
                  Sign out
                </button>
              </>
            ) : (
              <Button onClick={signIn} disabled={isConnecting} size="sm">
                {isConnecting ? "Signing in…" : "Connect MetaMask"}
              </Button>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="md:hidden p-2 rounded-md hover:bg-white/5 text-white"
              aria-label="open menu"
            >
              <Icon name="menu" />
            </button>
          </div>
        </div>
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="absolute right-0 top-0 h-full w-72 max-w-[80%] bg-white text-near-black shadow-xl flex flex-col">
            <div className="flex items-center justify-between px-4 h-14 border-b border-slate-200">
              <span className="font-headline text-lg font-extrabold">BLMS</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-2 rounded-md hover:bg-slate-100"
                aria-label="close menu"
              >
                <Icon name="close" />
              </button>
            </div>

            {isAuthenticated && (
              <div className="px-4 py-3 border-b border-slate-200">
                <p className="text-xs text-slate-500">Signed in</p>
                <div className="mt-1">
                  <Chip variant="primary">
                    {user?.role ?? "USER"} · {shorten(user?.walletAddress)}
                  </Chip>
                </div>
              </div>
            )}

            <nav className="flex-1 overflow-y-auto py-2">
              {navLinks.map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  onClick={() => setDrawerOpen(false)}
                  className={cx(
                    "block px-4 py-3 text-sm font-medium border-l-4",
                    isActive(l.to)
                      ? "text-near-black border-uganda-yellow bg-slate-50"
                      : "text-slate-700 border-transparent hover:bg-slate-50"
                  )}
                >
                  {l.label}
                </Link>
              ))}
            </nav>
          </aside>
        </div>
      )}
    </header>
  );
}
