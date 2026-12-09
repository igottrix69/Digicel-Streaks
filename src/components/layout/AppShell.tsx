"use client";

import * as React from "react";
import { useDataStore } from "@/lib/store/dataStore";
import { useUiStore } from "@/lib/store/uiStore";
import { PinWall } from "@/components/PinWall";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";

import { UploadSection } from "@/components/sections/UploadSection";
import { OverviewSection } from "@/components/sections/OverviewSection";
import { DailyProgressionSection } from "@/components/sections/DailyProgressionSection";
import { StreakDistributionSection } from "@/components/sections/StreakDistributionSection";
import { CampaignBreakdownSection } from "@/components/sections/CampaignBreakdownSection";
import { EngagementSection } from "@/components/sections/EngagementSection";
import { BehaviourSection } from "@/components/sections/BehaviourSection";
import { FunnelSection } from "@/components/sections/FunnelSection";
import { BonusSection } from "@/components/sections/BonusSection";
import { ErrorsSection } from "@/components/sections/ErrorsSection";
import { RawDataSection } from "@/components/sections/RawDataSection";
import { SecurityLogSection } from "@/components/sections/SecurityLogSection";

function SectionRouter() {
  const active = useUiStore((s) => s.active);
  switch (active) {
    case "upload":
      return <UploadSection />;
    case "overview":
      return <OverviewSection />;
    case "daily":
      return <DailyProgressionSection />;
    case "streak-distribution":
      return <StreakDistributionSection />;
    case "campaign":
      return <CampaignBreakdownSection />;
    case "engagement":
      return <EngagementSection />;
    case "behaviour":
      return <BehaviourSection />;
    case "funnel":
      return <FunnelSection />;
    case "bonus":
      return <BonusSection />;
    case "errors":
      return <ErrorsSection />;
    case "raw":
      return <RawDataSection />;
    case "security":
      return <SecurityLogSection />;
    default:
      return <OverviewSection />;
  }
}

export function AppShell() {
  const unlocked = useUiStore((s) => s.unlocked);
  const init = useDataStore((s) => s.init);

  React.useEffect(() => {
    void init();
  }, [init]);

  if (!unlocked) return <PinWall />;

  return (
    <div className="min-h-dvh bg-background">
      <Sidebar />
      <div className="lg:pl-64">
        <TopBar />
        <main className="mx-auto max-w-[1400px] px-4 py-5 sm:px-6 animate-fade-in">
          <SectionRouter />
        </main>
      </div>
    </div>
  );
}
