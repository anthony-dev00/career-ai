import { CVAnalysisClient } from "@/components/cv/new/CVAnalysisClient";
import {
  CAREER_CLUSTERS,
  CAREER_CLUSTER_ROLES,
} from "@/types/simulations/data";

export default function CVAnalyzePage() {
  return (
    <CVAnalysisClient
      careerClusters={CAREER_CLUSTERS}
      careerClusterRoles={CAREER_CLUSTER_ROLES}
    />
  );
}
