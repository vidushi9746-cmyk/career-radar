import { cn } from "@/lib/utils";
import { Sparkles } from "lucide-react";

interface MatchBadgeProps {
  score: number;
  matchedCount?: number;
  totalSkills?: number;
  compact?: boolean;
  className?: string;
}

export function MatchBadge({
  score,
  matchedCount,
  totalSkills,
  compact = false,
  className,
}: MatchBadgeProps) {
  const tone =
    score >= 70
      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60"
      : score >= 40
        ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60"
        : "bg-secondary text-muted-foreground border-border";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium font-mono-tabular whitespace-nowrap",
        tone,
        className
      )}
      title={
        matchedCount !== undefined && totalSkills !== undefined
          ? `${matchedCount} of ${totalSkills} required skills matched`
          : `${score}% skill-overlap match`
      }
    >
      <Sparkles className="h-3 w-3 shrink-0" />
      <span>{score}%</span>
      {!compact && <span className="font-sans font-normal opacity-80">match</span>}
    </span>
  );
}
