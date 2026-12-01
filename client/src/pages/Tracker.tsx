import { useAuth } from "@/_core/hooks/useAuth";
import { AppShell } from "@/components/AppShell";
import { CompanyAvatar } from "@/components/CompanyAvatar";
import { MatchBadge } from "@/components/MatchBadge";
import { getDeadlineBadge } from "@/components/OpportunityCard";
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
import { Textarea } from "@/components/ui/textarea";
import { startLogin } from "@/const";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { APPLICATION_STAGES, type ApplicationStage } from "@shared/matching";
import { format } from "date-fns";
import {
  Briefcase,
  Calendar,
  Compass,
  ExternalLink,
  FileEdit,
  Loader2,
  LogIn,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Link } from "wouter";

const STAGE_DOT: Record<ApplicationStage, string> = {
  saved: "bg-slate-400",
  applied: "bg-blue-500",
  oa: "bg-violet-500",
  interviewing: "bg-amber-500",
  offer: "bg-emerald-500",
  rejected: "bg-rose-500",
};

interface EditingAppState {
  id: number;
  title: string;
  company: string;
  stage: ApplicationStage;
  notes: string;
  nextStep: string;
  customDeadlineDate: string;
}

export default function Tracker() {
  const { isAuthenticated, loading } = useAuth();
  const {
    isDemoMode,
    demoProfile,
    demoApplications,
    enableDemoMode,
    updateDemoApplicationStage,
    updateDemoApplicationDetails,
    removeDemoApplication,
  } = useDemoMode();
  const utils = trpc.useUtils();
  const isDemoActive = !isAuthenticated && isDemoMode;

  const [mobileStage, setMobileStage] = useState<string>("all");
  const [editing, setEditing] = useState<EditingAppState | null>(null);

  const listQuery = trpc.applications.list.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const demoCatalogQuery = trpc.opportunities.list.useQuery(
    { sortBy: "newest", guestSkills: demoProfile.skills.slice(0, 40) },
    { enabled: isDemoActive, staleTime: 60_000 }
  );

  const updateStage = trpc.applications.updateStage.useMutation({
    onSuccess: () => {
      utils.applications.list.invalidate();
      utils.opportunities.list.invalidate();
      utils.analytics.summary.invalidate();
      toast.success("Stage updated");
    },
    onError: err => toast.error(err.message),
  });

  const updateDetails = trpc.applications.updateDetails.useMutation({
    onSuccess: () => {
      utils.applications.list.invalidate();
      utils.analytics.summary.invalidate();
      setEditing(null);
      toast.success("Application details saved");
    },
    onError: err => toast.error(err.message),
  });

  const removeApp = trpc.applications.remove.useMutation({
    onSuccess: () => {
      utils.applications.list.invalidate();
      utils.opportunities.list.invalidate();
      utils.analytics.summary.invalidate();
      toast.success("Removed from tracker");
    },
    onError: err => toast.error(err.message),
  });

  const demoHydratedApps = useMemo(() => {
    if (!isDemoActive) return [];
    const oppMap = new Map(
      (demoCatalogQuery.data?.items ?? []).map(o => [o.id, o])
    );
    return demoApplications
      .map(app => {
        const opp = oppMap.get(app.opportunityId);
        if (!opp) return null;
        return {
          id: app.id,
          stage: app.stage,
          notes: app.notes,
          nextStep: app.nextStep,
          appliedAt: app.appliedAt ? new Date(app.appliedAt) : null,
          customDeadlineAt: app.customDeadlineAt
            ? new Date(app.customDeadlineAt)
            : null,
          createdAt: new Date(app.createdAt),
          updatedAt: new Date(app.updatedAt),
          opportunity: opp,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [isDemoActive, demoApplications, demoCatalogQuery.data?.items]);

  const apps = isDemoActive ? demoHydratedApps : (listQuery.data ?? []);

  const groupedByStage = useMemo(() => {
    const map: Record<ApplicationStage, typeof apps> = {
      saved: [],
      applied: [],
      oa: [],
      interviewing: [],
      offer: [],
      rejected: [],
    };
    for (const item of apps) {
      map[item.stage as ApplicationStage]?.push(item);
    }
    return map;
  }, [apps]);

  const mobileFilteredApps = useMemo(() => {
    if (mobileStage === "all") return apps;
    return apps.filter(a => a.stage === mobileStage);
  }, [apps, mobileStage]);

  const openEditModal = (app: (typeof apps)[number]) => {
    const dateVal = app.customDeadlineAt
      ? format(new Date(app.customDeadlineAt), "yyyy-MM-dd")
      : app.opportunity.deadlineAt
        ? format(new Date(app.opportunity.deadlineAt), "yyyy-MM-dd")
        : "";
    setEditing({
      id: app.id,
      title: app.opportunity.title,
      company: app.opportunity.company,
      stage: app.stage as ApplicationStage,
      notes: app.notes,
      nextStep: app.nextStep,
      customDeadlineDate: dateVal,
    });
  };

  const handleSaveEdit = () => {
    if (!editing) return;
    const customDeadlineIso = editing.customDeadlineDate
      ? new Date(`${editing.customDeadlineDate}T23:59:00.000Z`).toISOString()
      : null;
    if (isDemoActive) {
      updateDemoApplicationDetails(editing.id, {
        stage: editing.stage,
        notes: editing.notes,
        nextStep: editing.nextStep,
        customDeadlineAt: customDeadlineIso,
      });
      setEditing(null);
      toast.success("Demo application details saved");
      return;
    }
    updateDetails.mutate({
      id: editing.id,
      stage: editing.stage,
      notes: editing.notes,
      nextStep: editing.nextStep,
      customDeadlineAt: customDeadlineIso,
    });
  };

  const handleStageChange = (id: number, stage: ApplicationStage) => {
    if (isDemoActive) {
      updateDemoApplicationStage(id, stage);
      toast.success("Demo stage updated");
      return;
    }
    updateStage.mutate({ id, stage });
  };

  const handleRemove = (id: number) => {
    if (isDemoActive) {
      removeDemoApplication(id);
      toast.success("Removed from Demo tracker");
      return;
    }
    removeApp.mutate({ id });
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold">
              Application Tracker
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Move saved internships and jobs across every hiring stage with notes and
              deadline tracking.
            </p>
          </div>
          <Link href="/">
            <Button variant="outline" className="rounded-xl gap-1.5 text-xs sm:text-sm">
              <Compass className="h-4 w-4" />
              Browse More Roles
            </Button>
          </Link>
        </div>

        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : !isAuthenticated && !isDemoActive ? (
          <div className="mt-8 rounded-2xl border border-border bg-card p-8 sm:p-12 text-center max-w-xl mx-auto">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-primary">
              <Briefcase className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold">
              Sign in to unlock your Personal Pipeline
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Bookmark roles from the Explore feed, move applications from Saved through
              Online Assessment, Interviewing, and Offer, and access your board on both
              phone and desktop.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <Button
                type="button"
                onClick={() => {
                  enableDemoMode();
                  toast.success("Loaded 6-stage Interactive Recruiter Demo pipeline!");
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
        ) : (isAuthenticated ? listQuery.isLoading : demoCatalogQuery.isLoading) ? (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-48 rounded-2xl border border-border bg-card animate-pulse"
              />
            ))}
          </div>
        ) : isAuthenticated && listQuery.isError ? (
          <div className="mt-8 rounded-2xl border border-destructive/30 bg-card p-8 text-center max-w-xl mx-auto">
            <h2 className="font-display text-lg font-semibold">
              Could not load your tracked applications
            </h2>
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
        ) : apps.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-border bg-card p-10 text-center max-w-xl mx-auto">
            <h2 className="font-display text-lg font-semibold">
              Your pipeline is empty
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Tap the bookmark icon on any internship or job in the Explore feed to start
              tracking it here.
            </p>
            <Link href="/">
              <Button className="mt-4 rounded-xl">Explore Live Opportunities</Button>
            </Link>
          </div>
        ) : (
          <>
            {/* Summary Strip */}
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Total Tracked", value: apps.length },
                {
                  label: "Applied",
                  value: groupedByStage.applied.length,
                },
                {
                  label: "OA & Interviews",
                  value:
                    groupedByStage.oa.length + groupedByStage.interviewing.length,
                },
                {
                  label: "Offers",
                  value: groupedByStage.offer.length,
                },
              ].map(stat => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-border bg-card px-4 py-3"
                >
                  <div className="text-xs text-muted-foreground">{stat.label}</div>
                  <div className="mt-1 font-mono-tabular text-2xl font-bold text-foreground">
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>

            {/* Mobile Stage Tabs View */}
            <div className="mt-6 lg:hidden">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2">
                <button
                  type="button"
                  onClick={() => setMobileStage("all")}
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium",
                    mobileStage === "all"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground"
                  )}
                >
                  All ({apps.length})
                </button>
                {APPLICATION_STAGES.map(stage => (
                  <button
                    key={stage.value}
                    type="button"
                    onClick={() => setMobileStage(stage.value)}
                    className={cn(
                      "inline-flex items-center gap-1.5 shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium",
                      mobileStage === stage.value
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground"
                    )}
                  >
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full",
                        mobileStage === stage.value
                          ? "bg-primary-foreground"
                          : STAGE_DOT[stage.value]
                      )}
                    />
                    {stage.shortLabel} ({groupedByStage[stage.value].length})
                  </button>
                ))}
              </div>

              <div className="mt-3 space-y-3">
                {mobileFilteredApps.map(app => {
                  const effectiveDeadline =
                    app.customDeadlineAt ?? app.opportunity.deadlineAt;
                  const deadlineBadge = getDeadlineBadge(effectiveDeadline);
                  return (
                    <div
                      key={app.id}
                      className="rounded-2xl border border-border bg-card p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-3 min-w-0">
                          <CompanyAvatar
                            company={app.opportunity.company}
                            logoUrl={app.opportunity.companyLogo}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-muted-foreground truncate">
                              {app.opportunity.company}
                            </p>
                            <Link
                              href={`/opportunities/${app.opportunity.id}`}
                              className="font-display text-sm font-semibold text-foreground hover:text-primary line-clamp-2"
                            >
                              {app.opportunity.title}
                            </Link>
                          </div>
                        </div>
                        {app.opportunity.match.score > 0 && (
                          <MatchBadge score={app.opportunity.match.score} compact />
                        )}
                      </div>

                      {app.nextStep && (
                        <div className="rounded-lg bg-accent/70 px-3 py-1.5 text-xs font-medium text-accent-foreground">
                          Next: {app.nextStep}
                        </div>
                      )}

                      {app.notes && (
                        <p className="text-xs text-muted-foreground line-clamp-2">
                          {app.notes}
                        </p>
                      )}

                      {effectiveDeadline && (
                        <div className="flex items-center gap-1.5 text-xs font-mono-tabular text-muted-foreground">
                          <Calendar className="h-3.5 w-3.5" />
                          <span>
                            Due {format(new Date(effectiveDeadline), "MMM d, yyyy")}
                            {deadlineBadge ? ` · ${deadlineBadge.label}` : ""}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-2 border-t border-border/60">
                        <Select
                          value={app.stage}
                          onValueChange={val =>
                            handleStageChange(app.id, val as ApplicationStage)
                          }
                        >
                          <SelectTrigger className="h-9 flex-1 rounded-lg text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {APPLICATION_STAGES.map(s => (
                              <SelectItem key={s.value} value={s.value}>
                                {s.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => openEditModal(app)}
                          className="h-9 w-9 rounded-lg shrink-0"
                          aria-label="Edit notes and deadline"
                        >
                          <FileEdit className="h-4 w-4" />
                        </Button>
                        <a
                          href={app.opportunity.applyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-9 w-9 rounded-lg shrink-0"
                            aria-label="Open application link"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </Button>
                        </a>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => handleRemove(app.id)}
                          className="h-9 w-9 rounded-lg text-muted-foreground hover:text-destructive shrink-0"
                          aria-label="Remove application"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Desktop Kanban Pipeline */}
            <div className="mt-6 hidden lg:grid lg:grid-cols-3 xl:grid-cols-6 gap-3.5 items-start">
              {APPLICATION_STAGES.map(stage => {
                const stageApps = groupedByStage[stage.value];
                return (
                  <div
                    key={stage.value}
                    className="rounded-2xl border border-border/80 bg-secondary/45 p-3 min-h-[340px] flex flex-col"
                  >
                    <div className="flex items-center justify-between px-1 pb-2.5 mb-2 border-b border-border/60">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={cn(
                            "h-2.5 w-2.5 rounded-full shrink-0",
                            STAGE_DOT[stage.value]
                          )}
                        />
                        <h2 className="font-display text-xs font-semibold uppercase tracking-wider truncate">
                          {stage.shortLabel}
                        </h2>
                      </div>
                      <span className="rounded-full bg-card border border-border px-2 py-0.5 text-[11px] font-mono-tabular font-semibold">
                        {stageApps.length}
                      </span>
                    </div>

                    <div className="space-y-2.5 flex-1">
                      {stageApps.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-border/80 p-4 text-center text-[11px] text-muted-foreground">
                          No roles in {stage.shortLabel}
                        </div>
                      ) : (
                        stageApps.map(app => {
                          const effectiveDeadline =
                            app.customDeadlineAt ?? app.opportunity.deadlineAt;
                          const deadlineBadge = getDeadlineBadge(effectiveDeadline);
                          return (
                            <div
                              key={app.id}
                              className="rounded-xl border border-border bg-card p-3 shadow-2xs space-y-2.5"
                            >
                              <div className="flex items-start gap-2">
                                <CompanyAvatar
                                  company={app.opportunity.company}
                                  logoUrl={app.opportunity.companyLogo}
                                  size="sm"
                                  className="h-7 w-7 text-[10px]"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="text-[11px] font-semibold text-muted-foreground truncate">
                                    {app.opportunity.company}
                                  </p>
                                  <Link
                                    href={`/opportunities/${app.opportunity.id}`}
                                    className="font-display text-xs font-semibold leading-snug text-foreground hover:text-primary line-clamp-2"
                                  >
                                    {app.opportunity.title}
                                  </Link>
                                </div>
                              </div>

                              {app.nextStep && (
                                <p className="rounded-md bg-accent/80 px-2 py-1 text-[11px] font-medium text-accent-foreground line-clamp-2">
                                  {app.nextStep}
                                </p>
                              )}

                              {effectiveDeadline && (
                                <div
                                  className={cn(
                                    "flex items-center gap-1 text-[11px] font-mono-tabular",
                                    deadlineBadge?.urgent
                                      ? "text-amber-700 dark:text-amber-300 font-medium"
                                      : "text-muted-foreground"
                                  )}
                                >
                                  <Calendar className="h-3 w-3 shrink-0" />
                                  <span className="truncate">
                                    {format(new Date(effectiveDeadline), "MMM d")}
                                    {deadlineBadge ? ` (${deadlineBadge.label})` : ""}
                                  </span>
                                </div>
                              )}

                              <div className="pt-2 border-t border-border/60 space-y-1.5">
                                <Select
                                  value={app.stage}
                                  onValueChange={val =>
                                    handleStageChange(app.id, val as ApplicationStage)
                                  }
                                >
                                  <SelectTrigger className="h-7 w-full rounded-md text-[11px]">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {APPLICATION_STAGES.map(s => (
                                      <SelectItem key={s.value} value={s.value}>
                                        {s.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>

                                <div className="flex items-center justify-between gap-1">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => openEditModal(app)}
                                    className="h-7 px-2 text-[11px] gap-1"
                                  >
                                    <FileEdit className="h-3 w-3" />
                                    Notes
                                  </Button>
                                  <div className="flex items-center gap-0.5">
                                    <a
                                      href={app.opportunity.applyUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                                      title="Open apply link"
                                    >
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => handleRemove(app.id)}
                                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                      title="Remove"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Edit Application Notes & Deadline Dialog */}
      <Dialog open={Boolean(editing)} onOpenChange={open => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-display">Edit Application Details</DialogTitle>
            <DialogDescription>
              {editing?.company} — {editing?.title}
            </DialogDescription>
          </DialogHeader>

          {editing && (
            <div className="space-y-4 py-2">
              <div>
                <label className="text-xs font-semibold text-muted-foreground">
                  Hiring Stage
                </label>
                <Select
                  value={editing.stage}
                  onValueChange={val =>
                    setEditing({ ...editing, stage: val as ApplicationStage })
                  }
                >
                  <SelectTrigger className="mt-1.5 rounded-lg">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {APPLICATION_STAGES.map(s => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">
                  Next Step / Action Item
                </label>
                <Input
                  value={editing.nextStep}
                  onChange={e => setEditing({ ...editing, nextStep: e.target.value })}
                  placeholder="e.g., Complete technical assessment before Monday"
                  className="mt-1.5 rounded-lg"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">
                  Custom Deadline Reminder
                </label>
                <Input
                  type="date"
                  value={editing.customDeadlineDate}
                  onChange={e =>
                    setEditing({ ...editing, customDeadlineDate: e.target.value })
                  }
                  className="mt-1.5 rounded-lg"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">
                  Personal Notes
                </label>
                <Textarea
                  value={editing.notes}
                  onChange={e => setEditing({ ...editing, notes: e.target.value })}
                  placeholder="Referral contact, interview prep topics, resume version..."
                  rows={4}
                  className="mt-1.5 rounded-lg"
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditing(null)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSaveEdit}
              disabled={updateDetails.isPending}
              className="rounded-xl"
            >
              {updateDetails.isPending ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
