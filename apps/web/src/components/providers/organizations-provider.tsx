"use client";

import * as React from "react";

type CreditUsageRow = {
  feature: string;
  _sum: { amount: number | null };
};

type IndividualCreditSummaryResponse = {
  billingModel?: "INDIVIDUAL" | undefined;
  organization: {
    id: string;
    name: string;
    tokensMonthly: number;
    tokenStartDate: string;
    tokenEndDate: string | null;
  };
  user: {
    id: string;
    name: string | null;
    email: string | null;
    status: string | null;
  };
  credits: {
    remaining: number;
    monthly: number;
    bonus: number;
    nextResetAt: string;
    usage: CreditUsageRow[];
  };
  plan: {
    id: string;
    label: string;
    description: string;
    monthlyCredits: number;
    perSeat: boolean;
  };
  membershipRole: string;
  memberPlanId: string;
  flags: {
    organizationExpired: boolean;
    userDecommissioned: boolean;
  };
};

type PooledCreditSummaryResponse = {
  billingModel: "POOLED";
  organization: {
    id: string;
    name: string;
  };
  user: {
    id: string;
    name: string | null;
    email: string | null;
    status: string | null;
  };
  usage: {
    totalRuns: number;
    featureCounts: Record<string, number>;
    periodStart: string | null;
    periodEnd: string | null;
  };
  limits: {
    poolExhausted: boolean;
    userCapReached: boolean;
    userCapCredits: number | null;
    userCapUsed: number;
  };
  flags: {
    organizationExpired: boolean;
    userDecommissioned: boolean;
  };
};

type CreditSummaryResponse = IndividualCreditSummaryResponse | PooledCreditSummaryResponse;

type OrganizationSummary = {
  id: string;
  name: string;
  membershipRole: string | null;
};

type OrganizationsMineResponse = {
  activeOrganizationId: string | null;
  organizations: Array<{
    id: string;
    name: string;
    slug: string;
    membershipRole: string;
    isActive: boolean;
  }>;
};

interface OrganizationsContextValue {
  organizations: OrganizationSummary[];
  activeOrganizationId: string | null;
  loading: boolean;
  switching: boolean;
  creditSummary: CreditSummaryResponse | null;
  refresh: () => Promise<void>;
  switchOrganization: (organizationId: string) => Promise<void>;
}

const OrganizationsContext = React.createContext<OrganizationsContextValue | undefined>(undefined);

export function OrganizationsProvider({
  children,
  initialCreditSummary,
}: {
  children: React.ReactNode;
  initialCreditSummary?: CreditSummaryResponse | null;
}) {
  const [organizations, setOrganizations] = React.useState<OrganizationSummary[]>([]);
  const [activeOrganizationId, setActiveOrganizationId] = React.useState<string | null>(
    initialCreditSummary?.organization.id ?? null,
  );
  const [creditSummary, setCreditSummary] = React.useState<CreditSummaryResponse | null>(
    initialCreditSummary ?? null,
  );
  const [loading, setLoading] = React.useState(!initialCreditSummary);
  const [switching, setSwitching] = React.useState(false);

  const loadOrganizations = React.useCallback(async () => {
    const res = await fetch("/api/organizations/mine");
    if (!res.ok) return;
    const data = (await res.json()) as OrganizationsMineResponse;
    setOrganizations(
      data.organizations.map((o) => ({
        id: o.id,
        name: o.name,
        membershipRole: o.membershipRole,
      })),
    );
    // Always sync — including to null — so a user whose active org was
    // removed server-side doesn't keep a stale id in the context.
    setActiveOrganizationId(data.activeOrganizationId);
  }, []);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [, summaryRes] = await Promise.all([
        loadOrganizations(),
        fetch("/api/credits/summary"),
      ]);
      const body = (await summaryRes.json()) as unknown;
      if (
        summaryRes.ok &&
        body &&
        typeof body === "object" &&
        "state" in body &&
        (body as { state: string }).state === "no_organization"
      ) {
        setCreditSummary(null);
        setActiveOrganizationId(null);
        return;
      }
      if (!summaryRes.ok) {
        const msg =
          body && typeof body === "object" && "error" in body
            ? String((body as { error: unknown }).error)
            : `HTTP ${summaryRes.status}`;
        throw new Error(msg);
      }
      const creditData = body as CreditSummaryResponse;
      setCreditSummary(creditData);
      setActiveOrganizationId((current) => current ?? creditData.organization.id);
    } catch {
    } finally {
      setLoading(false);
    }
  }, [loadOrganizations]);

  React.useEffect(() => {
    if (initialCreditSummary) {
      setLoading(false);
      void loadOrganizations();
      return;
    }
    void load();
  }, [load, loadOrganizations, initialCreditSummary]);

  const switchOrganization = React.useCallback(
    async (organizationId: string) => {
      if (organizationId === activeOrganizationId) return;
      setSwitching(true);
      try {
        const res = await fetch("/api/organizations/switch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ organizationId }),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          setSwitching(false);
          throw new Error(body?.error ?? "Failed to switch organization.");
        }
        setActiveOrganizationId(organizationId);
        // Full reload is the only reliable way to re-run SSR (dashboard
        // layout reads activeOrganizationId on the server) with the newly
        // issued JWT cookies. Intentionally leaving `switching` true until
        // the navigation tears this component down — clearing it here just
        // repaints a spinner that's about to be unmounted.
        window.location.href = "/dashboard";
      } catch (error) {
        setSwitching(false);
        throw error;
      }
    },
    [activeOrganizationId],
  );

  const value: OrganizationsContextValue = React.useMemo(
    () => ({
      organizations,
      activeOrganizationId,
      loading,
      switching,
      creditSummary,
      refresh: load,
      switchOrganization,
    }),
    [organizations, activeOrganizationId, loading, switching, creditSummary, load, switchOrganization],
  );

  return (
    <OrganizationsContext.Provider value={value}>{children}</OrganizationsContext.Provider>
  );
}

export function useOrganizations() {
  const context = React.useContext(OrganizationsContext);
  if (!context) {
    throw new Error("useOrganizations must be used within OrganizationsProvider");
  }
  return context;
}
