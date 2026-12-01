import { useAuth } from "@/_core/hooks/useAuth";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { startLogin } from "@/const";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { useGuestSkills } from "@/hooks/useGuestSkills";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import {
  POPULAR_SKILLS,
  ROLE_CATEGORIES,
  ROLE_TYPES,
  WORK_MODES,
} from "@shared/matching";
import { formatDistanceToNow } from "date-fns";
import {
  Check,
  Database,
  FileText,
  FileUp,
  Loader2,
  LogIn,
  Plus,
  Save,
  Smartphone,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";

export default function Profile() {
  const { user, isAuthenticated, loading } = useAuth();
  const { isDemoMode, demoProfile, updateDemoProfile, enableDemoMode } =
    useDemoMode();
  const { guestSkills, setGuestSkills } = useGuestSkills();
  const utils = trpc.useUtils();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isDemoActive = !isAuthenticated && isDemoMode;

  const profileQuery = trpc.profile.get.useQuery(undefined, {
    enabled: isAuthenticated,
  });
  const syncStatusQuery = trpc.opportunities.syncStatus.useQuery(undefined, {
    staleTime: 30_000,
  });

  const [headline, setHeadline] = useState("");
  const [university, setUniversity] = useState("");
  const [graduationYear, setGraduationYear] = useState<string>("2027");
  const [preferredLocation, setPreferredLocation] = useState("");
  const [skills, setSkills] = useState<string[]>(guestSkills);
  const [customSkill, setCustomSkill] = useState("");
  const [showPasteResume, setShowPasteResume] = useState(false);
  const [pastedResume, setPastedResume] = useState("");
  const [lastParseSummary, setLastParseSummary] = useState<string | null>(null);
  const [targetRoles, setTargetRoles] = useState<string[]>([
    "Software Engineering",
  ]);
  const [preferredRoleTypes, setPreferredRoleTypes] = useState<string[]>([
    "internship",
    "full_time",
  ]);
  const [preferredWorkModes, setPreferredWorkModes] = useState<string[]>([
    "remote",
    "hybrid",
  ]);

  useEffect(() => {
    if (isAuthenticated && profileQuery.data) {
      setHeadline(profileQuery.data.headline);
      setUniversity(profileQuery.data.university);
      setGraduationYear(
        profileQuery.data.graduationYear
          ? String(profileQuery.data.graduationYear)
          : ""
      );
      setPreferredLocation(profileQuery.data.preferredLocation);
      setSkills(
        profileQuery.data.skills.length > 0
          ? profileQuery.data.skills
          : guestSkills
      );
      setTargetRoles(profileQuery.data.targetRoles);
      setPreferredRoleTypes(
        profileQuery.data.preferredRoleTypes.length > 0
          ? profileQuery.data.preferredRoleTypes
          : ["internship", "full_time"]
      );
      setPreferredWorkModes(
        profileQuery.data.preferredWorkModes.length > 0
          ? profileQuery.data.preferredWorkModes
          : ["remote", "hybrid"]
      );
    } else if (isDemoActive) {
      setHeadline(demoProfile.headline);
      setUniversity(demoProfile.university);
      setGraduationYear(
        demoProfile.graduationYear ? String(demoProfile.graduationYear) : ""
      );
      setPreferredLocation(demoProfile.preferredLocation);
      setSkills(demoProfile.skills);
      setTargetRoles(demoProfile.targetRoles);
      setPreferredRoleTypes(demoProfile.preferredRoleTypes);
      setPreferredWorkModes(demoProfile.preferredWorkModes);
    } else if (!isAuthenticated) {
      setSkills(guestSkills);
    }
  }, [isAuthenticated, isDemoActive, demoProfile, profileQuery.data, guestSkills]);

  const saveProfile = trpc.profile.upsert.useMutation({
    onSuccess: saved => {
      setGuestSkills(saved.skills);
      utils.profile.get.invalidate();
      utils.opportunities.list.invalidate();
      utils.alerts.list.invalidate();
      utils.analytics.summary.invalidate();
      toast.success("Candidate skill profile saved");
    },
    onError: err => toast.error(err.message || "Failed to save profile"),
  });

  const parseResumeMutation = trpc.ai.parseResume.useMutation({
    onSuccess: parsed => {
      const mergedSkills = Array.from(
        new Map(
          [...parsed.skills, ...skills]
            .slice(0, 40)
            .map(s => [s.toLowerCase(), s])
        ).values()
      );
      const nextHeadline = parsed.headline || headline;
      const nextUni = parsed.university || university;
      const nextGrad = parsed.graduationYear
        ? String(parsed.graduationYear)
        : graduationYear;
      const nextLoc = parsed.preferredLocation || preferredLocation;
      const nextRoles =
        parsed.targetRoles.length > 0 ? parsed.targetRoles : targetRoles;

      setHeadline(nextHeadline);
      setUniversity(nextUni);
      setGraduationYear(nextGrad);
      setPreferredLocation(nextLoc);
      setSkills(mergedSkills);
      setTargetRoles(nextRoles);
      setGuestSkills(mergedSkills);

      if (isDemoActive) {
        updateDemoProfile({
          headline: nextHeadline,
          university: nextUni,
          graduationYear: parsed.graduationYear ?? demoProfile.graduationYear,
          preferredLocation: nextLoc,
          skills: mergedSkills,
          targetRoles: nextRoles,
          preferredRoleTypes,
          preferredWorkModes,
        });
      }

      setLastParseSummary(
        `Extracted ${parsed.skills.length} skills & profile fields (${parsed.extractedCharCount.toLocaleString()} chars analyzed${parsed.usedAi ? " via AI" : ""}). Review and click Save.`
      );
      toast.success(
        `Resume parsed! Auto-filled ${parsed.skills.length} skills into your profile.`
      );
    },
    onError: err => {
      toast.error(err.message || "Could not parse resume");
    },
  });

  const handleResumeFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      toast.error("Please upload a PDF resume (.pdf) or use Paste Resume Text.");
      return;
    }
    if (file.size > 4.5 * 1024 * 1024) {
      toast.error("Resume PDF must be smaller than 4.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      if (!base64) {
        toast.error("Could not read PDF bytes.");
        return;
      }
      parseResumeMutation.mutate({ pdfBase64: base64 });
    };
    reader.onerror = () => toast.error("Failed to read selected file.");
    reader.readAsDataURL(file);
  };

  const toggleItem = (
    list: string[],
    setList: (next: string[]) => void,
    item: string
  ) => {
    const exists = list.some(x => x.toLowerCase() === item.toLowerCase());
    if (!exists && setList === setSkills && list.length >= 40) {
      toast.info("You can select up to 40 skills on your profile.");
      return;
    }
    const next = exists
      ? list.filter(x => x.toLowerCase() !== item.toLowerCase())
      : [...list, item];
    setList(next);
    if (!isAuthenticated && setList === setSkills) {
      setGuestSkills(next);
    }
  };

  const handleAddCustomSkill = () => {
    const clean = customSkill.trim();
    if (!clean) return;
    if (skills.length >= 40) {
      toast.info("You can select up to 40 skills on your profile.");
      return;
    }
    if (!skills.some(s => s.toLowerCase() === clean.toLowerCase())) {
      const next = [...skills, clean];
      setSkills(next);
      if (!isAuthenticated) {
        setGuestSkills(next);
        toast.success(`Added "${clean}" to local skill matching`);
      }
    }
    setCustomSkill("");
  };

  const handleSave = () => {
    const parsedYear = graduationYear.trim() ? Number(graduationYear) : null;
    if (
      parsedYear !== null &&
      (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2035)
    ) {
      toast.error("Graduation year must be between 2000 and 2035.");
      return;
    }
    if (!isAuthenticated) {
      if (isDemoMode) {
        updateDemoProfile({
          headline,
          university,
          graduationYear: parsedYear,
          preferredLocation,
          skills,
          targetRoles,
          preferredRoleTypes,
          preferredWorkModes,
        });
        setGuestSkills(skills);
        toast.success("Demo profile updated — match scores refreshed across all listings!");
        return;
      }
      setGuestSkills(skills);
      toast.success("Skills updated locally! Sign in to sync across devices.");
      return;
    }

    saveProfile.mutate({
      headline,
      university,
      graduationYear: parsedYear,
      preferredLocation,
      skills,
      targetRoles,
      preferredRoleTypes,
      preferredWorkModes,
    });
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold">
              Candidate Skill Profile
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Maintain your skills, target roles, and graduation timeline to power
              transparent match percentages on every listing.
            </p>
          </div>
          <Button
            type="button"
            onClick={handleSave}
            disabled={saveProfile.isPending}
            className="rounded-xl gap-2 font-semibold shadow-xs"
          >
            {saveProfile.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>
              {isAuthenticated
                ? "Save Profile"
                : isDemoActive
                  ? "Save Demo Profile"
                  : "Apply Skills Locally"}
            </span>
          </Button>
        </div>

        {/* Auth Persistence Notice */}
        {!loading && !isAuthenticated && !isDemoActive && (
          <div className="mt-5 rounded-2xl border border-primary/25 bg-accent/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-accent-foreground">
              <span className="font-semibold">Guest preview mode:</span> Your selected
              skills already score every role live in this browser. Sign in to persist
              your profile, alerts, and application board across phone and desktop.
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  enableDemoMode();
                  toast.success("Recruiter Demo profile loaded!");
                }}
                className="rounded-xl gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Load Demo Profile
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => startLogin()}
                className="rounded-xl gap-1.5"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In
              </Button>
            </div>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Form Column */}
          <div className="lg:col-span-8 space-y-5">
            {/* Resume PDF Upload & AI Auto-Fill */}
            <section className="rounded-2xl border border-primary/25 bg-gradient-to-br from-card via-card to-accent/35 p-5 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                    <FileUp className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="font-display text-base font-semibold flex items-center gap-1.5">
                      Resume PDF Auto-Fill
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-mono-tabular font-semibold uppercase text-primary">
                        AI Powered
                      </span>
                    </h2>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Upload your PDF resume (or paste text) to automatically extract
                      skills, headline, university, and target roles.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleResumeFileChange}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={parseResumeMutation.isPending}
                    className="rounded-xl gap-1.5 font-semibold"
                  >
                    {parseResumeMutation.isPending ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Parsing...
                      </>
                    ) : (
                      <>
                        <FileUp className="h-3.5 w-3.5" />
                        Upload PDF
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowPasteResume(prev => !prev)}
                    className="rounded-xl gap-1.5 text-xs"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    {showPasteResume ? "Hide Text" : "Paste Text"}
                  </Button>
                </div>
              </div>

              {showPasteResume && (
                <div className="space-y-2 pt-1">
                  <Textarea
                    value={pastedResume}
                    onChange={e => setPastedResume(e.target.value)}
                    rows={4}
                    placeholder="Paste your resume summary, projects, education, and skills here..."
                    className="rounded-xl text-xs bg-background"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={
                        parseResumeMutation.isPending ||
                        pastedResume.trim().length < 20
                      }
                      onClick={() =>
                        parseResumeMutation.mutate({ resumeText: pastedResume })
                      }
                      className="rounded-lg gap-1.5 text-xs"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Extract Skills &amp; Profile
                    </Button>
                  </div>
                </div>
              )}

              {lastParseSummary && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/80 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0" />
                  <span>{lastParseSummary}</span>
                </div>
              )}
            </section>

            {/* Personal & Education */}
            <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold">
                  Background &amp; Graduation
                </h2>
                {isAuthenticated && user && (
                  <span className="text-xs text-muted-foreground truncate max-w-[200px]">
                    {user.email || user.name}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Career Headline
                  </label>
                  <Input
                    value={headline}
                    onChange={e => setHeadline(e.target.value)}
                    placeholder="e.g., CS Undergrad · Full-Stack & AI Engineering"
                    className="mt-1.5 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">
                    University / College
                  </label>
                  <Input
                    value={university}
                    onChange={e => setUniversity(e.target.value)}
                    placeholder="e.g., State University / IIT / NIT"
                    className="mt-1.5 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">
                    Graduation Year
                  </label>
                  <Input
                    type="number"
                    min={2000}
                    max={2035}
                    value={graduationYear}
                    onChange={e => setGraduationYear(e.target.value)}
                    placeholder="2027"
                    className="mt-1.5 rounded-lg font-mono-tabular"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-semibold text-muted-foreground">
                    Preferred Location(s)
                  </label>
                  <Input
                    value={preferredLocation}
                    onChange={e => setPreferredLocation(e.target.value)}
                    placeholder="e.g., Remote, Bengaluru, San Francisco"
                    className="mt-1.5 rounded-lg"
                  />
                </div>
              </div>
            </section>

            {/* Skills Picker */}
            <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-primary" />
                    Your Technical &amp; Domain Skills
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Every role card compares these against its required skills to compute
                    a transparent match score.
                  </p>
                </div>
                <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-mono-tabular font-semibold text-primary shrink-0">
                  {skills.length} selected
                </span>
              </div>

              {/* Selected Skills Pills */}
              {skills.length > 0 && (
                <div className="flex flex-wrap gap-1.5 rounded-xl bg-secondary/45 p-3">
                  {skills.map(skill => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1 rounded-full bg-primary text-primary-foreground px-2.5 py-1 text-xs font-medium"
                    >
                      {skill}
                      <button
                        type="button"
                        onClick={() => toggleItem(skills, setSkills, skill)}
                        aria-label={`Remove ${skill}`}
                        className="rounded-full hover:bg-white/20 p-0.5"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* Add custom skill */}
              <div className="flex gap-2">
                <Input
                  value={customSkill}
                  onChange={e => setCustomSkill(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomSkill();
                    }
                  }}
                  placeholder="Add custom skill (e.g., FastAPI, LangChain, Solidity)..."
                  className="rounded-lg text-sm"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleAddCustomSkill}
                  className="rounded-lg gap-1 shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  Add
                </Button>
              </div>

              {/* Quick Pick Skill Catalog */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                  Popular Industry Skills
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {POPULAR_SKILLS.map(skill => {
                    const active = skills.some(
                      s => s.toLowerCase() === skill.toLowerCase()
                    );
                    return (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => toggleItem(skills, setSkills, skill)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                          active
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {active && <Check className="h-3 w-3" />}
                        {skill}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Target Roles & Work Preferences */}
            <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <h2 className="font-display text-base font-semibold">
                Target Roles &amp; Work Preferences
              </h2>

              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Target Role Categories
                </label>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ROLE_CATEGORIES.map(cat => {
                    const active = targetRoles.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleItem(targetRoles, setTargetRoles, cat)}
                        className={cn(
                          "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                          active
                            ? "border-primary bg-accent text-accent-foreground"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Preferred Role Types
                  </label>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {ROLE_TYPES.map(rt => {
                      const active = preferredRoleTypes.includes(rt.value);
                      return (
                        <button
                          key={rt.value}
                          type="button"
                          onClick={() =>
                            toggleItem(
                              preferredRoleTypes,
                              setPreferredRoleTypes,
                              rt.value
                            )
                          }
                          className={cn(
                            "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                            active
                              ? "border-primary bg-accent text-accent-foreground"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {rt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Preferred Work Modes
                  </label>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {WORK_MODES.map(wm => {
                      const active = preferredWorkModes.includes(wm.value);
                      return (
                        <button
                          key={wm.value}
                          type="button"
                          onClick={() =>
                            toggleItem(
                              preferredWorkModes,
                              setPreferredWorkModes,
                              wm.value
                            )
                          }
                          className={cn(
                            "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                            active
                              ? "border-primary bg-accent text-accent-foreground"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {wm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Right Utility Column: Mobile PWA + Sync Telemetry */}
          <div className="lg:col-span-4 space-y-5">
            <section className="rounded-2xl border border-border bg-card p-5 space-y-3">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-primary">
                  <Smartphone className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-display text-sm font-semibold">
                    Install on Your Phone (PWA)
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    App-like full-screen experience
                  </p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                CareerRadar ships with a Web App Manifest and mobile bottom navigation so
                you can pin it directly to your phone&apos;s home screen:
              </p>
              <div className="rounded-xl bg-secondary/50 p-3 text-xs space-y-2 text-muted-foreground">
                <div>
                  <span className="font-semibold text-foreground">iPhone (Safari):</span>{" "}
                  Tap the Share icon, then choose <em>Add to Home Screen</em>.
                </div>
                <div>
                  <span className="font-semibold text-foreground">Android (Chrome):</span>{" "}
                  Open the browser menu and tap <em>Install app</em> or{" "}
                  <em>Add to Home screen</em>.
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-card p-5 space-y-3">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600">
                  <Database className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-display text-sm font-semibold">
                    Live Feed Sync Telemetry
                  </h2>
                  <p className="text-xs font-mono-tabular text-muted-foreground">
                    {syncStatusQuery.data?.totalCount ?? 0} deduplicated records
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {syncStatusQuery.data?.dailySchedule && (
                  <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/40 px-3 py-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                        Automated Daily Sync
                      </span>
                      <span className="rounded bg-emerald-600 text-white px-1.5 py-0.5 text-[10px] font-mono-tabular uppercase">
                        {syncStatusQuery.data.dailySchedule.isEnabled ? "Active" : "Paused"}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] font-mono-tabular text-emerald-800/90 dark:text-emerald-300/90">
                      Schedule: Daily 08:00 UTC
                    </p>
                  </div>
                )}
                {(syncStatusQuery.data?.logs ?? []).slice(0, 5).map(log => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-border/80 bg-background px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular font-semibold uppercase text-[11px]">
                        {log.source}
                      </span>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[10px] font-mono-tabular uppercase",
                          log.status === "success"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : log.status === "partial"
                              ? "bg-amber-50 text-amber-700"
                              : "bg-rose-50 text-rose-700"
                        )}
                      >
                        {log.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      +{log.insertedCount} new · {log.dedupedCount} deduped ·{" "}
                      {formatDistanceToNow(new Date(log.syncedAt), {
                        addSuffix: true,
                      })}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
