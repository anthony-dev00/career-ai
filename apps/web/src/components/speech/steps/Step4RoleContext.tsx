"use client";

import { Briefcase } from "lucide-react";

import { ClusterCardGrid } from "@/components/wizard/ClusterCardGrid";
import { wizardTokens } from "@/components/wizard/tokens";
import {
  CAREER_CLUSTERS,
  CAREER_CLUSTER_ROLES,
} from "@/types/simulations/data";
import type { CareerCluster } from "@/types/simulations/data";

type Step4RoleContextProps = {
  selectedCluster: CareerCluster | "";
  selectedRole: string;
  onSelectCluster: (cluster: CareerCluster) => void;
  onSelectRole: (role: string) => void;
};

export function Step4RoleContext({
  selectedCluster,
  selectedRole,
  onSelectCluster,
  onSelectRole,
}: Step4RoleContextProps) {
  return (
    <div
      className={`${wizardTokens.cardBg} ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} ${wizardTokens.cardShadow} p-4`}
    >
      <div className="mb-3 flex items-center gap-2">
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-full ${wizardTokens.stepBadgeActive}`}
        >
          <Briefcase className="h-3.5 w-3.5" />
        </div>
        <div>
          <h3
            className={`text-[14px] font-bold leading-tight ${wizardTokens.textPrimary}`}
          >
            Role Context
          </h3>
          <p className={`text-[11px] ${wizardTokens.textSecondary}`}>
            Choose a career path for targeted speaking practice
          </p>
        </div>
      </div>

      <ClusterCardGrid
        clusters={CAREER_CLUSTERS}
        rolesByCluster={CAREER_CLUSTER_ROLES}
        selectedCluster={selectedCluster}
        selectedRole={selectedRole}
        onSelectCluster={onSelectCluster}
        onSelectRole={onSelectRole}
      />
    </div>
  );
}
