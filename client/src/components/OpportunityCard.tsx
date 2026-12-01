import { cn } from "@/lib/utils";
import {
  formatExperienceLabel,
  formatRoleTypeLabel,
  formatStageLabel,
  formatWorkModeLabel,
  type MatchBreakdown,
} from "@shared/matching";
import { formatDistanceToNow } from "date-fns";
import {
  Bookmark,
  BookmarkCheck,
  Check,
  Clock,
  DollarSign,
  ExternalLink,
  MapPin,
} from "lucide-react";
import { CompanyAvatar } from "./CompanyAvatar";
import { MatchBadge } from "./MatchBadge";
import { Button } from "./ui/button";

export interface OpportunityItem {
  id: number;
  title: string;
  company: string;
  companyLogo?: string | null;
  companyDomain?: string | null;
  roleType: string;
  category: string;
  workMode: string;
  experienceLevel: string;
  location: string;
  compensationText?: string | null;
  stipendMonthlyMin?: number | null;
  stipendMonthlyMax?: number | null;
  skills: string[];
  summary: string;
  description: string;
  applyUrl: string;
  source: string;
  postedAt: Date | string;
  deadlineAt?: Date | string | null;
  isFeatured: boolean;
  match: MatchBreakdown;
  application: {
    id: number;
    stage: string;
    notes: string;
    nextStep: string;
    appliedAt?: Date | string | null;
    customDeadlineAt?: Date | string | null;
    updatedAt: Date | string;
  } | null;
}

export function getDeadlineBadge(deadlineAt?: Date | string | null) {
  if (!deadlineAt) return null;
  const date = typeof deadlineAt === "string" ? new Date(deadlineAt) : deadlineAt;
  const diffDays = Math.ceil((date.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
  if (diffDays < 0) {
    return { label: "Closed", urgent: false, closed: true };
  }
  if (diffDays === 0) {
    return { label: "Closes today", urgent: true, closed: false };
  }
  if (diffDays <= 7) {
    return { label: `Closes in ${diffDays}d`, urgent: true, closed: false };
  }
  return { label: `${diffDays}d left`, urgent: false, closed: false };
}

interface OpportunityCardProps {
  opportunity: OpportunityItem;
  hasActiveProfile: boolean;
  onSelect: (opportunity: OpportunityItem) => void;
  onQuickSave: (opportunity: OpportunityItem) => void;
  isSaving?: boolean;
  badgeNote?: string;
}

export function OpportunityCard({
  opportunity,
  hasActiveProfile,
  onSelect,
  onQuickSave,
  isSaving = false,
  badgeNote,
}: OpportunityCardProps) {
  const postedDate =
    typeof opportunity.postedAt === "string"
      ? new Date(opportunity.postedAt)
      : opportunity.postedAt;
  const deadline = getDeadlineBadge(opportunity.deadlineAt);
  const matchedSet = new Set(
    opportunity.match.matchedSkills.map(s => s.toLowerCase())
  );
  const isTracked = Boolean(opportunity.application);

  return (
    <article
      onClick={() => onSelect(opportunity)}
      role="button"
      tabIndex={0}
      onKeyDown={e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(opportunity);
        }
      }}
      className={cn(
        "group relative rounded-2xl border border-border/90 bg-card p-4 sm:p-5 transition-all duration-150",
        "hover:border-primary/40 hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary"
      )}
    >
      {/* Top Row: Company + Match + Save */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <CompanyAvatar
            company={opportunity.company}
            logoUrl={opportunity.companyLogo}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground/90 truncate">
                {opportunity.company}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {formatDistanceToNow(postedDate, { addSuffix: true })}
              </span>
              <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[10px] font-mono-tabular uppercase tracking-wide text-muted-foreground">
                {opportunity.source}
              </span>
            </div>
            <h3 className="mt-1 font-display text-base sm:text-lg font-semibold leading-snug text-foreground group-hover:text-primary transition-colors">
              {opportunity.title}
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasActiveProfile && (
            <MatchBadge
              score={opportunity.match.score}
              matchedCount={opportunity.match.matchedSkills.length}
              totalSkills={opportunity.skills.length}
              compact
            />
          )}
          <Button
            type="button"
            variant={isTracked ? "secondary" : "ghost"}
            size="icon"
            disabled={isSaving}
            onClick={e => {
              e.stopPropagation();
              onQuickSave(opportunity);
            }}
            aria-label={isTracked ? "Tracked in Application Board" : "Save to Tracker"}
            className={cn(
              "h-9 w-9 rounded-full shrink-0",
              isTracked && "text-primary bg-accent hover:bg-accent/80"
            )}
          >
            {isTracked ? (
              <BookmarkCheck className="h-4 w-4" />
            ) : (
              <Bookmark className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Summary */}
      <p className="mt-2.5 text-sm text-muted-foreground line-clamp-2 leading-relaxed">
        {opportunity.summary}
      </p>

      {/* Key Meta Row */}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <span
          className={cn(
            "inline-flex items-center rounded-md px-2 py-0.5 font-medium",
            opportunity.roleType === "internship"
              ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
              : "bg-secondary text-secondary-foreground"
          )}
        >
          {formatRoleTypeLabel(opportunity.roleType)}
        </span>

        <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-secondary-foreground">
          {formatWorkModeLabel(opportunity.workMode)}
        </span>

        <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-muted-foreground">
          {formatExperienceLabel(opportunity.experienceLevel)}
        </span>

        <span className="inline-flex items-center gap-1 text-muted-foreground">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate max-w-[180px] sm:max-w-[240px]">
            {opportunity.location}
          </span>
        </span>

        {opportunity.compensationText && (
          <span className="inline-flex items-center gap-0.5 font-mono-tabular font-medium text-foreground">
            <DollarSign className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            {opportunity.compensationText.replace(/^\$/, "")}
          </span>
        )}

        {deadline && !deadline.closed && (
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono-tabular font-medium",
              deadline.urgent
                ? "bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60"
                : "text-muted-foreground"
            )}
          >
            <Clock className="h-3 w-3" />
            {deadline.label}
          </span>
        )}
        {deadline?.closed && (
          <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60 px-2 py-0.5 font-mono-tabular font-medium">
            <Clock className="h-3 w-3" />
            Closed
          </span>
        )}
      </div>

      {/* Skills + Footer */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border/60">
        <div className="flex flex-wrap items-center gap-1.5">
          {opportunity.skills.slice(0, 5).map(skill => {
            const matched = hasActiveProfile && matchedSet.has(skill.toLowerCase());
            return (
              <span
                key={skill}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium",
                  matched
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "border-border/80 bg-background text-muted-foreground"
                )}
              >
                {matched && <Check className="h-2.5 w-2.5" />}
                {skill}
              </span>
            );
          })}
          {opportunity.skills.length > 5 && (
            <span className="text-[11px] text-muted-foreground font-mono-tabular">
              +{opportunity.skills.length - 5}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          {badgeNote && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
              {badgeNote}
            </span>
          )}
          {opportunity.application && (
            <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-foreground">
              {formatStageLabel(opportunity.application.stage)}
            </span>
          )}
          <a
            href={opportunity.applyUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={e => e.stopPropagation()}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-secondary transition-colors"
          >
            <span>Apply</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </article>
  );
}
