import type { ApplicationStage } from "@shared/matching";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

const STORAGE_KEY = "careerradar_recruiter_demo_v1";

export interface DemoCandidateProfile {
  headline: string;
  university: string;
  graduationYear: number | null;
  skills: string[];
  targetRoles: string[];
  preferredRoleTypes: string[];
  preferredWorkModes: string[];
  preferredLocation: string;
}

export interface DemoApplication {
  id: number;
  opportunityId: number;
  stage: ApplicationStage;
  notes: string;
  nextStep: string;
  appliedAt: string | null;
  customDeadlineAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DemoAlertRule {
  id: number;
  name: string;
  keywords: string;
  roleType: string;
  category: string;
  workMode: string;
  experienceLevel: string;
  skills: string[];
  minMatchScore: number;
  isActive: boolean;
  lastCheckedAt: string;
  createdAt: string;
}

export interface DemoNotification {
  id: number;
  alertId: number;
  alertName: string;
  opportunityId: number;
  matchScore: number;
  isRead: boolean;
  createdAt: string;
  opportunity: {
    id: number;
    title: string;
    company: string;
    roleType: string;
    workMode: string;
    location: string;
    source: string;
    compensationText: string | null;
  };
}

interface DemoStoreState {
  isDemoMode: boolean;
  hasSeededCatalog: boolean;
  profile: DemoCandidateProfile;
  applications: DemoApplication[];
  alerts: DemoAlertRule[];
  notifications: DemoNotification[];
}

export const DEFAULT_DEMO_PROFILE: DemoCandidateProfile = {
  headline: "Final-Year CS Student · Full-Stack & Applied AI Engineering",
  university: "National Institute of Technology",
  graduationYear: 2027,
  skills: [
    "TypeScript",
    "React",
    "Node.js",
    "Python",
    "SQL",
    "PostgreSQL",
    "Docker",
    "Tailwind CSS",
    "Git",
    "REST APIs",
  ],
  targetRoles: [
    "Software Engineering",
    "AI & Machine Learning",
    "Full-Stack",
  ],
  preferredRoleTypes: ["internship", "full_time"],
  preferredWorkModes: ["remote", "hybrid"],
  preferredLocation: "Remote, Bengaluru, San Francisco",
};

function createDefaultDemoAlerts(): DemoAlertRule[] {
  const now = new Date().toISOString();
  return [
    {
      id: 9001,
      name: "Summer SWE & Full-Stack Internships",
      keywords: "",
      roleType: "internship",
      category: "all",
      workMode: "all",
      experienceLevel: "all",
      skills: ["TypeScript", "React", "Python"],
      minMatchScore: 30,
      isActive: true,
      lastCheckedAt: now,
      createdAt: now,
    },
    {
      id: 9002,
      name: "Remote TypeScript & AI Roles",
      keywords: "",
      roleType: "all",
      category: "all",
      workMode: "remote",
      experienceLevel: "all",
      skills: ["TypeScript", "Node.js", "Python"],
      minMatchScore: 35,
      isActive: true,
      lastCheckedAt: now,
      createdAt: now,
    },
  ];
}

function createInitialStore(isDemoMode = false): DemoStoreState {
  return {
    isDemoMode,
    hasSeededCatalog: false,
    profile: { ...DEFAULT_DEMO_PROFILE },
    applications: [],
    alerts: createDefaultDemoAlerts(),
    notifications: [],
  };
}

function loadStore(): DemoStoreState {
  if (typeof window === "undefined") return createInitialStore(false);
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialStore(false);
    const parsed = JSON.parse(raw) as Partial<DemoStoreState>;
    return {
      isDemoMode: Boolean(parsed.isDemoMode),
      hasSeededCatalog: Boolean(parsed.hasSeededCatalog),
      profile: parsed.profile
        ? { ...DEFAULT_DEMO_PROFILE, ...parsed.profile }
        : { ...DEFAULT_DEMO_PROFILE },
      applications: Array.isArray(parsed.applications)
        ? parsed.applications
        : [],
      alerts:
        Array.isArray(parsed.alerts) && parsed.alerts.length > 0
          ? parsed.alerts
          : createDefaultDemoAlerts(),
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : [],
    };
  } catch {
    return createInitialStore(false);
  }
}

export interface CatalogSeedOpportunity {
  id: number;
  title: string;
  company: string;
  roleType: string;
  workMode: string;
  location: string;
  source: string;
  compensationText: string | null;
  match?: { score: number };
}

