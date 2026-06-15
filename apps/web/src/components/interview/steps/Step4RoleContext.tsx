"use client";

import { Briefcase } from "lucide-react";

import {
  ClusterCardGrid,
} from "@/components/wizard/ClusterCardGrid";
import {
  CAREER_CLUSTERS,
  CAREER_CLUSTER_ROLES,
  type CareerCluster,
} from "@/types/simulations/data";
import { wizardTokens } from "@/components/wizard/tokens";

type Props = {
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
}: Props) {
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
            Choose your career path for targeted interview questions
          </p>
        </div>
      </div>

      <ClusterCardGrid
        clusters={CAREER_CLUSTERS}
        rolesByCluster={CAREER_CLUSTER_ROLES}
        selectedCluster={selectedCluster}
        selectedRole={selectedRole}
        onSelectCluster={(cluster) => {
          onSelectCluster(cluster);
          onSelectRole("");
        }}
        onSelectRole={onSelectRole}
      />
    </div>
  );
}
