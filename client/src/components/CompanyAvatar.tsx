import { useState } from "react";
import { cn } from "@/lib/utils";

const TINTS = [
  "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60",
  "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
  "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/60",
  "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
  "bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800/60",
  "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
];

function hashCompany(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) >>> 0;
  }
  return h;
}

interface CompanyAvatarProps {
  company: string;
  logoUrl?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function CompanyAvatar({
  company,
  logoUrl,
  size = "md",
  className,
}: CompanyAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const initials = company
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase() ?? "")
    .join("");

  const tint = TINTS[hashCompany(company) % TINTS.length];
  const sizeClass =
    size === "sm"
      ? "h-9 w-9 text-xs rounded-lg"
      : size === "lg"
        ? "h-12 w-12 text-base rounded-xl"
        : "h-10 w-10 text-sm rounded-xl";

  if (logoUrl && !imgFailed) {
    return (
      <div
        className={cn(
          "shrink-0 overflow-hidden border border-border bg-white flex items-center justify-center p-1",
          sizeClass,
          className
        )}
      >
        <img
          src={logoUrl}
          alt={`${company} logo`}
          className="h-full w-full object-contain"
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "shrink-0 border font-display font-semibold flex items-center justify-center select-none",
        tint,
        sizeClass,
        className
      )}
      aria-hidden="true"
    >
      {initials || "RP"}
    </div>
  );
}
