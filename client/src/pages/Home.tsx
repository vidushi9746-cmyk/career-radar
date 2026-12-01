import { useAuth } from "@/_core/hooks/useAuth";
import { AppShell } from "@/components/AppShell";
import {
  OpportunityCard,
  type OpportunityItem,
} from "@/components/OpportunityCard";
import { OpportunityDetailDrawer } from "@/components/OpportunityDetailDrawer";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { startLogin } from "@/const";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { useGuestSkills } from "@/hooks/useGuestSkills";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  EXPERIENCE_LEVELS,
  ROLE_CATEGORIES,
  ROLE_TYPES,
  WORK_MODES,
} from "@shared/matching";
import { formatDistanceToNow } from "date-fns";
import {
  ArrowUpDown,
  Clock,
  Filter,
  Loader2,
  MapPin,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Link } from "wouter";

interface FilterState {
  search: string;
  roleType: string;
  category: string;
  workMode: string;
  experienceLevel: string;
  location: string;
  minStipendMonthly: number;
  maxStipendMonthly: number;
  deadlineWindow: "all" | "7d" | "14d" | "30d";
  source: string;
  sortBy: "newest" | "match" | "compensation" | "deadline";
}

const DEFAULT_FILTERS: FilterState = {
  search: "",
  roleType: "all",
  category: "all",
  workMode: "all",
  experienceLevel: "all",
  location: "",
  minStipendMonthly: 0,
  maxStipendMonthly: 15000,
  deadlineWindow: "all",
  source: "all",
  sortBy: "newest",
};