interface DemoModeContextValue {
  isDemoMode: boolean;
  demoProfile: DemoCandidateProfile;
  demoApplications: DemoApplication[];
  demoAlerts: DemoAlertRule[];
  demoNotifications: DemoNotification[];
  demoUnreadCount: number;
  enableDemoMode: () => void;
  disableDemoMode: () => void;
  resetDemoData: () => void;
  seedFromCatalogIfNeeded: (catalog: CatalogSeedOpportunity[]) => void;
  updateDemoProfile: (profile: DemoCandidateProfile) => void;
  saveDemoApplication: (input: {
    opportunityId: number;
    stage?: ApplicationStage;
    notes?: string;
    nextStep?: string;
    customDeadlineAt?: string | null;
  }) => DemoApplication;
  updateDemoApplicationStage: (id: number, stage: ApplicationStage) => void;
  updateDemoApplicationDetails: (
    id: number,
    patch: {
      stage?: ApplicationStage;
      notes?: string;
      nextStep?: string;
      customDeadlineAt?: string | null;
    }
  ) => void;
  removeDemoApplication: (id: number) => void;
  createDemoAlert: (input: Omit<DemoAlertRule, "id" | "isActive" | "lastCheckedAt" | "createdAt">) => void;
  updateDemoAlert: (
    id: number,
    patch: Omit<DemoAlertRule, "id" | "isActive" | "lastCheckedAt" | "createdAt">
  ) => void;
  toggleDemoAlert: (id: number, isActive: boolean) => void;
  removeDemoAlert: (id: number) => void;
  markDemoNotificationRead: (id: number) => void;
  markAllDemoNotificationsRead: () => void;
}

const DemoModeContext = createContext<DemoModeContextValue | null>(null);

