import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { useTheme } from "@/contexts/ThemeContext";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  BarChart3,
  Bell,
  Briefcase,
  Compass,
  LogIn,
  LogOut,
  Moon,
  Sun,
  UserCircle2,
} from "lucide-react";
import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "./ui/button";

const NAV_ITEMS = [
  { href: "/", label: "Explore", icon: Compass },
  { href: "/alerts", label: "Alerts", icon: Bell },
  { href: "/tracker", label: "Tracker", icon: Briefcase },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/profile", label: "Profile", icon: UserCircle2 },
] as const;

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-blue-700 text-white shadow-xs",
        className
      )}
    >
      <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" aria-hidden="true">
        <circle cx="16" cy="16" r="10" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.6" />
        <path
          d="M6.5 17H11.5L14 10.5L17.5 21.5L20 15.5H25.5"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
        <span className="radar-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-background" />
      </span>
    </span>
  );
}

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const [location] = useLocation();
  const { user, isAuthenticated, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const applicationsQuery = trpc.applications.list.useQuery(undefined, {
    enabled: isAuthenticated,
    staleTime: 30_000,
  });

  const trackedCount = applicationsQuery.data?.length ?? 0;

  const isNavActive = (href: string) => {
    if (href === "/") return location === "/" || location.startsWith("/opportunities/");
    return location === href || location.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Top Header */}
      <header className="sticky top-0 z-40 border-b border-border/80 bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          {/* Brand */}
          <Link href="/" className="flex items-center gap-2.5 group">
            <BrandMark />
            <div className="flex flex-col leading-none">
              <span className="font-display text-base sm:text-lg font-bold tracking-tight text-foreground">
                RolePulse
              </span>
              <span className="hidden sm:inline text-[10px] font-mono-tabular uppercase tracking-wider text-muted-foreground">
                Internship &amp; Job Radar
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav
            className="hidden md:flex items-center gap-1 rounded-full border border-border/80 bg-secondary/60 p-1"
            aria-label="Primary navigation"
          >
            {NAV_ITEMS.map(item => {
              const Icon = item.icon;
              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-card text-primary shadow-xs ring-1 ring-border/70"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                  {item.href === "/tracker" && trackedCount > 0 && (
                    <span className="ml-0.5 rounded-full bg-primary/12 px-1.5 py-0.2 text-[11px] font-mono-tabular font-semibold text-primary">
                      {trackedCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            {toggleTheme && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={toggleTheme}
                aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                className="h-9 w-9 rounded-full"
              >
                {theme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </Button>
            )}

            {isAuthenticated && user ? (
              <div className="flex items-center gap-2">
                <Link
                  href="/profile"
                  className="hidden sm:inline-flex items-center gap-2 rounded-full border border-border bg-secondary/60 px-3 py-1.5 text-xs font-medium hover:bg-secondary transition-colors"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                    {(user.name || user.email || "U").slice(0, 1).toUpperCase()}
                  </span>
                  <span className="max-w-[110px] truncate">
                    {user.name || user.email || "Account"}
                  </span>
                </Link>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => logout()}
                  className="h-9 rounded-full px-3 text-xs gap-1.5"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() => startLogin()}
                className="h-9 rounded-full px-3.5 text-xs font-semibold gap-1.5 shadow-xs"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content — includes bottom spacing on mobile for fixed tab bar */}
      <main className="flex-1 pb-24 md:pb-12">{children}</main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-card/95 backdrop-blur-lg pb-safe"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
          {NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground"
                )}
              >
                <div className="relative">
                  <Icon className={cn("h-5 w-5", active && "stroke-[2.25]")} />
                  {item.href === "/tracker" && trackedCount > 0 && (
                    <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-mono-tabular font-bold text-primary-foreground">
                      {trackedCount > 9 ? "9+" : trackedCount}
                    </span>
                  )}
                </div>
                <span>{item.label}</span>
                {active && (
                  <span className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" />
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