function FilterControls({
  filters,
  onChange,
  onReset,
  sources,
}: {
  filters: FilterState;
  onChange: (patch: Partial<FilterState>) => void;
  onReset: () => void;
  sources: string[];
}) {
  return (
    <div className="space-y-5 text-sm">
      {/* Role Type */}
      <div>
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Role Type
        </label>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onChange({ roleType: "all" })}
            className={cn(
              "rounded-lg border px-2.5 py-1.5 text-xs font-medium text-left transition-colors",
              filters.roleType === "all"
                ? "border-primary bg-accent text-accent-foreground"
                : "border-border bg-background text-muted-foreground hover:text-foreground"
            )}
          >
            All Types
          </button>
          {ROLE_TYPES.map(rt => (
            <button
              key={rt.value}
              type="button"
              onClick={() => onChange({ roleType: rt.value })}
              className={cn(
                "rounded-lg border px-2.5 py-1.5 text-xs font-medium text-left transition-colors",
                filters.roleType === rt.value
                  ? "border-primary bg-accent text-accent-foreground"
                  : "border-border bg-background text-muted-foreground hover:text-foreground"
              )}
            >
              {rt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Category */}
      <div>
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Role Category
        </label>
        <Select
          value={filters.category}
          onValueChange={val => onChange({ category: val })}
        >
          <SelectTrigger className="mt-2 h-9 rounded-lg text-xs bg-background">
            <SelectValue placeholder="All Categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            {ROLE_CATEGORIES.map(cat => (
              <SelectItem key={cat} value={cat}>
                {cat}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Work Mode */}
      <div>
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Work Mode
        </label>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onChange({ workMode: "all" })}
            className={cn(
              "rounded-lg border px-2.5 py-1.5 text-xs font-medium text-left transition-colors",
              filters.workMode === "all"
                ? "border-primary bg-accent text-accent-foreground"
                : "border-border bg-background text-muted-foreground hover:text-foreground"
            )}
          >
            Any Mode
          </button>
          {WORK_MODES.map(wm => (
            <button
              key={wm.value}
              type="button"
              onClick={() => onChange({ workMode: wm.value })}
              className={cn(
                "rounded-lg border px-2.5 py-1.5 text-xs font-medium text-left transition-colors",
                filters.workMode === wm.value
                  ? "border-primary bg-accent text-accent-foreground"
                  : "border-border bg-background text-muted-foreground hover:text-foreground"
              )}
            >
              {wm.label}
            </button>
          ))}
        </div>
      </div>

      {/* Experience Level */}
      <div>
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Experience Level
        </label>
        <Select
          value={filters.experienceLevel}
          onValueChange={val => onChange({ experienceLevel: val })}
        >
          <SelectTrigger className="mt-2 h-9 rounded-lg text-xs bg-background">
            <SelectValue placeholder="All Levels" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Levels</SelectItem>
            {EXPERIENCE_LEVELS.map(lvl => (
              <SelectItem key={lvl.value} value={lvl.value}>
                {lvl.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Location */}
      <div>
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Location
        </label>
        <div className="relative mt-2">
          <MapPin className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={filters.location}
            onChange={e => onChange({ location: e.target.value })}
            placeholder="e.g. Bengaluru, Remote, NY..."
            className="h-9 pl-8 text-xs rounded-lg bg-background"
          />
        </div>
      </div>

      {/* Min Monthly Stipend / Salary */}
      <div>
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Monthly Comp Range
          </label>
          <span className="font-mono-tabular text-xs font-semibold text-primary">
            {filters.minStipendMonthly === 0 && filters.maxStipendMonthly >= 15000
              ? "Any"
              : `$${filters.minStipendMonthly.toLocaleString()}–$${filters.maxStipendMonthly >= 15000 ? "15k+" : filters.maxStipendMonthly.toLocaleString()}/mo`}
          </span>
        </div>
        <div className="mt-3 px-1">
          <Slider
            value={[filters.minStipendMonthly, filters.maxStipendMonthly]}
            min={0}
            max={15000}
            step={500}
            onValueChange={([minV, maxV]) =>
              onChange({
                minStipendMonthly: minV ?? 0,
                maxStipendMonthly: maxV ?? 15000,
              })
            }
          />
        </div>
      </div>

      {/* Deadline Window */}
      <div>
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Application Deadline
        </label>
        <Select
          value={filters.deadlineWindow}
          onValueChange={val =>
            onChange({ deadlineWindow: val as FilterState["deadlineWindow"] })
          }
        >
          <SelectTrigger className="mt-2 h-9 rounded-lg text-xs bg-background">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any deadline</SelectItem>
            <SelectItem value="7d">Closing within 7 days</SelectItem>
            <SelectItem value="14d">Closing within 14 days</SelectItem>
            <SelectItem value="30d">Closing within 30 days</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Source */}
      <div>
        <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Feed Source
        </label>
        <Select
          value={filters.source}
          onValueChange={val => onChange({ source: val })}
        >
          <SelectTrigger className="mt-2 h-9 rounded-lg text-xs bg-background">
            <SelectValue placeholder="All Sources" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Sources</SelectItem>
            {sources.map(src => (
              <SelectItem key={src} value={src} className="capitalize">
                {src}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onReset}
        className="w-full rounded-lg gap-1.5 text-xs"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        Reset All Filters
      </Button>
    </div>
  );
}

export default function Home() {
  const { isAuthenticated } = useAuth();
  const {
    isDemoMode,
    demoProfile,
    demoApplications,
    enableDemoMode,
    saveDemoApplication,
  } = useDemoMode();
  const { guestSkills } = useGuestSkills();
  const utils = trpc.useUtils();

  const isDemoActive = !isAuthenticated && isDemoMode;
  const effectiveGuestSkills = isDemoActive ? demoProfile.skills : guestSkills;

  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [selectedOpportunityId, setSelectedOpportunityId] = useState<number | null>(
    null
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const listQuery = trpc.opportunities.list.useQuery(
    {
      search: filters.search || undefined,
      roleType: filters.roleType !== "all" ? filters.roleType : undefined,
      category: filters.category !== "all" ? filters.category : undefined,
      workMode: filters.workMode !== "all" ? filters.workMode : undefined,
      experienceLevel:
        filters.experienceLevel !== "all" ? filters.experienceLevel : undefined,
      location: filters.location || undefined,
      minStipendMonthly:
        filters.minStipendMonthly > 0 ? filters.minStipendMonthly : undefined,
      maxStipendMonthly:
        filters.maxStipendMonthly < 15000 ? filters.maxStipendMonthly : undefined,
      deadlineWindow: filters.deadlineWindow,
      source: filters.source !== "all" ? filters.source : undefined,
      sortBy: filters.sortBy,
      guestSkills: !isAuthenticated
        ? effectiveGuestSkills.slice(0, 40)
        : undefined,
    },
    { staleTime: 20_000 }
  );

  const syncMutation = trpc.opportunities.syncNow.useMutation({
    onSuccess: data => {
      utils.opportunities.list.invalidate();
      utils.analytics.summary.invalidate();
      utils.alerts.list.invalidate();
      utils.notifications.list.invalidate();
      if (data.throttled) {
        toast.info("Live feeds were synced just moments ago.");
      } else {
        const alertSuffix =
          data.newNotifications && data.newNotifications > 0
            ? ` · ${data.newNotifications} new alert match${data.newNotifications === 1 ? "" : "es"}`
            : "";
        toast.success(
          `Synced ${data.totalFetched} listings (${data.totalInserted} new, ${data.totalDeduped} deduped${alertSuffix})`
        );
      }
    },
    onError: err => {
      toast.error(err.message || "Sync failed");
    },
  });

  const quickSaveMutation = trpc.applications.save.useMutation({
    onSuccess: () => {
      utils.opportunities.list.invalidate();
      utils.applications.list.invalidate();
      utils.analytics.summary.invalidate();
      toast.success("Saved to your Application Tracker");
    },
    onError: err => {
      toast.error(err.message || "Could not save opportunity");
    },
  });

  const updateFilters = (patch: Partial<FilterState>) => {
    setFilters(prev => ({ ...prev, ...patch }));
  };

  const resetFilters = () => setFilters(DEFAULT_FILTERS);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.roleType !== "all") count++;
    if (filters.category !== "all") count++;
    if (filters.workMode !== "all") count++;
    if (filters.experienceLevel !== "all") count++;
    if (filters.location.trim()) count++;
    if (filters.minStipendMonthly > 0) count++;
    if (filters.maxStipendMonthly < 15000) count++;
    if (filters.deadlineWindow !== "all") count++;
    if (filters.source !== "all") count++;
    return count;
  }, [filters]);

  const items = useMemo(() => {
    const raw = (listQuery.data?.items ?? []) as OpportunityItem[];
    if (!isDemoActive) return raw;
    const demoMap = new Map(demoApplications.map(a => [a.opportunityId, a]));
    return raw.map(opp => {
      const demoApp = demoMap.get(opp.id);
      if (!demoApp) return opp;
      return {
        ...opp,
        application: {
          id: demoApp.id,
          stage: demoApp.stage,
          notes: demoApp.notes,
          nextStep: demoApp.nextStep,
          appliedAt: demoApp.appliedAt ? new Date(demoApp.appliedAt) : null,
          customDeadlineAt: demoApp.customDeadlineAt
            ? new Date(demoApp.customDeadlineAt)
            : null,
          updatedAt: new Date(demoApp.updatedAt),
        },
      };
    });
  }, [listQuery.data?.items, isDemoActive, demoApplications]);

  const selectedOpportunity = useMemo(
    () => items.find(i => i.id === selectedOpportunityId) ?? null,
    [items, selectedOpportunityId]
  );

  const availableSources = useMemo(() => {
    const keys = Object.keys(listQuery.data?.facets.sources ?? {});
    return keys.length > 0
      ? keys
      : ["curated", "greenhouse", "lever", "remotive", "arbeitnow", "jobicy"];
  }, [listQuery.data?.facets.sources]);

  const handleOpenDetail = (opp: OpportunityItem) => {
    setSelectedOpportunityId(opp.id);
    setDrawerOpen(true);
  };

  const handleQuickSave = (opp: OpportunityItem) => {
    if (!isAuthenticated) {
      if (isDemoMode) {
        if (opp.application) {
          handleOpenDetail(opp);
          return;
        }
        saveDemoApplication({ opportunityId: opp.id, stage: "saved" });
        toast.success("Saved to Demo Application Tracker");
        return;
      }
      toast.info("Sign in or click Try Demo to bookmark roles and track applications.");
      startLogin();
      return;
    }
    if (opp.application) {
      handleOpenDetail(opp);
      return;
    }
    quickSaveMutation.mutate({ opportunityId: opp.id, stage: "saved" });
  };

  return (
    <AppShell>
      {/* Compact Editorial Radar Hero */}
      <section className="border-b border-border/80 bg-card/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-5 sm:py-7">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200/90 bg-emerald-50/90 dark:border-emerald-800/60 dark:bg-emerald-950/50 px-3 py-1 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                <span className="relative flex h-2 w-2">
                  <span className="radar-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                <span className="font-mono-tabular">
                  {listQuery.data?.totalCatalogCount ?? 0} live openings
                </span>
                {listQuery.data?.lastSyncedAt && (
                  <span className="hidden sm:inline text-emerald-700/80 dark:text-emerald-300/80">
                    · synced{" "}
                    {formatDistanceToNow(new Date(listQuery.data.lastSyncedAt), {
                      addSuffix: true,
                    })}
                  </span>
                )}
              </div>

              <h1 className="mt-3 font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-foreground">
                Every fresh internship &amp; job, scored to your exact stack.
              </h1>
              <p className="mt-1.5 text-sm sm:text-base text-muted-foreground">
                Aggregated from live public job boards and curated early-career portals
                with transparent skill matching, custom watchlist alerts, and a 6-stage
                application tracker.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={() => syncMutation.mutate({ includeLiveApis: true })}
                disabled={syncMutation.isPending}
                className="h-10 rounded-xl gap-2 text-xs sm:text-sm font-medium bg-card shadow-xs"
              >
                {syncMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                ) : (
                  <RefreshCw className="h-4 w-4 text-primary" />
                )}
                <span>
                  {syncMutation.isPending ? "Syncing Live Boards..." : "Sync Live Boards"}
                </span>
              </Button>

              <Link href="/profile">
                <Button
                  type="button"
                  variant="secondary"
                  className="h-10 rounded-xl gap-1.5 text-xs sm:text-sm font-medium"
                >
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span>
                    {isAuthenticated
                      ? "Edit Skill Profile"
                      : isDemoActive
                        ? `Demo Skills (${demoProfile.skills.length})`
                        : `Skills (${guestSkills.length})`}
                  </span>
                </Button>
              </Link>
              {!isAuthenticated && !isDemoMode && (
                <Button
                  type="button"
                  onClick={() => {
                    enableDemoMode();
                    toast.success(
                      "Recruiter Demo Mode active — try Tracker, Alerts, Analytics & AI Gap Analyzer!"
                    );
                  }}
                  className="h-10 rounded-xl gap-1.5 text-xs sm:text-sm font-semibold shadow-xs"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Try Recruiter Demo</span>
                </Button>
              )}
            </div>
          </div>

          {/* Search Bar + Sort + Mobile Filter Trigger */}
          <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={filters.search}
                onChange={e => updateFilters({ search: e.target.value })}
                placeholder="Search roles, companies, or skills (e.g. React, Stripe, ML Intern)..."
                className="h-10 pl-10 pr-9 rounded-xl bg-background text-sm"
              />
              {filters.search && (
                <button
                  type="button"
                  onClick={() => updateFilters({ search: "" })}
                  aria-label="Clear search"
                  className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Select
                value={filters.sortBy}
                onValueChange={val =>
                  updateFilters({ sortBy: val as FilterState["sortBy"] })
                }
              >
                <SelectTrigger className="h-10 w-full sm:w-[175px] rounded-xl bg-background text-xs sm:text-sm">
                  <ArrowUpDown className="h-3.5 w-3.5 mr-1.5 text-muted-foreground shrink-0" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest First</SelectItem>
                  <SelectItem value="match">Best Skill Match</SelectItem>
                  <SelectItem value="compensation">Highest Comp</SelectItem>
                  <SelectItem value="deadline">Closing Soonest</SelectItem>
                </SelectContent>
              </Select>

              {/* Mobile Slide-Up Filter Sheet */}
              <div className="lg:hidden">
                <Drawer open={mobileFilterOpen} onOpenChange={setMobileFilterOpen}>
                  <DrawerTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10 rounded-xl gap-1.5 px-3.5 bg-background shrink-0"
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                      <span className="text-xs sm:text-sm">Filters</span>
                      {activeFilterCount > 0 && (
                        <span className="ml-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-mono-tabular font-semibold text-primary-foreground">
                          {activeFilterCount}
                        </span>
                      )}
                    </Button>
                  </DrawerTrigger>
                  <DrawerContent className="max-h-[85vh]">
                    <DrawerHeader className="text-left pb-2">
                      <DrawerTitle className="font-display text-lg">
                        Filter Opportunities
                      </DrawerTitle>
                    </DrawerHeader>
                    <div className="overflow-y-auto px-4 pb-4">
                      <FilterControls
                        filters={filters}
                        onChange={updateFilters}
                        onReset={resetFilters}
                        sources={availableSources}
                      />
                    </div>
                    <DrawerFooter className="pt-2 border-t border-border">
                      <DrawerClose asChild>
                        <Button className="w-full rounded-xl h-11 font-semibold">
                          Show {listQuery.data?.filteredCount ?? 0} Opportunities
                        </Button>
                      </DrawerClose>
                    </DrawerFooter>
                  </DrawerContent>
                </Drawer>
              </div>
            </div>
          </div>

          {/* Quick Horizontal Filter Chips (Great for Mobile One-Thumb Browsing) */}
          <div className="mt-3 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {[
              {
                label: "All",
                active:
                  filters.roleType === "all" &&
                  filters.workMode === "all" &&
                  filters.deadlineWindow === "all",
                onClick: () =>
                  updateFilters({
                    roleType: "all",
                    workMode: "all",
                    deadlineWindow: "all",
                  }),
              },
              {
                label: `Internships (${listQuery.data?.facets.roleTypes.internship ?? 0})`,
                active: filters.roleType === "internship",
                onClick: () =>
                  updateFilters({
                    roleType: filters.roleType === "internship" ? "all" : "internship",
                  }),
              },
              {
                label: `Full-Time (${listQuery.data?.facets.roleTypes.full_time ?? 0})`,
                active: filters.roleType === "full_time",
                onClick: () =>
                  updateFilters({
                    roleType: filters.roleType === "full_time" ? "all" : "full_time",
                  }),
              },
              {
                label: "Remote Only",
                active: filters.workMode === "remote",
                onClick: () =>
                  updateFilters({
                    workMode: filters.workMode === "remote" ? "all" : "remote",
                  }),
              },
              {
                label: "Closing ≤ 7d",
                active: filters.deadlineWindow === "7d",
                icon: Clock,
                onClick: () =>
                  updateFilters({
                    deadlineWindow: filters.deadlineWindow === "7d" ? "all" : "7d",
                  }),
              },
              {
                label: "Top Skill Match",
                active: filters.sortBy === "match",
                icon: Sparkles,
                onClick: () =>
                  updateFilters({
                    sortBy: filters.sortBy === "match" ? "newest" : "match",
                  }),
              },
            ].map(chip => {
              const Icon = chip.icon;
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={chip.onClick}
                  className={cn(
                    "inline-flex items-center gap-1.5 shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    chip.active
                      ? "border-primary bg-primary text-primary-foreground shadow-xs"
                      : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  )}
                >
                  {Icon && <Icon className="h-3 w-3" />}
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Split Workspace: Desktop Left Filter Rail + Feed */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6">
        <div className="flex items-start gap-7">
          {/* Desktop Left Filter Rail */}
          <aside className="hidden lg:block w-64 shrink-0 sticky top-20 rounded-2xl border border-border/90 bg-card p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-sm font-semibold flex items-center gap-1.5">
                <Filter className="h-4 w-4 text-primary" />
                Refine Feed
              </h2>
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-mono-tabular font-semibold text-primary">
                  {activeFilterCount} active
                </span>
              )}
            </div>
            <FilterControls
              filters={filters}
              onChange={updateFilters}
              onReset={resetFilters}
              sources={availableSources}
            />
          </aside>

          {/* Feed Stream */}
          <div className="flex-1 min-w-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <span className="font-mono-tabular font-semibold text-foreground">
                  {listQuery.data?.filteredCount ?? 0}
                </span>
                <span>
                  {(listQuery.data?.filteredCount ?? 0) === 1
                    ? "matching opportunity"
                    : "matching opportunities"}
                </span>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="text-primary hover:underline font-medium"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular">
                <Radio className="h-3.5 w-3.5 text-emerald-500" />
                <span>
                  Sources: {availableSources.join(" · ")}
                </span>
              </div>
            </div>

            {listQuery.isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-44 rounded-2xl border border-border bg-card p-5 animate-pulse"
                  >
                    <div className="flex gap-3">
                      <div className="h-10 w-10 rounded-xl bg-secondary" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3 w-36 rounded bg-secondary" />
                        <div className="h-5 w-2/3 rounded bg-secondary" />
                      </div>
                    </div>
                    <div className="mt-4 h-3 w-full rounded bg-secondary" />
                    <div className="mt-2 h-3 w-4/5 rounded bg-secondary" />
                  </div>
                ))}
              </div>
            ) : listQuery.isError ? (
              <div className="rounded-2xl border border-destructive/30 bg-card p-8 text-center">
                <p className="font-display font-semibold text-foreground">
                  Unable to load opportunities right now
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {listQuery.error.message}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => listQuery.refetch()}
                  className="mt-4 rounded-xl"
                >
                  Retry
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
                <p className="font-display text-lg font-semibold">
                  No opportunities match these filters
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Try broadening your search, lowering the stipend floor, or syncing
                  fresh listings from external boards.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resetFilters}
                    className="rounded-xl"
                  >
                    Reset Filters
                  </Button>
                  <Button
                    type="button"
                    onClick={() => syncMutation.mutate({ includeLiveApis: true })}
                    disabled={syncMutation.isPending}
                    className="rounded-xl gap-1.5"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Sync Live Boards
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {items.map(opportunity => (
                  <OpportunityCard
                    key={opportunity.id}
                    opportunity={opportunity}
                    hasActiveProfile={Boolean(listQuery.data?.hasActiveProfile)}
                    onSelect={handleOpenDetail}
                    onQuickSave={handleQuickSave}
                    isSaving={
                      quickSaveMutation.isPending &&
                      quickSaveMutation.variables?.opportunityId === opportunity.id
                    }
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Opportunity Detail Slide-Over Drawer */}
      <OpportunityDetailDrawer
        opportunity={selectedOpportunity}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        hasActiveProfile={Boolean(listQuery.data?.hasActiveProfile)}
      />
    </AppShell>
  );
}
