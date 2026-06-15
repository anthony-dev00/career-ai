"use client";

import type { NewDashboardProps } from "@/lib/dashboard/new-dashboard-types";
import { WelcomeBanner } from "./welcome-banner";
import { PathwayCard } from "./pathway-card";
import { RecentActivityCard } from "./recent-activity-card";
import { WorkReadinessCard } from "./work-readiness-card";

export function NewDashboard(props: NewDashboardProps) {
  return (
    <div className="w-full px-4 py-5 md:px-6 md:py-6 xl:px-8">
      <div className="flex w-full flex-col gap-4">
        <WelcomeBanner
          userName={props.userName}
          userImage={props.userImage}
          pathway={props.pathway}
          bannerStats={props.bannerStats}
        />

        <PathwayCard pathway={props.pathway} />

        <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <RecentActivityCard activities={props.activities} />
          <WorkReadinessCard readiness={props.workReadiness} />
        </div>
      </div>
    </div>
  );
}
