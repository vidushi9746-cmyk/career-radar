import { useAuth } from "@/_core/hooks/useAuth";
import { AiRoleFitCard } from "@/components/AiRoleFitCard";
import { AppShell } from "@/components/AppShell";
import { CompanyAvatar } from "@/components/CompanyAvatar";
import { MatchBadge } from "@/components/MatchBadge";
import { getDeadlineBadge } from "@/components/OpportunityCard";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { startLogin } from "@/const";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { useGuestSkills } from "@/hooks/useGuestSkills";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import NotFound from "@/pages/NotFound";
import {
  APPLICATION_STAGES,
  formatExperienceLabel,
  formatRoleTypeLabel,
  formatWorkModeLabel,
} from "@shared/matching";
import { format } from "date-fns";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  CircleDashed,
  ExternalLink,
  Loader2,
  MapPin,
  Sparkles,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Streamdown } from "streamdown";
import { Link, useRoute } from "wouter";

export default function OpportunityDetail() {
  const [, params] = useRoute("/opportunities/:id");
  const { isAuthenticated, loading: authLoading } = useAuth();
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
  const activeGuestSkills = isDemoActive ? demoProfile.skills : guestSkills;

  const numericId = Number(params?.id);
  const validId = Number.isInteger(numericId) && numericId > 0;

  const query = trpc.opportunities.byId.useQuery(
    {
      id: validId ? numericId : 1,
      guestSkills: !isAuthenticated ? activeGuestSkills.slice(0, 40) : undefined,
    },
    { enabled: validId, retry: false }
  );

  const [notes, setNotes] = useState("");
  const [nextStep, setNextStep] = useState("");
  const demoApp = isDemoActive
    ? demoApplications.find(a => a.opportunityId === numericId) ?? null
    : null;

  useEffect(() => {
    if (query.data) {
      if (isDemoActive) {
        setNotes(demoApp?.notes ?? "");
        setNextStep(demoApp?.nextStep ?? "");
      } else {
        setNotes(query.data.application?.notes ?? "");
        setNextStep(query.data.application?.nextStep ?? "");
      }
      document.title = `${query.data.title} at ${query.data.company} — CareerRadar`;
    }
  }, [query.data, isDemoActive, demoApp?.notes, demoApp?.nextStep]);

  const saveApp = trpc.applications.save.useMutation({
    onSuccess: () => {
      utils.opportunities.byId.invalidate();
      utils.applications.list.invalidate();
      utils.analytics.summary.invalidate();
      toast.success("Application pipeline updated");
    },
    onError: err => toast.error(err.message || "Update failed"),
  });

  if (!validId) {
    return <NotFound />;
  }

  if (query.isLoading || authLoading) {
    return (
      <AppShell>
        <div className="mx-auto max-w-4xl px-4 sm:px-6 py-16 flex flex-col items-center justify-center gap-3 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm">Loading opportunity...</p>
        </div>
      </AppShell>
    );
  }

  if (query.isError) {
    if (query.error.data?.code === "NOT_FOUND") {
      return <NotFound />;
    }
    return (
      <AppShell>
        <div className="mx-auto max-w-2xl px-4 sm:px-6 py-16 text-center">
          <h1 className="font-display text-xl font-bold">Could not load role</h1>
          <p className="mt-1 text-sm text-muted-foreground">{query.error.message}</p>
          <Button
            type="button"
            variant="outline"
            onClick={() => query.refetch()}
            className="mt-4 rounded-xl"
          >
            Retry
          </Button>
        </div>
      </AppShell>
    );
  }

  const opp = query.data;
  if (!opp) return <NotFound />;

  const deadline = getDeadlineBadge(opp.deadlineAt);
  const currentStage = isDemoActive
    ? (demoApp?.stage ?? null)
    : (opp.application?.stage ?? null);
  const hasSkills = Boolean(opp.hasActiveProfile) || activeGuestSkills.length > 0;

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-6 sm:py-8">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Explore Feed
        </Link>

        <div className="mt-4 rounded-2xl border border-border bg-card p-5 sm:p-7">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <CompanyAvatar
                company={opp.company}
                logoUrl={opp.companyLogo}
                size="lg"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">{opp.company}</span>
                  <span>·</span>
                  <span>{opp.category}</span>
                  <span className="rounded bg-secondary px-1.5 py-0.5 font-mono-tabular uppercase text-[10px]">
                    {opp.source}
                  </span>
                </div>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold">
                  {opp.title}
                </h1>
              </div>
            </div>

            <a
              href={opp.applyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0"
            >
              <Button className="w-full sm:w-auto rounded-xl h-11 px-5 font-semibold gap-2 shadow-xs">
                <span>Apply Officially</span>
                <ExternalLink className="h-4 w-4" />
              </Button>
            </a>
          </div>

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-border bg-secondary/40 p-4 text-xs">
            <div>
              <div className="text-muted-foreground">Type &amp; Mode</div>
              <div className="mt-1 font-semibold text-foreground">
                {formatRoleTypeLabel(opp.roleType)} · {formatWorkModeLabel(opp.workMode)}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Experience</div>
              <div className="mt-1 font-semibold text-foreground">
                {formatExperienceLabel(opp.experienceLevel)}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground flex items-center gap-1">
                <MapPin className="h-3 w-3" /> Location
              </div>
              <div className="mt-1 font-semibold text-foreground">{opp.location}</div>
            </div>
            <div>
              <div className="text-muted-foreground flex items-center gap-1">
                <Calendar className="h-3 w-3" /> Compensation / Deadline
              </div>
              <div className="mt-1 font-mono-tabular font-semibold text-foreground">
                {opp.compensationText || "Not disclosed"}
                {opp.deadlineAt && (
                  <span className="block text-[11px] font-normal text-muted-foreground">
                    Due {format(new Date(opp.deadlineAt), "MMM d, yyyy")}
                    {deadline ? ` (${deadline.label})` : ""}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Skill Breakdown */}
            <div className="rounded-xl border border-border p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-primary" />
                  Skill-Overlap Match
                </h2>
                {hasSkills && (
                  <MatchBadge
                    score={opp.match.score}
                    matchedCount={opp.match.matchedSkills.length}
                    totalSkills={opp.skills.length}
                  />
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {opp.skills.map(skill => {
                  const matched = opp.match.matchedSkills.some(
                    s => s.toLowerCase() === skill.toLowerCase()
                  );
                  return (
                    <span
                      key={skill}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium",
                        matched
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "border-border bg-secondary/40 text-muted-foreground"
                      )}
                    >
                      {matched ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <CircleDashed className="h-3 w-3 opacity-60" />
                      )}
                      {skill}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Stage Tracker */}
            <div className="rounded-xl border border-border p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold">
                  Application Pipeline
                </h2>
                {!isAuthenticated && !isDemoActive && (
                  <button
                    type="button"
                    onClick={() => startLogin()}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Sign in to track
                  </button>
                )}
                {isDemoActive && (
                  <span className="rounded-full bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                    Demo Mode
                  </span>
                )}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-1.5">
                {APPLICATION_STAGES.map(stage => {
                  const active = currentStage === stage.value;
                  return (
                    <button
                      key={stage.value}
                      type="button"
                      disabled={saveApp.isPending}
                      onClick={() => {
                        if (!isAuthenticated) {
                          if (isDemoMode) {
                            saveDemoApplication({
                              opportunityId: opp.id,
                              stage: stage.value,
                              notes,
                              nextStep,
                            });
                            toast.success(`Demo tracker updated → ${stage.shortLabel}`);
                            return;
                          }
                          startLogin();
                          return;
                        }
                        saveApp.mutate({
                          opportunityId: opp.id,
                          stage: stage.value,
                          notes,
                          nextStep,
                        });
                      }}
                      className={cn(
                        "rounded-lg border px-2 py-2 text-xs font-medium transition-colors",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {stage.shortLabel}
                    </button>
                  );
                })}
              </div>
              {(isAuthenticated || isDemoActive) && (
                <div className="mt-3 space-y-2">
                  <input
                    type="text"
                    value={nextStep}
                    onChange={e => setNextStep(e.target.value)}
                    placeholder="Next step (e.g. Follow up with recruiter)"
                    className="w-full rounded-lg border border-input bg-background px-3 py-1.5 text-xs"
                  />
                  <Textarea
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    placeholder="Notes..."
                    rows={2}
                    className="text-xs resize-none"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={saveApp.isPending}
                    onClick={() => {
                      if (!isAuthenticated && isDemoMode) {
                        saveDemoApplication({
                          opportunityId: opp.id,
                          stage:
                            (currentStage as (typeof APPLICATION_STAGES)[number]["value"]) ??
                            "saved",
                          notes,
                          nextStep,
                        });
                        toast.success("Demo notes saved");
                        return;
                      }
                      saveApp.mutate({
                        opportunityId: opp.id,
                        stage:
                          (currentStage as (typeof APPLICATION_STAGES)[number]["value"]) ??
                          "saved",
                        notes,
                        nextStep,
                      });
                    }}
                    className="w-full rounded-lg text-xs"
                  >
                    Save Tracker Notes
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* AI Role-Fit & Resume Gap Analyzer */}
          <div className="mt-6">
            <AiRoleFitCard
              opportunityId={opp.id}
              hasSkills={hasSkills}
              candidateSkills={
                isAuthenticated ? undefined : activeGuestSkills
              }
              candidateHeadline={isDemoActive ? demoProfile.headline : undefined}
              targetRoles={isDemoActive ? demoProfile.targetRoles : undefined}
              preferredWorkModes={
                isDemoActive ? demoProfile.preferredWorkModes : undefined
              }
              onEnableDemo={
                !isAuthenticated && !isDemoMode
                  ? () => {
                      enableDemoMode();
                      toast.success("Recruiter Demo Mode enabled!");
                    }
                  : undefined
              }
            />
          </div>

          <div className="mt-7 pt-6 border-t border-border">
            <h2 className="font-display text-base font-semibold mb-3">
              Full Role Description
            </h2>
            <div className="prose prose-sm dark:prose-invert max-w-none text-muted-foreground leading-relaxed [&_h3]:font-display [&_h3]:text-foreground [&_h3]:text-base [&_h3]:font-semibold">
              <Streamdown>{opp.description}</Streamdown>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
