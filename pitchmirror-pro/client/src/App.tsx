import { useEffect } from "react";
import { AppShell } from "./components/AppShell";
import { api } from "./lib/api";
import { useRoute } from "./lib/router";
import { useStore } from "./lib/store";
import { CohortsScreen } from "./screens/Cohorts";
import { LandingScreen } from "./screens/Landing";
import { PracticeScreen } from "./screens/Practice";
import { ProgressScreen } from "./screens/Progress";
import { ReportScreen } from "./screens/Report";
import { SimulatorScreen } from "./screens/Simulator";

export default function App() {
  const path = useRoute();
  const setOnline = useStore((state) => state.setOnline);

  useEffect(() => {
    void api.online().then(setOnline);
    const timer = setInterval(() => {
      void api.online().then(setOnline);
    }, 20000);
    return () => clearInterval(timer);
  }, [setOnline]);

  let screen = <LandingScreen />;
  if (path === "/practice") screen = <PracticeScreen />;
  else if (path === "/report" || path.startsWith("/report/")) screen = <ReportScreen />;
  else if (path === "/progress") screen = <ProgressScreen />;
  else if (path === "/cohorts") screen = <CohortsScreen />;
  else if (path === "/simulator") screen = <SimulatorScreen />;

  return <AppShell>{screen}</AppShell>;
}
