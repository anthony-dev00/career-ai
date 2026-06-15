"use client";

import { View } from "@instructure/ui";
import { ClusterCardGrid } from "@/components/wizard";
import type { CareerCluster } from "@/types/simulations/data";

type Props = {
  careerClusters: readonly CareerCluster[];
  careerClusterRoles: Record<CareerCluster, readonly string[]>;
  careerArea: CareerCluster | "";
  setCareerArea: (area: CareerCluster) => void;
  targetRole: string;
  setTargetRole: (role: string) => void;
};

export function Step2TargetRole({
  careerClusters,
  careerClusterRoles,
  careerArea,
  setCareerArea,
  targetRole,
  setTargetRole,
}: Props) {
  return (
    <View
      as="div"
      background="primary"
      borderRadius="medium"
      borderWidth="small"
      borderColor="primary"
      padding="small"
    >
      <ClusterCardGrid
        clusters={careerClusters}
        rolesByCluster={careerClusterRoles}
        selectedCluster={careerArea}
        selectedRole={targetRole}
        onSelectCluster={setCareerArea}
        onSelectRole={setTargetRole}
      />
    </View>
  );
}