export function DemoModeProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<DemoStoreState>(loadStore);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignore storage quota errors
    }
  }, [store]);

  const enableDemoMode = useCallback(() => {
    setStore(prev => ({ ...prev, isDemoMode: true }));
  }, []);

  const disableDemoMode = useCallback(() => {
    setStore(prev => ({ ...prev, isDemoMode: false }));
  }, []);

  const resetDemoData = useCallback(() => {
    setStore(createInitialStore(true));
  }, []);

  const seedFromCatalogIfNeeded = useCallback(
    (catalog: CatalogSeedOpportunity[]) => {
      if (catalog.length === 0) return;
      setStore(prev => {
        if (!prev.isDemoMode || prev.hasSeededCatalog) return prev;

        const sorted = [...catalog].sort(
          (a, b) => (b.match?.score ?? 50) - (a.match?.score ?? 50)
        );
        const picks = sorted.slice(0, Math.min(6, sorted.length));
        const now = Date.now();
        const day = 24 * 60 * 60 * 1000;

        const stagePlan: Array<{
          stage: ApplicationStage;
          notes: string;
          nextStep: string;
          daysAgo: number;
          deadlineInDays: number | null;
        }> = [
          {
            stage: "offer",
            notes:
              "Completed final technical + hiring manager loop. Verbal offer received; reviewing team match details.",
            nextStep: "Compare team charter & reply before Friday",
            daysAgo: 18,
            deadlineInDays: 4,
          },
          {
            stage: "interviewing",
            notes:
              "Passed 60-min coding screen (graphs + TypeScript async pipeline). Next is system design & architecture.",
            nextStep: "System design round (45m) with Staff Engineer",
            daysAgo: 12,
            deadlineInDays: 3,
          },
          {
            stage: "oa",
            notes:
              "HackerRank / CodeSignal link received. Focus on sliding window, SQL joins, and REST edge cases.",
            nextStep: "Complete 70-min Online Assessment",
            daysAgo: 7,
            deadlineInDays: 2,
          },
          {
            stage: "applied",
            notes:
              "Submitted tailored resume highlighting CareerRadar full-stack architecture and live ATS sync pipeline.",
            nextStep: "Follow up with campus recruiter next Monday",
            daysAgo: 5,
            deadlineInDays: 8,
          },
          {
            stage: "saved",
            notes:
              "Strong skill overlap on TypeScript, React, and PostgreSQL. Draft a short cover note before applying.",
            nextStep: "Tailor resume bullets using AI Gap Analyzer",
            daysAgo: 2,
            deadlineInDays: 6,
          },
          {
            stage: "applied",
            notes:
              "Applied via direct company ATS board with GitHub portfolio link.",
            nextStep: "Await initial screen invite",
            daysAgo: 9,
            deadlineInDays: null,
          },
        ];

        const seededApps: DemoApplication[] = picks.map((opp, idx) => {
          const plan = stagePlan[idx] ?? stagePlan[0];
          const created = new Date(now - plan.daysAgo * day).toISOString();
          return {
            id: 8001 + idx,
            opportunityId: opp.id,
            stage: plan.stage,
            notes: plan.notes,
            nextStep: plan.nextStep,
            appliedAt: plan.stage === "saved" ? null : created,
            customDeadlineAt: plan.deadlineInDays
              ? new Date(now + plan.deadlineInDays * day).toISOString()
              : null,
            createdAt: created,
            updatedAt: new Date(now - Math.max(1, plan.daysAgo - 2) * day).toISOString(),
          };
        });

        const alert1 = prev.alerts[0] ?? createDefaultDemoAlerts()[0];
        const alert2 = prev.alerts[1] ?? createDefaultDemoAlerts()[1];
        const notifPicks = sorted.slice(0, Math.min(4, sorted.length));
        const seededNotifs: DemoNotification[] = notifPicks.map((opp, idx) => ({
          id: 7001 + idx,
          alertId: idx % 2 === 0 ? alert1.id : alert2.id,
          alertName: idx % 2 === 0 ? alert1.name : alert2.name,
          opportunityId: opp.id,
          matchScore: opp.match?.score ?? 82 - idx * 4,
          isRead: idx === 3,
          createdAt: new Date(now - (idx + 1) * 3 * 60 * 60 * 1000).toISOString(),
          opportunity: {
            id: opp.id,
            title: opp.title,
            company: opp.company,
            roleType: opp.roleType,
            workMode: opp.workMode,
            location: opp.location,
            source: opp.source,
            compensationText: opp.compensationText,
          },
        }));

        return {
          ...prev,
          hasSeededCatalog: true,
          applications:
            prev.applications.length > 0 ? prev.applications : seededApps,
          notifications:
            prev.notifications.length > 0 ? prev.notifications : seededNotifs,
        };
      });
    },
    []
  );

  const updateDemoProfile = useCallback((profile: DemoCandidateProfile) => {
    setStore(prev => ({ ...prev, profile }));
  }, []);

  const saveDemoApplication = useCallback(
    (input: {
      opportunityId: number;
      stage?: ApplicationStage;
      notes?: string;
      nextStep?: string;
      customDeadlineAt?: string | null;
    }) => {
      const now = new Date().toISOString();
      let savedRecord: DemoApplication | null = null;
      setStore(prev => {
        const existing = prev.applications.find(
          a => a.opportunityId === input.opportunityId
        );
        if (existing) {
          const nextStage = input.stage ?? existing.stage;
          savedRecord = {
            ...existing,
            stage: nextStage,
            notes: input.notes ?? existing.notes,
            nextStep: input.nextStep ?? existing.nextStep,
            customDeadlineAt:
              input.customDeadlineAt !== undefined
                ? input.customDeadlineAt
                : existing.customDeadlineAt,
            appliedAt:
              existing.appliedAt ?? (nextStage !== "saved" ? now : null),
            updatedAt: now,
          };
          return {
            ...prev,
            applications: prev.applications.map(a =>
              a.id === existing.id ? savedRecord! : a
            ),
          };
        }
        const stage = input.stage ?? "saved";
        savedRecord = {
          id: Date.now(),
          opportunityId: input.opportunityId,
          stage,
          notes: input.notes ?? "",
          nextStep: input.nextStep ?? "",
          appliedAt: stage !== "saved" ? now : null,
          customDeadlineAt: input.customDeadlineAt ?? null,
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...prev,
          applications: [savedRecord, ...prev.applications],
        };
      });
      return savedRecord!;
    },
    []
  );

  const updateDemoApplicationStage = useCallback(
    (id: number, stage: ApplicationStage) => {
      const now = new Date().toISOString();
      setStore(prev => ({
        ...prev,
        applications: prev.applications.map(app =>
          app.id === id
            ? {
                ...app,
                stage,
                appliedAt: app.appliedAt ?? (stage !== "saved" ? now : null),
                updatedAt: now,
              }
            : app
        ),
      }));
    },
    []
  );

  const updateDemoApplicationDetails = useCallback(
    (
      id: number,
      patch: {
        stage?: ApplicationStage;
        notes?: string;
        nextStep?: string;
        customDeadlineAt?: string | null;
      }
    ) => {
      const now = new Date().toISOString();
      setStore(prev => ({
        ...prev,
        applications: prev.applications.map(app =>
          app.id === id
            ? {
                ...app,
                stage: patch.stage ?? app.stage,
                notes: patch.notes !== undefined ? patch.notes : app.notes,
                nextStep:
                  patch.nextStep !== undefined ? patch.nextStep : app.nextStep,
                customDeadlineAt:
                  patch.customDeadlineAt !== undefined
                    ? patch.customDeadlineAt
                    : app.customDeadlineAt,
                appliedAt:
                  app.appliedAt ??
                  ((patch.stage ?? app.stage) !== "saved" ? now : null),
                updatedAt: now,
              }
            : app
        ),
      }));
    },
    []
  );

  const removeDemoApplication = useCallback((id: number) => {
    setStore(prev => ({
      ...prev,
      applications: prev.applications.filter(app => app.id !== id),
    }));
  }, []);

  const createDemoAlert = useCallback(
    (
      input: Omit<
        DemoAlertRule,
        "id" | "isActive" | "lastCheckedAt" | "createdAt"
      >
    ) => {
      const now = new Date().toISOString();
      setStore(prev => ({
        ...prev,
        alerts: [
          {
            ...input,
            id: Date.now(),
            isActive: true,
            lastCheckedAt: now,
            createdAt: now,
          },
          ...prev.alerts,
        ],
      }));
    },
    []
  );

  const updateDemoAlert = useCallback(
    (
      id: number,
      patch: Omit<
        DemoAlertRule,
        "id" | "isActive" | "lastCheckedAt" | "createdAt"
      >
    ) => {
      setStore(prev => ({
        ...prev,
        alerts: prev.alerts.map(a =>
          a.id === id
            ? { ...a, ...patch, lastCheckedAt: new Date().toISOString() }
            : a
        ),
      }));
    },
    []
  );

  const toggleDemoAlert = useCallback((id: number, isActive: boolean) => {
    setStore(prev => ({
      ...prev,
      alerts: prev.alerts.map(a => (a.id === id ? { ...a, isActive } : a)),
    }));
  }, []);

  const removeDemoAlert = useCallback((id: number) => {
    setStore(prev => ({
      ...prev,
      alerts: prev.alerts.filter(a => a.id !== id),
    }));
  }, []);

  const markDemoNotificationRead = useCallback((id: number) => {
    setStore(prev => ({
      ...prev,
      notifications: prev.notifications.map(n =>
        n.id === id ? { ...n, isRead: true } : n
      ),
    }));
  }, []);

  const markAllDemoNotificationsRead = useCallback(() => {
    setStore(prev => ({
      ...prev,
      notifications: prev.notifications.map(n => ({ ...n, isRead: true })),
    }));
  }, []);

  const value = useMemo<DemoModeContextValue>(
    () => ({
      isDemoMode: store.isDemoMode,
      demoProfile: store.profile,
      demoApplications: store.applications,
      demoAlerts: store.alerts,
      demoNotifications: store.notifications,
      demoUnreadCount: store.notifications.filter(n => !n.isRead).length,
      enableDemoMode,
      disableDemoMode,
      resetDemoData,
      seedFromCatalogIfNeeded,
      updateDemoProfile,
      saveDemoApplication,
      updateDemoApplicationStage,
      updateDemoApplicationDetails,
      removeDemoApplication,
      createDemoAlert,
      updateDemoAlert,
      toggleDemoAlert,
      removeDemoAlert,
      markDemoNotificationRead,
      markAllDemoNotificationsRead,
    }),
    [
      store,
      enableDemoMode,
      disableDemoMode,
      resetDemoData,
      seedFromCatalogIfNeeded,
      updateDemoProfile,
      saveDemoApplication,
      updateDemoApplicationStage,
      updateDemoApplicationDetails,
      removeDemoApplication,
      createDemoAlert,
      updateDemoAlert,
      toggleDemoAlert,
      removeDemoAlert,
      markDemoNotificationRead,
      markAllDemoNotificationsRead,
    ]
  );

  return (
    <DemoModeContext.Provider value={value}>
      {children}
    </DemoModeContext.Provider>
  );
}

export function useDemoMode() {
  const ctx = useContext(DemoModeContext);
  if (!ctx) {
    throw new Error("useDemoMode must be used inside DemoModeProvider");
  }
  return ctx;
}
