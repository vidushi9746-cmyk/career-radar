import { useAuth } from "@/_core/hooks/useAuth";
import { AppShell } from "@/components/AppShell";
import {
  OpportunityCard,
  type OpportunityItem,
} from "@/components/OpportunityCard";
import { OpportunityDetailDrawer } from "@/components/OpportunityDetailDrawer";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { startLogin } from "@/const";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  EXPERIENCE_LEVELS,
  POPULAR_SKILLS,
  ROLE_CATEGORIES,
  ROLE_TYPES,
  WORK_MODES,
  formatRoleTypeLabel,
  formatWorkModeLabel,
  matchesAlertRule,
} from "@shared/matching";
import {
  Bell,
  BellPlus,
  Loader2,
  LogIn,
  Pencil,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

interface AlertFormState {
  id?: number;
  name: string;
  keywords: string;
  roleType: string;
  category: string;
  workMode: string;
  experienceLevel: string;
  skills: string[];
  minMatchScore: number;
}

const EMPTY_FORM: AlertFormState = {
  name: "",
  keywords: "",
  roleType: "internship",
  category: "all",
  workMode: "all",
  experienceLevel: "all",
  skills: [],
  minMatchScore: 0,
};

export default function Alerts() {
  const { isAuthenticated, loading } = useAuth();
  const {
    isDemoMode,
    demoProfile,
    demoApplications,
    demoAlerts,
    enableDemoMode,
    saveDemoApplication,
    createDemoAlert,
    updateDemoAlert,
    toggleDemoAlert,
    removeDemoAlert,
  } = useDemoMode();
  const utils = trpc.useUtils();
  const isDemoActive = !isAuthenticated && isDemoMode;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<AlertFormState>(EMPTY_FORM);
  const [customAlertSkill, setCustomAlertSkill] = useState("");
  const [selectedRuleId, setSelectedRuleId] = useState<number | "all">("all");
  const [selectedOppId, setSelectedOppId] = useState<number | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const alertsQuery = trpc.alerts.list.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const demoCatalogQuery = trpc.opportunities.list.useQuery(
    {
      sortBy: "newest",
      guestSkills: demoProfile.skills.slice(0, 40),
    },
    { enabled: isDemoActive, staleTime: 30_000 }
  );

  const createAlert = trpc.alerts.create.useMutation({
    onSuccess: () => {
      utils.alerts.list.invalidate();
      utils.notifications.list.invalidate();
      setDialogOpen(false);
      setForm(EMPTY_FORM);
      toast.success("Job alert rule created & inbox checked");
    },
    onError: err => toast.error(err.message),
  });

  const updateAlert = trpc.alerts.update.useMutation({
    onSuccess: () => {
      utils.alerts.list.invalidate();
      utils.notifications.list.invalidate();
      setDialogOpen(false);
      setForm(EMPTY_FORM);
      toast.success("Alert rule updated");
    },
    onError: err => toast.error(err.message),
  });

  const toggleAlert = trpc.alerts.toggle.useMutation({
    onSuccess: () => utils.alerts.list.invalidate(),
    onError: err => toast.error(err.message),
  });

  const deleteAlert = trpc.alerts.remove.useMutation({
    onSuccess: () => {
      utils.alerts.list.invalidate();
      setSelectedRuleId("all");
      toast.success("Alert rule deleted");
    },
    onError: err => toast.error(err.message),
  });

  const quickSave = trpc.applications.save.useMutation({
    onSuccess: () => {
      utils.alerts.list.invalidate();
      utils.applications.list.invalidate();
      utils.analytics.summary.invalidate();
      toast.success("Saved to Application Tracker");
    },
  });

  const demoComputed = useMemo(() => {
    if (!isDemoActive) return null;
    const demoAppMap = new Map(demoApplications.map(a => [a.opportunityId, a]));
    const opps = ((demoCatalogQuery.data?.items ?? []) as OpportunityItem[]).map(
      opp => {
        const demoApp = demoAppMap.get(opp.id);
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
      }
    );

    const rulesWithMatches = demoAlerts.map(rule => {
      const matches = opps.filter(opp =>
        matchesAlertRule(
          {
            keywords: rule.keywords,
            roleType: rule.roleType,
            category: rule.category,
            workMode: rule.workMode,
            experienceLevel: rule.experienceLevel,
            skills: rule.skills,
            minMatchScore: rule.minMatchScore,
          },
          {
            title: opp.title,
            company: opp.company,
            summary: opp.summary,
            location: opp.location,
            roleType: opp.roleType,
            category: opp.category,
            workMode: opp.workMode,
            experienceLevel: opp.experienceLevel,
            skills: opp.skills,
            matchScore: opp.match.score,
          }
        )
      );
      return {
        ...rule,
        matchedCount: matches.length,
        matchedOpportunityIds: matches.map(m => m.id),
      };
    });

    const matchedMap = new Map<
      number,
      { opportunity: OpportunityItem; matchedRuleNames: string[] }
    >();
    for (const rule of rulesWithMatches) {
      if (!rule.isActive) continue;
      for (const oppId of rule.matchedOpportunityIds) {
        const opp = opps.find(o => o.id === oppId);
        if (!opp) continue;
        const existing = matchedMap.get(oppId);
        if (existing) {
          existing.matchedRuleNames.push(rule.name);
        } else {
          matchedMap.set(oppId, {
            opportunity: opp,
            matchedRuleNames: [rule.name],
          });
        }
      }
    }
    return {
      rules: rulesWithMatches,
      combinedFeed: Array.from(matchedMap.values()),
      hasActiveProfile: demoProfile.skills.length > 0,
    };
  }, [isDemoActive, demoCatalogQuery.data?.items, demoApplications, demoAlerts, demoProfile.skills.length]);

  const rules = isDemoActive
    ? (demoComputed?.rules ?? [])
    : (alertsQuery.data?.rules ?? []);
  const combinedFeed = isDemoActive
    ? (demoComputed?.combinedFeed ?? [])
    : (alertsQuery.data?.combinedFeed ?? []);
  const hasActiveProfile = isDemoActive
    ? Boolean(demoComputed?.hasActiveProfile)
    : Boolean(alertsQuery.data?.hasActiveProfile);

  const selectedOpp = useMemo(
    () =>
      (combinedFeed.find(entry => entry.opportunity.id === selectedOppId)
        ?.opportunity as OpportunityItem | undefined) ?? null,
    [combinedFeed, selectedOppId]
  );

  const visibleFeed = useMemo(() => {
    if (selectedRuleId === "all") return combinedFeed;
    const rule = rules.find(r => r.id === selectedRuleId);
    if (!rule) return combinedFeed;
    const idSet = new Set(rule.matchedOpportunityIds);
    return combinedFeed.filter(entry => idSet.has(entry.opportunity.id));
  }, [combinedFeed, rules, selectedRuleId]);

  const openNewDialog = () => {
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEditDialog = (rule: (typeof rules)[number]) => {
    setForm({
      id: rule.id,
      name: rule.name,
      keywords: rule.keywords,
      roleType: rule.roleType,
      category: rule.category,
      workMode: rule.workMode,
      experienceLevel: rule.experienceLevel,
      skills: rule.skills,
      minMatchScore: rule.minMatchScore,
    });
    setDialogOpen(true);
  };

  const handleSubmitForm = () => {
    if (form.name.trim().length < 2) {
      toast.error("Please give your alert rule a name (at least 2 characters).");
      return;
    }
    const payload = {
      name: form.name.trim(),
      keywords: form.keywords.trim(),
      roleType: form.roleType,
      category: form.category,
      workMode: form.workMode,
      experienceLevel: form.experienceLevel,
      skills: form.skills,
      minMatchScore: form.minMatchScore,
    };
    if (isDemoActive) {
      if (form.id) {
        updateDemoAlert(form.id, payload);
        toast.success("Demo alert rule updated");
      } else {
        createDemoAlert(payload);
        toast.success("Demo alert rule created");
      }
      setDialogOpen(false);
      setForm(EMPTY_FORM);
      return;
    }
    if (form.id) {
      updateAlert.mutate({ id: form.id, ...payload });
    } else {
      createAlert.mutate(payload);
    }
  };

  const toggleFormSkill = (skill: string) => {
    setForm(prev => {
      const exists = prev.skills.includes(skill);
      return {
        ...prev,
        skills: exists
          ? prev.skills.filter(s => s !== skill)
          : [...prev.skills, skill],
      };
    });
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold">
              Job Alerts &amp; Watchlist
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Save personalized criteria by keywords, role type, skills, and work mode to
              monitor newly matched openings in one focused feed.
            </p>
          </div>
          {(isAuthenticated || isDemoActive) && (
            <Button
              type="button"
              onClick={openNewDialog}
              className="rounded-xl gap-2 font-semibold shadow-xs"
            >
              <BellPlus className="h-4 w-4" />
              New Alert Rule
            </Button>
          )}
        </div>

        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : !isAuthenticated && !isDemoActive ? (
          <div className="mt-8 rounded-2xl border border-border bg-card p-8 sm:p-12 text-center max-w-xl mx-auto">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-primary">
              <Bell className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold">
              Create Custom Internship &amp; Job Alerts
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Sign in to save watchlist rules like &ldquo;Remote React Internships&rdquo; or
              &ldquo;Entry-Level Python &amp; AI Roles&rdquo; and instantly see every matching
              opening as feeds refresh.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <Button
                type="button"
                onClick={() => {
                  enableDemoMode();
                  toast.success("Loaded 2 active demo watchlist rules!");
                }}
                className="rounded-xl h-10 px-5 gap-2 font-semibold"
              >
                <Sparkles className="h-4 w-4" />
                Try Interactive Demo
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => startLogin()}
                className="rounded-xl h-10 px-5 gap-2 font-semibold"
              >
                <LogIn className="h-4 w-4" />
                Sign In
              </Button>
            </div>
          </div>
        ) : (isAuthenticated ? alertsQuery.isLoading : demoCatalogQuery.isLoading) ? (
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 h-64 rounded-2xl border border-border bg-card animate-pulse" />
            <div className="lg:col-span-8 h-64 rounded-2xl border border-border bg-card animate-pulse" />
          </div>
        ) : isAuthenticated && alertsQuery.isError ? (
          <div className="mt-8 rounded-2xl border border-destructive/30 bg-card p-8 text-center max-w-xl mx-auto">
            <p className="font-display font-semibold">
              Could not load your job alerts
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {alertsQuery.error.message}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => alertsQuery.refetch()}
              className="mt-4 rounded-xl"
            >
              Retry
            </Button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Saved Alert Rules Column */}
            <section className="lg:col-span-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  Your Watchlist Rules ({rules.length})
                </h2>
                {selectedRuleId !== "all" && (
                  <button
                    type="button"
                    onClick={() => setSelectedRuleId("all")}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Show all active
                  </button>
                )}
              </div>

              {rules.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-card p-6 text-center">
                  <p className="font-display font-semibold text-sm">
                    No alert rules saved yet
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Create your first rule to automatically catch internships and jobs
                    matching your target stack.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={openNewDialog}
                    className="mt-4 rounded-xl gap-1.5"
                  >
                    <BellPlus className="h-3.5 w-3.5" />
                    Create Alert Rule
                  </Button>
                </div>
              ) : (
                rules.map(rule => {
                  const isSelected = selectedRuleId === rule.id;
                  return (
                    <div
                      key={rule.id}
                      onClick={() =>
                        setSelectedRuleId(isSelected ? "all" : rule.id)
                      }
                      role="button"
                      tabIndex={0}
                      onKeyDown={e => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedRuleId(isSelected ? "all" : rule.id);
                        }
                      }}
                      className={cn(
                        "rounded-2xl border bg-card p-4 transition-all",
                        isSelected
                          ? "border-primary ring-1 ring-primary/20 shadow-xs"
                          : "border-border hover:border-primary/40",
                        !rule.isActive && "opacity-65"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-display text-sm font-semibold text-foreground truncate">
                            {rule.name}
                          </h3>
                          <p className="mt-0.5 text-xs font-mono-tabular text-primary font-medium">
                            {rule.matchedCount}{" "}
                            {rule.matchedCount === 1 ? "match" : "matches"}
                          </p>
                        </div>
                        <div
                          onClick={e => e.stopPropagation()}
                          className="flex items-center gap-1"
                        >
                          <Switch
                            checked={rule.isActive}
                            onCheckedChange={checked =>
                              isDemoActive
                                ? toggleDemoAlert(rule.id, checked)
                                : toggleAlert.mutate({ id: rule.id, isActive: checked })
                            }
                            aria-label={`Toggle ${rule.name}`}
                          />
                        </div>
                      </div>

                      <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px]">
                        {rule.roleType !== "all" && (
                          <span className="rounded-md bg-secondary px-2 py-0.5 font-medium">
                            {formatRoleTypeLabel(rule.roleType)}
                          </span>
                        )}
                        {rule.workMode !== "all" && (
                          <span className="rounded-md bg-secondary px-2 py-0.5 font-medium">
                            {formatWorkModeLabel(rule.workMode)}
                          </span>
                        )}
                        {rule.category !== "all" && (
                          <span className="rounded-md bg-secondary px-2 py-0.5">
                            {rule.category}
                          </span>
                        )}
                        {rule.keywords && (
                          <span className="rounded-md bg-accent px-2 py-0.5 text-accent-foreground">
                            &ldquo;{rule.keywords}&rdquo;
                          </span>
                        )}
                        {rule.minMatchScore > 0 && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 px-2 py-0.5 font-mono-tabular">
                            <Sparkles className="h-2.5 w-2.5" />
                            ≥{rule.minMatchScore}%
                          </span>
                        )}
                        {rule.skills.map(s => (
                          <span
                            key={s}
                            className="rounded-md border border-border px-1.5 py-0.5 text-muted-foreground"
                          >
                            {s}
                          </span>
                        ))}
                      </div>

                      <div
                        className="mt-3 pt-2.5 border-t border-border/60 flex items-center justify-end gap-1"
                        onClick={e => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditDialog(rule)}
                          className="h-7 px-2 text-xs gap-1"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            if (isDemoActive) {
                              removeDemoAlert(rule.id);
                              setSelectedRuleId("all");
                              toast.success("Demo alert rule deleted");
                            } else {
                              deleteAlert.mutate({ id: rule.id });
                            }
                          }}
                          className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive gap-1"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </section>

            {/* Matched Alerts Feed Column */}
            <section className="lg:col-span-8 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  Matched Opportunities Feed ({visibleFeed.length})
                </h2>
              </div>

              {visibleFeed.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
                  <p className="font-display font-semibold">
                    {rules.length === 0
                      ? "Save an alert rule to populate your matched feed"
                      : "No active listings match the selected alert criteria yet"}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Broaden your rule keywords or toggle an alert active to see live
                    matches.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {visibleFeed.map(entry => {
                    const opp = entry.opportunity as OpportunityItem;
                    return (
                      <OpportunityCard
                        key={opp.id}
                        opportunity={opp}
                        hasActiveProfile={hasActiveProfile}
                        onSelect={item => {
                          setSelectedOppId(item.id);
                          setDrawerOpen(true);
                        }}
                        onQuickSave={item => {
                          if (item.application) {
                            setSelectedOppId(item.id);
                            setDrawerOpen(true);
                          } else if (isDemoActive) {
                            saveDemoApplication({
                              opportunityId: item.id,
                              stage: "saved",
                            });
                            toast.success("Saved to Demo Application Tracker");
                          } else {
                            quickSave.mutate({
                              opportunityId: item.id,
                              stage: "saved",
                            });
                          }
                        }}
                        badgeNote={`Alert: ${entry.matchedRuleNames[0]}${entry.matchedRuleNames.length > 1 ? ` +${entry.matchedRuleNames.length - 1}` : ""}`}
                      />
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Create / Edit Alert Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-display">
              {form.id ? "Edit Job Alert Rule" : "Create Job Alert Rule"}
            </DialogTitle>
            <DialogDescription>
              Define the exact criteria you want CareerRadar to monitor.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs font-semibold text-muted-foreground">
                Alert Name
              </label>
              <Input
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                placeholder="e.g., Remote Frontend & Full-Stack Internships"
                className="mt-1.5 rounded-lg"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground">
                Keywords (comma-separated, optional)
              </label>
              <Input
                value={form.keywords}
                onChange={e => setForm({ ...form, keywords: e.target.value })}
                placeholder="e.g., React, Payments, Bengaluru, AI"
                className="mt-1.5 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground">
                  Role Type
                </label>
                <Select
                  value={form.roleType}
                  onValueChange={val => setForm({ ...form, roleType: val })}
                >
                  <SelectTrigger className="mt-1.5 rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    {ROLE_TYPES.map(rt => (
                      <SelectItem key={rt.value} value={rt.value}>
                        {rt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">
                  Work Mode
                </label>
                <Select
                  value={form.workMode}
                  onValueChange={val => setForm({ ...form, workMode: val })}
                >
                  <SelectTrigger className="mt-1.5 rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Any Mode</SelectItem>
                    {WORK_MODES.map(wm => (
                      <SelectItem key={wm.value} value={wm.value}>
                        {wm.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">
                  Category
                </label>
                <Select
                  value={form.category}
                  onValueChange={val => setForm({ ...form, category: val })}
                >
                  <SelectTrigger className="mt-1.5 rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Categories</SelectItem>
                    {ROLE_CATEGORIES.map(c => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">
                  Experience Level
                </label>
                <Select
                  value={form.experienceLevel}
                  onValueChange={val => setForm({ ...form, experienceLevel: val })}
                >
                  <SelectTrigger className="mt-1.5 rounded-lg">
                    <SelectValue />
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
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-muted-foreground">
                  Minimum Skill Match Score
                </label>
                <span className="font-mono-tabular text-xs font-semibold text-primary">
                  {form.minMatchScore > 0 ? `≥ ${form.minMatchScore}%` : "Any"}
                </span>
              </div>
              <div className="mt-2.5 px-1">
                <Slider
                  value={[form.minMatchScore]}
                  min={0}
                  max={100}
                  step={10}
                  onValueChange={([v]) => setForm({ ...form, minMatchScore: v ?? 0 })}
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground">
                Watched Skills (match any selected)
              </label>
              <div className="mt-2 flex gap-2">
                <Input
                  value={customAlertSkill}
                  onChange={e => setCustomAlertSkill(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const clean = customAlertSkill.trim();
                      if (clean && !form.skills.includes(clean) && form.skills.length < 20) {
                        setForm({ ...form, skills: [...form.skills, clean] });
                        setCustomAlertSkill("");
                      }
                    }
                  }}
                  placeholder="Add custom skill..."
                  className="h-8 text-xs rounded-lg"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const clean = customAlertSkill.trim();
                    if (clean && !form.skills.includes(clean) && form.skills.length < 20) {
                      setForm({ ...form, skills: [...form.skills, clean] });
                      setCustomAlertSkill("");
                    }
                  }}
                  className="h-8 rounded-lg text-xs"
                >
                  Add
                </Button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-1">
                {Array.from(new Set([...form.skills, ...POPULAR_SKILLS])).map(skill => {
                  const selected = form.skills.includes(skill);
                  return (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => toggleFormSkill(skill)}
                      className={cn(
                        "rounded-md border px-2 py-1 text-xs font-medium transition-colors",
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {skill}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialogOpen(false)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSubmitForm}
              disabled={createAlert.isPending || updateAlert.isPending}
              className="rounded-xl"
            >
              {form.id ? "Save Rule" : "Create Alert"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <OpportunityDetailDrawer
        opportunity={selectedOpp}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        hasActiveProfile={hasActiveProfile}
      />
    </AppShell>
  );
}
