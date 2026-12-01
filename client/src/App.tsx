import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Loader2 } from "lucide-react";
import { lazy, Suspense, useEffect } from "react";
import { Route, Switch, useLocation } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { DemoModeProvider } from "./contexts/DemoModeContext";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";

const Alerts = lazy(() => import("./pages/Alerts"));
const Tracker = lazy(() => import("./pages/Tracker"));
const Analytics = lazy(() => import("./pages/Analytics"));
const Profile = lazy(() => import("./pages/Profile"));
const OpportunityDetail = lazy(() => import("./pages/OpportunityDetail"));

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground">
      <div className="flex items-center gap-2 text-sm">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
        <span>Loading CareerRadar...</span>
      </div>
    </div>
  );
}

function Router() {
  const [location] = useLocation();

  useEffect(() => {
    const titles: Record<string, string> = {
      "/": "CareerRadar — Live Internship & Job Radar",
      "/alerts": "Custom Job Alerts & Watchlist — CareerRadar",
      "/tracker": "Application Tracker Board — CareerRadar",
      "/analytics": "Career Analytics & Skill Demand — CareerRadar",
      "/profile": "Candidate Skill Profile — CareerRadar",
    };
    if (titles[location]) {
      document.title = titles[location];
    }
  }, [location]);

  return (
    <Suspense fallback={<RouteFallback />}>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/alerts" component={Alerts} />
        <Route path="/tracker" component={Tracker} />
        <Route path="/analytics" component={Analytics} />
        <Route path="/profile" component={Profile} />
        <Route path="/opportunities/:id" component={OpportunityDetail} />
        <Route path="/404" component={NotFound} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light" switchable>
        <DemoModeProvider>
          <TooltipProvider>
            <Toaster position="top-right" richColors />
            <Router />
          </TooltipProvider>
        </DemoModeProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
