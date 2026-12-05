import { useEffect, useState } from "react";
import { AppShell } from "./components/AppShell";
import { api } from "./lib/api";
import { arenaForMode, type ArenaId } from "./lib/arenas";
import { navigate, useRoute } from "./lib/router";
import { useStore } from "./lib/store";
import { ArenaRunner } from "./screens/ArenaRunner";
import { CohortsScreen } from "./screens/Cohorts";
import { LandingScreen } from "./screens/Landing";
import { OrgScreen } from "./screens/OrgScreen";
import { ProgressScreen } from "./screens/Progress";
import { ReportScreen } from "./screens/Report";
import { ReportHomeScreen } from "./screens/ReportHome";
import { ReportsListScreen } from "./screens/ReportsList";
import { SimulatorScreen } from "./screens/Simulator";

function ArenaRedirect() {
  const mode = useStore((state) => state.lastMode);
  useEffect(() => {
    navigate(`/arena/${arenaForMode(mode)}`);
  }, [mode]);
  return null;
}

function SimulatorRedirect() {
  useEffect(() => {
    navigate("/progress");
  }, []);
  return null;
}

const ARENA_PATHS = new Set<ArenaId>(["interview", "ielts"]);

export default function App() {
  const path = useRoute();
  const setOnline = useStore((state) => state.setOnline);
  const simulatorEnabled = useStore((state) => state.simulatorEnabled);
  const setSimulatorEnabled = useStore((state) => state.setSimulatorEnabled);
  const [landingStage, setLandingStage] = useState<"choose" | "self" | "org">("choose");

  useEffect(() => {
    if (path !== "/") setLandingStage("choose");
  }, [path]);

  useEffect(() => {
    const syncHealth = () => {
      void api.health().then((health) => {
        setOnline(Boolean(health));
        setSimulatorEnabled(health ? health.simulatorEnabled : false);
      });
    };
    syncHealth();
    const timer = setInterval(syncHealth, 20000);
    return () => clearInterval(timer);
  }, [setOnline, setSimulatorEnabled]);

  const arenaMatch = path.match(/^\/arena\/([a-z]+)$/);
  const arena = arenaMatch && ARENA_PATHS.has(arenaMatch[1] as ArenaId) ? (arenaMatch[1] as ArenaId) : null;

  let screen = <LandingScreen onStageChange={setLandingStage} />;
  if (arena) screen = <ArenaRunner arena={arena} />;
  else if (path === "/practice") screen = <ArenaRedirect />;
  else if (path === "/report") screen = <ReportHomeScreen />;
  else if (path === "/report/all") screen = <ReportsListScreen />;
  else if (path.startsWith("/report/")) screen = <ReportScreen />;
  else if (path === "/progress") screen = <ProgressScreen />;
  else if (path === "/cohorts") screen = <CohortsScreen />;
  else if (path === "/org") screen = <OrgScreen />;
  else if (path === "/simulator") {
    if (simulatorEnabled === true) screen = <SimulatorScreen />;
    else if (simulatorEnabled === false) screen = <SimulatorRedirect />;
    else screen = <div className="py-10" />;
  }

  return (
    <AppShell showNav={!(path === "/org" || (path === "/" && landingStage !== "self"))}>
      {screen}
    </AppShell>
  );
}
