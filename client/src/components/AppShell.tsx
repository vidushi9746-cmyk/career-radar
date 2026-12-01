import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { useTheme } from "@/contexts/ThemeContext";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import {
  BarChart3,
  Bell,
  Briefcase,
  CheckCheck,
  Compass,
  FlaskConical,
  Inbox,
  LogIn,
  LogOut,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  UserCircle2,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Link, useLocation } from "wouter";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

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
  const {
    isDemoMode,
    demoApplications,
    demoNotifications,
    demoUnreadCount,
    enableDemoMode,
    disableDemoMode,
    resetDemoData,
    seedFromCatalogIfNeeded,
    markDemoNotificationRead,
    markAllDemoNotificationsRead,
  } = useDemoMode();
  const [inboxOpen, setInboxOpen] = useState(false);
  const utils = trpc.useUtils();

  const applicationsQuery = trpc.applications.list.useQuery(undefined, {
    enabled: isAuthenticated,
    staleTime: 30_000,
  });

  const notificationsQuery = trpc.notifications.list.useQuery(undefined, {
    enabled: isAuthenticated,
    staleTime: 30_000,
  });

  // Ensure demo applications & inbox notifications are seeded with real catalog IDs whenever demo mode turns on
  const demoCatalogQuery = trpc.opportunities.list.useQuery(
    { sortBy: "newest" },
    {
      enabled: !isAuthenticated && isDemoMode && demoApplications.length === 0,
      staleTime: 60_000,
    }
  );

  useEffect(() => {
    if (!isAuthenticated && isDemoMode && demoCatalogQuery.data?.items?.length) {
      seedFromCatalogIfNeeded(demoCatalogQuery.data.items);
    }
  }, [isAuthenticated, isDemoMode, demoCatalogQuery.data, seedFromCatalogIfNeeded]);

  const markReadMutation = trpc.notifications.markRead.useMutation({
    onSuccess: () => utils.notifications.list.invalidate(),
  });
  const markAllReadMutation = trpc.notifications.markAllRead.useMutation({
    onSuccess: () => {
      utils.notifications.list.invalidate();
      toast.success("All notifications marked as read");
    },
  });

  const isDemoActive = !isAuthenticated && isDemoMode;
  const trackedCount = isAuthenticated
    ? (applicationsQuery.data?.length ?? 0)
    : isDemoActive
      ? demoApplications.length
      : 0;

  const inboxItems = isAuthenticated
    ? (notificationsQuery.data?.items ?? [])
    : isDemoActive
      ? demoNotifications
      : [];
  const unreadCount = isAuthenticated
    ? (notificationsQuery.data?.unreadCount ?? 0)
    : isDemoActive
      ? demoUnreadCount
      : 0;

  const isNavActive = (href: string) => {
    if (href === "/") return location === "/" || location.startsWith("/opportunities/");
    return location === href || location.startsWith(`${href}/`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Interactive Recruiter Demo Mode Banner */}
      {isDemoActive && (
        <div className="border-b border-blue-200 dark:border-blue-900/70 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 text-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 font-semibold shrink-0">
                <FlaskConical className="h-3.5 w-3.5" />
                Recruiter Demo Mode
              </span>
              <span className="truncate text-white/90">
                Interactive sample profile, 6-stage pipeline, alerts &amp; AI analyzer active locally — zero signup required.
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  resetDemoData();
                  toast.success("Demo workspace reset to defaults");
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[11px] font-medium transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
              <button
                type="button"
                onClick={() => startLogin()}
                className="inline-flex items-center gap-1 rounded-full bg-white text-blue-700 hover:bg-blue-50 px-2.5 py-1 text-[11px] font-semibold transition-colors"
              >
                Sign In to Save
              </button>
              <button
                type="button"
                onClick={() => {
                  disableDemoMode();
                  toast.info("Exited Recruiter Demo Mode");
                }}
                aria-label="Exit demo mode"
                className="inline-flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 p-1 transition-colors"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Header */}
      <header className="sticky top-0 z-40 border-b border-border/80 bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6">
          {/* Brand */}
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <BrandMark />
            <div className="flex flex-col leading-none">
              <span className="font-display text-base sm:text-lg font-bold tracking-tight text-foreground">
                CareerRadar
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
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Notification Inbox Bell */}
            {(isAuthenticated || isDemoActive) && (
              <Popover open={inboxOpen} onOpenChange={setInboxOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Watchlist notification inbox"
                    className="relative h-9 w-9 rounded-full"
                  >
                    <Inbox className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-mono-tabular font-bold text-white ring-2 ring-card">
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  className="w-80 sm:w-96 p-0 rounded-2xl overflow-hidden shadow-lg"
                >
                  <div className="flex items-center justify-between border-b border-border px-4 py-3 bg-secondary/40">
                    <div>
                      <h3 className="font-display text-sm font-semibold">
                        Watchlist Inbox
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        {unreadCount > 0
                          ? `${unreadCount} unread alert match${unreadCount === 1 ? "" : "es"}`
                          : "All caught up on watchlist matches"}
                      </p>
                    </div>
                    {unreadCount > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          if (isAuthenticated) {
                            markAllReadMutation.mutate();
                          } else {
                            markAllDemoNotificationsRead();
                            toast.success("Demo notifications marked as read");
                          }
                        }}
                        className="h-7 rounded-lg px-2 text-xs gap-1 text-primary"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark all read
                      </Button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-border/70">
                    {inboxItems.length === 0 ? (
                      <div className="p-6 text-center text-xs text-muted-foreground">
                        <Bell className="h-6 w-6 mx-auto mb-2 opacity-40" />
                        <p className="font-medium text-foreground">No alert notifications yet</p>
                        <p className="mt-1">
                          Create an active rule in Alerts and daily feed syncs will dispatch new matches here.
                        </p>
                      </div>
                    ) : (
                      inboxItems.slice(0, 12).map(item => (
                        <Link
                          key={item.id}
                          href={`/opportunities/${item.opportunityId}`}
                          onClick={() => {
                            if (!item.isRead) {
                              if (isAuthenticated) {
                                markReadMutation.mutate({ id: item.id });
                              } else {
                                markDemoNotificationRead(item.id);
                              }
                            }
                            setInboxOpen(false);
                          }}
                          className={cn(
                            "block px-4 py-3 hover:bg-secondary/50 transition-colors",
                            !item.isRead && "bg-primary/[0.04]"
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                {!item.isRead && (
                                  <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                                )}
                                <span className="text-[10px] font-semibold uppercase tracking-wider text-primary truncate">
                                  {item.alertName}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs font-semibold text-foreground line-clamp-1">
                                {item.opportunity.title}
                              </p>
                              <p className="text-[11px] text-muted-foreground truncate">
                                {item.opportunity.company} · {item.opportunity.location}
                              </p>
                            </div>
                            <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-[10px] font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                              {item.matchScore}%
                            </span>
                          </div>
                          <div className="mt-1 text-[10px] text-muted-foreground">
                            {formatDistanceToNow(new Date(item.createdAt), {
                              addSuffix: true,
                            })}
                          </div>
                        </Link>
                      ))
                    )}
                  </div>

                  <div className="border-t border-border px-4 py-2.5 bg-secondary/30 flex items-center justify-between text-xs">
                    <Link
                      href="/alerts"
                      onClick={() => setInboxOpen(false)}
                      className="font-medium text-primary hover:underline"
                    >
                      Manage Watchlist Rules →
                    </Link>
                    <span className="text-[10px] font-mono-tabular text-muted-foreground">
                      Daily 08:00 UTC
                    </span>
                  </div>
                </PopoverContent>
              </Popover>
            )}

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
              <div className="flex items-center gap-1.5">
                {!isDemoMode && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      enableDemoMode();
                      toast.success(
                        "Recruiter Demo Mode activated — explore Tracker, Alerts, Analytics & AI Gap Analyzer!"
                      );
                    }}
                    className="h-9 rounded-full px-3 text-xs font-semibold gap-1.5 border-primary/30 text-primary hover:bg-primary/10"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Try Demo</span>
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  onClick={() => startLogin()}
                  className="h-9 rounded-full px-3.5 text-xs font-semibold gap-1.5 shadow-xs"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span className="hidden xs:inline">Sign In</span>
                  <span className="xs:hidden">Sign In</span>
                </Button>
              </div>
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
                  {item.href === "/alerts" && unreadCount > 0 && (
                    <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-mono-tabular font-bold text-white">
                      {unreadCount > 9 ? "9+" : unreadCount}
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
