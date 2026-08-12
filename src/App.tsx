import { useState } from "react";
import { AppLayout } from "./components/Layout/AppLayout";
import type { NavKey } from "./components/Layout/SideNav";
import { FicantLaunchProvider, LaunchGate } from "./ficant/LaunchContext";
import { Workbench } from "./pages/Workbench";

function ClassicApp() {
  const [activeView, setActiveView] = useState<NavKey>("workbench");

  return (
    <AppLayout activeKey={activeView} onNavigate={setActiveView}>
      <Workbench activeView={activeView} onNavigate={setActiveView} />
    </AppLayout>
  );
}

export default function App() {
  return (
    <FicantLaunchProvider>
      <LaunchGate>
        <ClassicApp />
      </LaunchGate>
    </FicantLaunchProvider>
  );
}
