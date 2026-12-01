import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { useGuestSkills } from "@/hooks/useGuestSkills";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  APPLICATION_STAGES,
  formatExperienceLabel,
  formatRoleTypeLabel,
  formatWorkModeLabel,
} from "@shared/matching";
import { format } from "date-fns";
import {
  BookmarkPlus,
  Calendar,
  CheckCircle2,
  CircleDashed,
  Copy,
  ExternalLink,
  Globe,
  MapPin,
  Share2,
  Sparkles,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Streamdown } from "streamdown";
import { Link } from "wouter";
import { CompanyAvatar } from "./CompanyAvatar";
import { AiRoleFitCard } from "./AiRoleFitCard";
import { MatchBadge } from "./MatchBadge";
import { getDeadlineBadge, type OpportunityItem } from "./OpportunityCard";
import { Button } from "./ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "./ui/sheet";
import { Textarea } from "./ui/textarea";

interface OpportunityDetailDrawerProps {
  opportunity: OpportunityItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hasActiveProfile: boolean;
}

export function OpportunityDetailDrawer({
  opportunity,
  open,
  onOpenChange,
  hasActiveProfile,
}: OpportunityDetailDrawerProps) {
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
  const [notes, setNotes] = useState("");
  const [nextStep, setNextStep] = useState("");

  const isDemoActive = !isAuthenticated && isDemoMode;
  const demoApp =
    isDemoActive && opportunity
      ? demoApplications.find(a => a.opportunityId === opportunity.id) ?? null
      : null;

  useEffect(() => {
    if (isDemoActive) {
      setNotes(demoApp?.notes ?? "");
      setNextStep(demoApp?.nextStep ?? "");
    } else {
      setNotes(opportunity?.application?.notes ?? "");
      setNextStep(opportunity?.application?.nextStep ?? "");
    }
  }, [
    isDemoActive,
    demoApp?.notes,
    demoApp?.nextStep,
    opportunity?.id,
    opportunity?.application?.notes,
    opportunity?.application?.nextStep,
  ]);

  const saveApp = trpc.applications.save.useMutation({
    onSuccess: () => {
      utils.opportunities.list.invalidate();
      utils.opportunities.byId.invalidate();
      utils.applications.list.invalidate();
      utils.alerts.list.invalidate();
      utils.analytics.summary.invalidate();
      toast.success("Application pipeline updated");
    },
    onError: err => {
      toast.error(err.message || "Could not update tracker");
    },
  });

  if (!opportunity) return null;

  const deadline = getDeadlineBadge(opportunity.deadlineAt);
  const currentStage = isDemoActive
    ? (demoApp?.stage ?? null)
    : (opportunity.application?.stage ?? null);

  const handleStageSelect = (stage: (typeof APPLICATION_STAGES)[number]["value"]) => {
    if (!isAuthenticated) {
      if (isDemoMode) {
        saveDemoApplication({
          opportunityId: opportunity.id,
          stage,
          notes,
          nextStep,
        });
        toast.success(`Demo tracker updated → ${stage.toUpperCase()}`);
        return;
      }
      toast.info("Sign in or activate Try Demo to save applications.");
      startLogin();
      return;
    }
    saveApp.mutate({
      opportunityId: opportunity.id,
      stage,
      notes,
      nextStep,
    });
  };

  const handleSaveNotes = () => {
    if (!isAuthenticated) {
      if (isDemoMode) {
        saveDemoApplication({
          opportunityId: opportunity.id,
          stage: (currentStage as (typeof APPLICATION_STAGES)[number]["value"]) ?? "saved",
          notes,
          nextStep,
        });
        toast.success("Demo notes & next step saved");
        return;
      }
      startLogin();
      return;
    }
    saveApp.mutate({
      opportunityId: opportunity.id,
      stage: (currentStage as (typeof APPLICATION_STAGES)[number]["value"]) ?? "saved",
      notes,
      nextStep,
    });
  };

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/opportunities/${opportunity.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Direct opportunity link copied");
    } catch {
      toast.info(shareUrl);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-xl p-0 flex flex-col overflow-hidden"
      >
        <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-6">
          <SheetHeader className="text-left p-0 space-y-3">
            <div className="flex items-start gap-3.5 pr-8">
              <CompanyAvatar
                company={opportunity.company}
                logoUrl={opportunity.companyLogo}
                size="lg"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    {opportunity.company}
                  </span>
                  <span className="rounded bg-secondary px-1.5 py-0.5 font-mono-tabular uppercase text-[10px]">
                    {opportunity.source}
                  </span>
                  {opportunity.companyDomain && (
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Globe className="h-3 w-3" />
                      {opportunity.companyDomain}
                    </span>
                  )}
                </div>
                <SheetTitle className="mt-1 font-display text-xl font-bold leading-snug">
                  {opportunity.title}
                </SheetTitle>
                <SheetDescription className="mt-1 text-xs text-muted-foreground">
                  {opportunity.category} · {formatRoleTypeLabel(opportunity.roleType)} ·{" "}
                  {formatWorkModeLabel(opportunity.workMode)}
                </SheetDescription>
              </div>
            </div>

            {/* Primary CTA Row */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={opportunity.applyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[160px]"
              >
                <Button className="w-full rounded-xl h-10 font-semibold gap-2 shadow-xs">
                  <span>Apply Officially</span>
                  <ExternalLink className="h-4 w-4" />
                </Button>
              </a>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleCopyShareLink}
                className="h-10 w-10 rounded-xl shrink-0"
                title="Copy shareable link"
              >
                <Copy className="h-4 w-4" />
              </Button>
              <Link href={`/opportunities/${opportunity.id}`}>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-10 w-10 rounded-xl shrink-0"
                  title="Open full page"
                >
                  <Share2 className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </SheetHeader>

          {/* Key Facts Grid */}
          <div className="mt-5 grid grid-cols-2 gap-2.5 rounded-xl border border-border bg-secondary/40 p-3.5 text-xs">
            <div>
              <div className="text-muted-foreground">Compensation</div>
              <div className="mt-0.5 font-mono-tabular font-semibold text-foreground">
                {opportunity.compensationText || "Not disclosed"}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground">Experience</div>
              <div className="mt-0.5 font-medium text-foreground">
                {formatExperienceLabel(opportunity.experienceLevel)}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div className="text-muted-foreground flex items-center gap-1">
                <MapPin className="h-3 w-3" /> Location
              </div>
              <div className="mt-0.5 font-medium text-foreground">
                {opportunity.location}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <div className="text-muted-foreground flex items-center gap-1">
                <Calendar className="h-3 w-3" /> Deadline
              </div>
              <div className="mt-0.5 font-mono-tabular font-medium text-foreground">
                {opportunity.deadlineAt
                  ? `${format(new Date(opportunity.deadlineAt), "MMM d, yyyy")}${deadline ? ` (${deadline.label})` : ""}`
                  : "Rolling / Open"}
              </div>
            </div>
          </div>

          {/* Transparent Skill Match Breakdown */}
          <section className="mt-5 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display text-sm font-semibold flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-primary" />
                Skill-Overlap Match
              </h4>
              {hasActiveProfile ? (
                <MatchBadge
                  score={opportunity.match.score}
                  matchedCount={opportunity.match.matchedSkills.length}
                  totalSkills={opportunity.skills.length}
                />
              ) : (
                <Link
                  href="/profile"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Add skills to score →
                </Link>
              )}
            </div>

            {hasActiveProfile && (
              <div className="mt-3">
                <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-300",
                      opportunity.match.score >= 70
                        ? "bg-emerald-500"
                        : opportunity.match.score >= 40
                          ? "bg-primary"
                          : "bg-slate-400"
                    )}
                    style={{ width: `${opportunity.match.score}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Matched {opportunity.match.matchedSkills.length} of{" "}
                  {opportunity.skills.length} listed skills
                  {opportunity.match.categoryMatched ? " · Target role aligned" : ""}
                  {opportunity.match.workModeMatched ? " · Preferred work mode" : ""}
                </p>
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-1.5">
              {opportunity.skills.map(skill => {
                const isMatched =
                  hasActiveProfile &&
                  opportunity.match.matchedSkills.some(
                    s => s.toLowerCase() === skill.toLowerCase()
                  );
                return (
                  <span
                    key={skill}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium",
                      isMatched
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "border-border bg-secondary/50 text-muted-foreground"
                    )}
                  >
                    {isMatched ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <CircleDashed className="h-3 w-3 opacity-60" />
                    )}
                    {skill}
                  </span>
                );
              })}
            </div>
          </section>

          {/* Application Pipeline Controls */}
          <section className="mt-5 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display text-sm font-semibold flex items-center gap-1.5">
                <BookmarkPlus className="h-4 w-4 text-primary" />
                Track Application
              </h4>
              {!isAuthenticated && !isDemoActive && (
                <button
                  type="button"
                  onClick={() => startLogin()}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Sign in to persist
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
                    onClick={() => handleStageSelect(stage.value)}
                    className={cn(
                      "rounded-lg border px-2 py-2 text-xs font-medium transition-colors text-center",
                      active
                        ? "border-primary bg-primary text-primary-foreground shadow-xs"
                        : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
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
                  placeholder="Next step (e.g., Complete OA by Friday)"
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <Textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Personal notes, referral contact, resume version..."
                  rows={2}
                  className="text-xs resize-none"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={saveApp.isPending}
                  onClick={handleSaveNotes}
                  className="w-full rounded-lg text-xs"
                >
                  {saveApp.isPending ? "Saving..." : "Save Notes & Next Step"}
                </Button>
              </div>
            )}
          </section>

          {/* AI Role-Fit & Resume Gap Analyzer */}
          <div className="mt-5">
            <AiRoleFitCard
              opportunityId={opportunity.id}
              compact
              hasSkills={
                hasActiveProfile ||
                (isDemoActive && demoProfile.skills.length > 0) ||
                guestSkills.length > 0
              }
              candidateSkills={
                isAuthenticated
                  ? undefined
                  : isDemoActive
                    ? demoProfile.skills
                    : guestSkills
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

          {/* Full Description */}
          <section className="mt-5">
            <h4 className="font-display text-sm font-semibold mb-2">
              Role Overview &amp; Requirements
            </h4>
            <div className="prose prose-sm dark:prose-invert max-w-none text-muted-foreground leading-relaxed [&_h3]:font-display [&_h3]:text-foreground [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:mt-4 [&_h3]:mb-1.5 [&_ul]:my-2 [&_li]:my-0.5">
              <Streamdown>{opportunity.description}</Streamdown>
            </div>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
}
