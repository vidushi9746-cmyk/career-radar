import { useAuth } from "@/_core/hooks/useAuth";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { startLogin } from "@/const";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { trpc } from "@/lib/trpc";
import { APPLICATION_STAGES, formatStageLabel } from "@shared/matching";
import { format } from "date-fns";
import {
  Briefcase,
  Calendar,
  Globe,
  Layers,
  Loader2,
  LogIn,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useMemo } from "react";
import { toast } from "sonner";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Link } from "wouter";

const PIE_COLORS = ["#2563EB", "#059669", "#7C3AED", "#D97706"];

export default function Analytics() {
  const { isAuthenticated } = useAuth();
  const { isDemoMode, demoProfile, demoApplications, enableDemoMode } =
    useDemoMode();
  const isDemoActive = !isAuthenticated && isDemoMode;

  const summaryQuery = trpc.analytics.summary.useQuery(undefined, {
    staleTime: 30_000,
  });
  const demoCatalogQuery = trpc.opportunities.list.useQuery(
    { sortBy: "newest", guestSkills: demoProfile.skills.slice(0, 40) },
    { enabled: isDemoActive, staleTime: 60_000 }
  );

  const market = summaryQuery.data?.market;

  const demoPersonal = useMemo(() => {
    if (!isDemoActive || demoApplications.length === 0) return null;
    const oppMap = new Map(
      (demoCatalogQuery.data?.items ?? []).map(o => [o.id, o])
    );
    const stageCounts: Record<string, number> = {};
    for (const s of APPLICATION_STAGES) stageCounts[s.value] = 0;
    for (const app of demoApplications) {
      stageCounts[app.stage] = (stageCounts[app.stage] ?? 0) + 1;
    }
    const funnel = APPLICATION_STAGES.map(s => ({
      stage: s.value,
      label: s.shortLabel,
      fullLabel: s.label,
      count: stageCounts[s.value] ?? 0,
    }));
    const now = new Date();
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const weeklyActivity = Array.from({ length: 6 }, (_, idx) => {
      const weeksAgo = 5 - idx;
      const end = new Date(now.getTime() - weeksAgo * weekMs);
      const start = new Date(end.getTime() - weekMs);
      const label =
        weeksAgo === 0
          ? "This wk"
          : end.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const saved = demoApplications.filter(a => {
        const d = new Date(a.createdAt);
        return d >= start && d <= end;
      }).length;
      const applied = demoApplications.filter(a => {
        if (!a.appliedAt) return false;
        const d = new Date(a.appliedAt);
        return d >= start && d <= end;
      }).length;
      return { week: label, saved, applied };
    });
    const totalAppliedOrBeyond =
      (stageCounts["applied"] ?? 0) +
      (stageCounts["oa"] ?? 0) +
      (stageCounts["interviewing"] ?? 0) +
      (stageCounts["offer"] ?? 0) +
      (stageCounts["rejected"] ?? 0);
    const activeInterviewsOrOffers =
      (stageCounts["oa"] ?? 0) +
      (stageCounts["interviewing"] ?? 0) +
      (stageCounts["offer"] ?? 0);
    const responseRate =
      totalAppliedOrBeyond > 0
        ? Math.round((activeInterviewsOrOffers / totalAppliedOrBeyond) * 100)
        : 0;
    const scores = demoApplications
      .map(a => oppMap.get(a.opportunityId)?.match.score)
      .filter((s): s is number => typeof s === "number");
    const avgMatchScore =
      scores.length > 0
        ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
        : 78;
    const nowMs = Date.now();
    const upcomingDeadlines = demoApplications
      .map(a => {
        const opp = oppMap.get(a.opportunityId);
        if (!opp) return null;
        const eff = a.customDeadlineAt
          ? new Date(a.customDeadlineAt)
          : opp.deadlineAt
            ? new Date(opp.deadlineAt)
            : null;
        return {
          applicationId: a.id,
          opportunityId: opp.id,
          title: opp.title,
          company: opp.company,
          stage: a.stage,
          deadlineAt: eff,
        };
      })
      .filter(
        (item): item is NonNullable<typeof item> =>
          Boolean(
            item &&
              item.deadlineAt &&
              item.deadlineAt.getTime() >= nowMs &&
              item.deadlineAt.getTime() <= nowMs + 14 * 24 * 60 * 60 * 1000 &&
              item.stage !== "rejected" &&
              item.stage !== "offer"
          )
      )
      .sort(
        (a, b) =>
          (a.deadlineAt?.getTime() ?? 0) - (b.deadlineAt?.getTime() ?? 0)
      )
      .slice(0, 6);

    return {
      totalTracked: demoApplications.length,
      totalAppliedOrBeyond,
      interviewsAndOffers: activeInterviewsOrOffers,
      offersCount: stageCounts["offer"] ?? 0,
      responseRate,
      avgMatchScore,
      funnel,
      weeklyActivity,
      upcomingDeadlines,
    };
  }, [isDemoActive, demoApplications, demoCatalogQuery.data?.items]);

  const personal = isAuthenticated
    ? summaryQuery.data?.personal
    : isDemoActive
      ? demoPersonal
      : null;

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold">
              Career Analytics &amp; Market Pulse
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Track your application funnel alongside real-time hiring demand across
              current listings.
            </p>
          </div>
          {!isAuthenticated && !isDemoActive && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={() => {
                  enableDemoMode();
                  toast.success("Loaded interactive demo funnel & analytics!");
                }}
                className="rounded-xl gap-2 font-semibold"
              >
                <Sparkles className="h-4 w-4" />
                Try Demo Funnel
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => startLogin()}
                className="rounded-xl gap-2 font-semibold"
              >
                <LogIn className="h-4 w-4" />
                Sign In
              </Button>
            </div>
          )}
        </div>

        {summaryQuery.isLoading ? (
          <div className="py-20 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : !market ? (
          <div className="mt-8 rounded-2xl border border-border bg-card p-8 text-center">
            <p className="text-sm text-muted-foreground">
              Analytics data is currently unavailable.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Top KPI Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Active Listings</span>
                  <Layers className="h-4 w-4 text-primary" />
                </div>
                <div className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold">
                  {market.totalListings}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Across {market.sourcesCount} synced sources
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Open Internships</span>
                  <Briefcase className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold">
                  {market.internshipsCount}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  +{market.fullTimeCount} full-time openings
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Remote Share</span>
                  <Globe className="h-4 w-4 text-blue-500" />
                </div>
                <div className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold">
                  {market.totalListings > 0
                    ? `${Math.round((market.remoteCount / market.totalListings) * 100)}%`
                    : "0%"}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {market.remoteCount} fully remote roles
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {personal ? "Interview Conversion" : "Personal Funnel"}
                  </span>
                  <TrendingUp className="h-4 w-4 text-violet-500" />
                </div>
                <div className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold">
                  {personal ? `${personal.responseRate}%` : "—"}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {personal
                    ? `${personal.totalTracked} tracked · ${personal.avgMatchScore}% avg match`
                    : "Sign in to measure progress"}
                </p>
              </div>
            </div>

            {/* Personal Funnel & Activity Section */}
            {personal ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
                <div className="lg:col-span-7 rounded-2xl border border-border bg-card p-5">
                  <h2 className="font-display text-base font-semibold">
                    Personal Application Funnel
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Distribution of your tracked applications across hiring stages
                  </p>
                  <div className="mt-4 h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={personal.funnel}
                        margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="var(--border)"
                        />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            borderRadius: "12px",
                            border: "1px solid var(--border)",
                            backgroundColor: "var(--card)",
                            fontSize: "12px",
                          }}
                        />
                        <Bar
                          dataKey="count"
                          name="Applications"
                          fill="#2563EB"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-2xl border border-border bg-card p-5">
                  <h2 className="font-display text-base font-semibold">
                    Weekly Activity Trend
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Saved vs applied momentum over the past 6 weeks
                  </p>
                  <div className="mt-4 h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={personal.weeklyActivity}
                        margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="var(--border)"
                        />
                        <XAxis
                          dataKey="week"
                          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            borderRadius: "12px",
                            border: "1px solid var(--border)",
                            backgroundColor: "var(--card)",
                            fontSize: "12px",
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="saved"
                          name="Tracked"
                          stroke="#2563EB"
                          fill="#2563EB"
                          fillOpacity={0.14}
                          strokeWidth={2}
                        />
                        <Area
                          type="monotone"
                          dataKey="applied"
                          name="Applied"
                          stroke="#059669"
                          fill="#059669"
                          fillOpacity={0.18}
                          strokeWidth={2}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Upcoming Deadlines */}
                {personal.upcomingDeadlines.length > 0 && (
                  <div className="lg:col-span-12 rounded-2xl border border-border bg-card p-5">
                    <h2 className="font-display text-base font-semibold flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-amber-600" />
                      Upcoming Application Deadlines (Next 14 Days)
                    </h2>
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {personal.upcomingDeadlines.map(item => (
                        <Link
                          key={item.applicationId}
                          href={`/opportunities/${item.opportunityId}`}
                          className="rounded-xl border border-border p-3 hover:border-primary/40 transition-colors flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground truncate">
                              {item.company} — {item.title}
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              Stage: {formatStageLabel(item.stage)}
                            </p>
                          </div>
                          {item.deadlineAt && (
                            <span className="shrink-0 rounded-md bg-amber-50 dark:bg-amber-950/50 px-2 py-1 font-mono-tabular text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                              {format(new Date(item.deadlineAt), "MMM d")}
                            </span>
                          )}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-border bg-card p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-semibold">
                    Personal Application Funnel &amp; Weekly Activity
                  </h2>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    Sign in to visualize your personal stage conversions, weekly momentum,
                    and upcoming deadlines alongside live market intelligence below.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => startLogin()}
                  className="rounded-xl shrink-0 gap-1.5"
                >
                  <LogIn className="h-4 w-4" />
                  Sign In
                </Button>
              </div>
            )}

            {/* Market Intelligence Charts (Always Live!) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
              {/* Top In-Demand Skills */}
              <div className="lg:col-span-7 rounded-2xl border border-border bg-card p-5">
                <h2 className="font-display text-base font-semibold">
                  Top In-Demand Skills Across Current Listings
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Most frequently requested skills across active internships &amp; jobs —
                  prioritize these on your resume
                </p>
                <div className="mt-4 h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={market.topSkills}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        horizontal={false}
                        stroke="var(--border)"
                      />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="skill"
                        width={96}
                        tick={{ fontSize: 11, fill: "var(--foreground)" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: "12px",
                          border: "1px solid var(--border)",
                          backgroundColor: "var(--card)",
                          fontSize: "12px",
                        }}
                        formatter={(val: number, _name, item) => [
                          `${val} roles (${item?.payload?.percentage ?? 0}%)`,
                          "Demand",
                        ]}
                      />
                      <Bar
                        dataKey="count"
                        fill="#059669"
                        radius={[0, 6, 6, 0]}
                        barSize={18}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Work Mode & Category Split */}
              <div className="lg:col-span-5 rounded-2xl border border-border bg-card p-5 flex flex-col">
                <h2 className="font-display text-base font-semibold">
                  Work Mode Breakdown
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Remote vs Hybrid vs On-site opportunities live now
                </p>
                <div className="mt-3 h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={market.workModeDistribution}
                        dataKey="count"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={80}
                        paddingAngle={3}
                      >
                        {market.workModeDistribution.map((_, idx) => (
                          <Cell
                            key={idx}
                            fill={PIE_COLORS[idx % PIE_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          borderRadius: "12px",
                          border: "1px solid var(--border)",
                          backgroundColor: "var(--card)",
                          fontSize: "12px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="mt-2 grid grid-cols-3 gap-2 pt-3 border-t border-border/60">
                  {market.workModeDistribution.map((entry, idx) => (
                    <div key={entry.mode} className="text-center">
                      <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                        />
                        {entry.label}
                      </div>
                      <div className="mt-0.5 font-mono-tabular text-base font-bold">
                        {entry.count}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
