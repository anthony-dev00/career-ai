"use client";

import { useMemo } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CAREER_CLUSTERS,
  CAREER_CLUSTER_ROLES,
  type CareerCluster,
} from "@/types/simulations/data";

type Props = {
  selectedCluster: CareerCluster | "";
  setSelectedCluster: (cluster: CareerCluster) => void;
  selectedRole: string;
  setSelectedRole: (role: string) => void;
  helperText: string;
};

export function Step3Role({
  selectedCluster,
  setSelectedCluster,
  selectedRole,
  setSelectedRole,
  helperText,
}: Props) {
  const roleOptions = useMemo(() => {
    if (!selectedCluster) return [];
    return CAREER_CLUSTER_ROLES[selectedCluster] ?? [];
  }, [selectedCluster]);

  return (
    <section className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <p className="mb-4 text-[13px] text-muted-foreground">{helperText}</p>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="space-y-2">
          <label
            htmlFor="interview-canvas-cluster"
            className="text-[13px] font-semibold text-foreground"
          >
            Career Cluster
          </label>
          <Select
            value={selectedCluster || undefined}
            onValueChange={(value) => setSelectedCluster(value as CareerCluster)}
          >
            <SelectTrigger
              id="interview-canvas-cluster"
              className="h-11 w-full"
            >
              <SelectValue placeholder="Select cluster" />
            </SelectTrigger>
            <SelectContent className="max-h-64">
              {CAREER_CLUSTERS.map((c) => (
                <SelectItem key={c} value={c} className="py-2.5">
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="interview-canvas-role"
            className="text-[13px] font-semibold text-foreground"
          >
            Job Role
          </label>
          <Select
            value={selectedRole}
            onValueChange={setSelectedRole}
            disabled={!selectedCluster}
          >
            <SelectTrigger id="interview-canvas-role" className="h-11 w-full">
              <SelectValue placeholder="Select role" />
            </SelectTrigger>
            <SelectContent className="max-h-64">
              {roleOptions.map((r) => (
                <SelectItem key={r} value={r} className="py-2.5">
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </section>
  );
}
