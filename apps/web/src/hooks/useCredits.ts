import * as React from "react";

import { useOrganizations } from "@/components/providers/organizations-provider";
import type { CreditFeature } from "@/lib/credits/types";

interface ConsumeOptions {
  feature: CreditFeature;
  organizationId?: string;
  description?: string;
}

export function useCredits() {
  const context = useOrganizations();

  const consume = React.useCallback(
    async (options: ConsumeOptions) => {
      const response = await fetch("/api/credits/consume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 429) {
          throw new Error("Token service is rate-limited. Please retry shortly.");
        }
        const error = new Error((data && (data.error || data.message)) || "Unable to use credits");
        (error as Error & { code?: string }).code = data?.error;
        throw error;
      }
      await context.refresh();
      return data as { transactionId: string | null; remaining: number };
    },
    [context],
  );

  const refund = React.useCallback(
    async (transactionId: string | null) => {
      if (!transactionId) return;
      const response = await fetch("/api/credits/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionId }),
      });
      if (!response.ok) {
        if (response.status === 429) {
          throw new Error("Token service is rate-limited. Please retry shortly.");
        }
        const payload = await response.json().catch(() => ({}));
        throw new Error(
          (payload && (payload.error || payload.message)) ||
            "Unable to refund credits",
        );
      }
      await context.refresh();
    },
    [context],
  );

  return {
    creditSummary: context.creditSummary,
    organizations: context.organizations,
    activeOrganizationId: context.activeOrganizationId,
    loading: context.loading,
    refresh: context.refresh,
    switchOrganization: context.switchOrganization,
    consume,
    refund,
  };
}
