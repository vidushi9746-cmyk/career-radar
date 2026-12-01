import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

interface AiRoleFitCardProps {
  opportunityId: number;
  candidateSkills?: string[];
  candidateHeadline?: string;
  targetRoles?: string[];
  preferredWorkModes?: string[];
  hasSkills: boolean;
  onEnableDemo?: () => void;
  compact?: boolean;
}

export function AiRoleFitCard({
  opportunityId,
  candidateSkills,
  candidateHeadline,
  targetRoles,
  preferredWorkModes,
  hasSkills,
  onEnableDemo,
  compact = false,
}: AiRoleFitCardProps) {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const analyzeMutation = trpc.ai.analyzeRoleFit.useMutation({
    onError: err => {
      toast.error(err.message || "AI Role-Fit analysis failed");
    },
  });

  // Reset cached analysis when switching to a different opportunity
  useEffect(() => {
    analyzeMutation.reset();
    setCopiedIdx(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opportunityId]);

  const handleRun = () => {
    analyzeMutation.mutate({
      opportunityId,
      candidateSkills,
      candidateHeadline,
      targetRoles,
      preferredWorkModes,
    });
  };

  const handleCopyBullet = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      toast.success("Resume bullet copied to clipboard");
      setTimeout(() => setCopiedIdx(prev => (prev === idx ? null : prev)), 2000);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  const result = analyzeMutation.data;

  const readinessTone =
    result?.analysis.fitVerdict === "Strong Match"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800"
      : result?.analysis.fitVerdict === "Good Fit with Minor Gaps"
        ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800"
        : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800";

  return (
    <section
      className={cn(
        "rounded-2xl border border-primary/20 bg-gradient-to-br from-card via-card to-accent/35",
        compact ? "p-4 space-y-3" : "p-5 space-y-4"
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/12 text-primary shrink-0">
              <Wand2 className="h-4 w-4" />
            </span>
            <h3 className="font-display text-sm sm:text-base font-semibold">
              AI Role-Fit &amp; Resume Gap Analyzer
            </h3>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Generates missing ATS keywords, tailored resume bullets, and targeted
            interview prep topics from your skill stack.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          onClick={handleRun}
          disabled={!hasSkills || analyzeMutation.isPending}
          className="rounded-xl gap-1.5 font-semibold shrink-0"
        >
          {analyzeMutation.isPending ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Analyzing...
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              {result ? "Re-analyze Fit" : "Analyze My Fit"}
            </>
          )}
        </Button>
      </div>

      {!hasSkills && (
        <div className="rounded-xl border border-dashed border-border bg-background/70 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Add skills in Profile (or activate Recruiter Demo Mode) to unlock AI
            gap analysis and resume bullets.
          </span>
          {onEnableDemo && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onEnableDemo}
              className="h-7 rounded-lg text-xs"
            >
              Try Demo Profile
            </Button>
          )}
        </div>
      )}

      {result && (
        <div className="space-y-4 pt-1">
          {/* Readiness & Verdict */}
          <div className="rounded-xl border border-border/80 bg-background/85 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                  readinessTone
                )}
              >
                {result.analysis.fitVerdict} · {result.analysis.readinessScore}% Readiness
              </span>
              <span className="text-[11px] font-mono-tabular text-muted-foreground">
                {result.analysis.usedAi
                  ? "Powered by CareerRadar AI"
                  : "Deterministic Skill Gap Engine"}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-foreground/90 leading-relaxed">
              Matched {result.match.matchedSkills.length} of{" "}
              {result.match.matchedSkills.length + result.match.missingSkills.length}{" "}
              listed core skills ({result.match.score}% base match) with actionable
              keyword and resume suggestions below.
            </p>
          </div>

          {/* Strengths + Missing Keywords */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-border/80 bg-background/70 p-3 space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Key Strengths
              </h4>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                {result.analysis.strengths.map((item, i) => (
                  <li key={i} className="leading-relaxed">
                    • {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-border/80 bg-background/70 p-3 space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" />
                Missing ATS Keywords
              </h4>
              {result.analysis.missingKeywords.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {result.analysis.missingKeywords.map((kw, i) => (
                    <span
                      key={i}
                      className="rounded-md border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-200"
                    >
                      + {kw}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  No major keyword gaps detected for this role.
                </p>
              )}
            </div>
          </div>

          {/* Tailored Resume Bullets */}
          <div className="rounded-xl border border-border/80 bg-background/85 p-3.5 space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Tailored Resume Bullet Suggestions
            </h4>
            <div className="space-y-2">
              {result.analysis.tailoredBullets.map((bullet, idx) => (
                <div
                  key={idx}
                  className="flex items-start justify-between gap-2 rounded-lg border border-border/70 bg-secondary/35 p-2.5 text-xs leading-relaxed"
                >
                  <span className="text-foreground/90">{bullet}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => handleCopyBullet(bullet, idx)}
                    aria-label="Copy bullet"
                    className="h-7 w-7 shrink-0"
                  >
                    {copiedIdx === idx ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                  </Button>
                </div>
              ))}
            </div>
          </div>

          {/* Interview Prep Topics */}
          <div className="rounded-xl border border-border/80 bg-background/70 p-3 space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-primary" />
              High-Yield Interview Prep Topics
            </h4>
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              {result.analysis.interviewTopics.map((topic: string, idx: number) => (
                <li key={idx} className="leading-relaxed">
                  {idx + 1}. {topic}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
