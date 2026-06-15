import { Lato } from "next/font/google";

import { getServerSession } from "@/lib/auth/server";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { UserStatus } from "@thorneai/db";
import { SignOutRedirect } from "@/components/auth/SignOutRedirect";
import { OrganizationsProvider } from "@/components/providers/organizations-provider";
import { ensurePersonalWorkspace } from "@/lib/server/organizations";
import { DashboardLayoutClient } from "@/components/dashboard/dashboard-layout-client";
import { StudentLayoutShell } from "@/components/student/StudentLayoutShell";
import { TourStatusProvider } from "@/components/tour/TourStatusProvider";
import { getSsoAccountProviderIds } from "@/lib/sso/account-provider-ids";
import type { OrganizationMemberRole } from "@thorneai/types/curriculum";

const lato = Lato({
  subsets: ["latin"],
  weight: ["300", "400", "700", "900"],
  display: "swap",
  variable: "--font-dashboard",
});

// ── Dashboard font ────────────────────────────────────────────────
// Comment one of the two lines below to swap fonts for the
// entire (dashboard) route group. Applied with !important so it
// overrides Canvas InstUI's per-component font-family.
const DASHBOARD_FONT_FAMILY = `${lato.style.fontFamily}, system-ui, sans-serif`;
// `"Comic Sans MS", "Comic Sans", cursive`;

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let session = null;
  try {
    session = await getServerSession();
  } catch (error) {
    logger.warn(
      { error: String(error) },
      "[DashboardLayout] Failed to resolve session",
    );
  }

  if (!session?.user?.id) {
    return <SignOutRedirect callbackUrl="/auth/signin" />;
  }

  const existingUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, image: true },
  });

  if (!existingUser) {
    return <SignOutRedirect callbackUrl="/auth/signin" />;
  }

  const organizationId = await ensurePersonalWorkspace({
    userId: existingUser.id,
    userName: session.user.name,
  });

  if (!organizationId) {
    return <SignOutRedirect callbackUrl="/auth/signin" />;
  }

  const userRecord = await prisma.user.findUnique({
    where: { id: existingUser.id },
    select: { id: true, activeOrganizationId: true, status: true },
  });

  if (!userRecord) {
    return <SignOutRedirect callbackUrl="/auth/signin" />;
  }

  if (userRecord.status === UserStatus.DECOMMISSIONED) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white px-6">
        <div className="max-w-md text-center">
          <p className="text-4xl">🚫</p>
          <h1 className="mt-4 text-xl font-semibold text-gray-900">
            Access Unavailable
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Your organization has disabled access to this service for your
            account. Please contact them directly for assistance.
          </p>
        </div>
      </div>
    );
  }

  // SSR contract expiry + suspension check for banners
  let contractExpired = false;
  let expiredDate: string | null = null;
  let suspended = false;

  // SSO linking status for banner / enforce gate
  let ssoEnabled = false;
  let ssoEnforceSSO = false;
  let ssoConfigs: { id: string; provider: string }[] = [];
  let ssoHasLinkedIdentity = false;

  if (userRecord.activeOrganizationId) {
    // SsoConfig must be fetched FIRST — the ``SsoIdentity`` query below
    // scopes its ``provider`` filter to the providers configured for this
    // org. Without that scoping ``ssoHasLinkedIdentity`` collapses to "user
    // has any SSO identity anywhere", which lets a user with a linked
    // identity from a previous org satisfy the enforcement gate for the
    // active org without ever linking the active org's required provider.
    // Full attack path: Org A enforces GOOGLE; user has a stale MICROSOFT
    // identity linked from Org B; user joins Org A → ``ssoEnforceSSO=true``
    // and ``ssoHasLinkedIdentity=true`` (Microsoft) → gate bypassed →
    // dashboard renders without Google linkage.
    //
    // Cost: one extra round-trip (this query is no longer in the
    // ``Promise.all`` batch). Acceptable for an SSR layout that already
    // makes several DB calls; correctness here is non-negotiable.
    const enabledSsoConfigs = await prisma.ssoConfig.findMany({
      where: {
        organizationId: userRecord.activeOrganizationId,
        enabled: true,
      },
      select: { id: true, provider: true, enforceSSO: true },
    });

    const [activeOrg, membership, userSsoIdentities, userSsoAccounts] =
      await Promise.all([
        prisma.organization.findUnique({
          where: { id: userRecord.activeOrganizationId },
          select: { billingModel: true, tokenEndDate: true, timezone: true },
        }),
        prisma.organizationMember.findUnique({
          where: {
            organizationId_userId: {
              organizationId: userRecord.activeOrganizationId,
              userId: userRecord.id,
            },
          },
          select: { suspended: true },
        }),
        // ``provider: { in: [] }`` returns zero rows — semantically correct
        // when the org has no SSO configured (there is no provider against
        // which a linkage could satisfy the gate). The enforcement gate is
        // already disabled in that branch via ``ssoEnabled === false``, so
        // the empty result here is moot in practice but keeps the predicate
        // honest rather than leaking cross-org identities through.
        prisma.ssoIdentity.findMany({
          where: {
            userId: userRecord.id,
            provider: { in: enabledSsoConfigs.map((c) => c.provider) },
          },
          select: { id: true },
        }),
        prisma.account.findMany({
          where: {
            userId: userRecord.id,
            providerId: { in: getSsoAccountProviderIds(enabledSsoConfigs) },
          },
          select: { id: true },
        }),
      ]);

    if (
      activeOrg?.billingModel === "POOLED" &&
      activeOrg.tokenEndDate &&
      activeOrg.tokenEndDate.getTime() < Date.now()
    ) {
      contractExpired = true;
      expiredDate = activeOrg.tokenEndDate.toISOString();
    }

    if (membership?.suspended) {
      suspended = true;
    }

    if (enabledSsoConfigs.length > 0) {
      ssoEnabled = true;
      ssoEnforceSSO = enabledSsoConfigs.some((c) => c.enforceSSO);
      ssoConfigs = enabledSsoConfigs.map((c) => ({
        id: c.id,
        provider: c.provider,
      }));
    }
    ssoHasLinkedIdentity =
      userSsoIdentities.length > 0 || userSsoAccounts.length > 0;
  }

  // Resolve the user's organization role server-side for the sidebar
  let sidebarRole: OrganizationMemberRole = "STUDENT";
  if (userRecord.activeOrganizationId) {
    const memberForRole = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: userRecord.activeOrganizationId,
          userId: userRecord.id,
        },
      },
      select: { role: true },
    });
    if (memberForRole) {
      sidebarRole = memberForRole.role as OrganizationMemberRole;
    }
  }

  // Server-side tour status query — only for students (D-11)
  let dashboardTourCompleted = true;
  let dashboardTourStep = 0;
  let targetCluster: string | null = null;
  let targetRole: string | null = null;
  let moduleTourStateRaw: Record<
    string,
    { completed?: boolean; currentStep?: number }
  > | null = null;
  if (sidebarRole === "STUDENT") {
    const profile = await prisma.userProfile.findUnique({
      where: { userId: userRecord.id },
      select: {
        dashboardTourCompleted: true,
        dashboardTourStep: true,
        onboardingInterests: true,
        moduleTourState: true,
      },
    });
    dashboardTourCompleted = profile?.dashboardTourCompleted ?? false;
    dashboardTourStep = profile?.dashboardTourStep ?? 0;
    if (
      profile?.moduleTourState &&
      typeof profile.moduleTourState === "object" &&
      !Array.isArray(profile.moduleTourState)
    ) {
      moduleTourStateRaw = profile.moduleTourState as Record<
        string,
        { completed?: boolean; currentStep?: number }
      >;
    }
    if (profile?.onboardingInterests && typeof profile.onboardingInterests === "object" && !Array.isArray(profile.onboardingInterests)) {
      const interests = profile.onboardingInterests as Record<string, unknown>;
      targetCluster = typeof interests.targetCluster === "string" ? interests.targetCluster : null;
      targetRole = typeof interests.targetRole === "string" ? interests.targetRole : null;
    }
  }

  return (
    <OrganizationsProvider>
      <style>{`
        .dashboard-font-scope,
        .dashboard-font-scope *:not(i):not(svg):not(.material-icons) {
          font-family: ${DASHBOARD_FONT_FAMILY} !important;
        }
      `}</style>
      <div
        className={`${lato.variable} dashboard-font-scope`}
        style={{ fontFamily: DASHBOARD_FONT_FAMILY }}
      >
        {sidebarRole === "STUDENT" ? (
          <TourStatusProvider
            moduleIds={["interview", "speech", "cv", "simulation"]}
            initialPage={{
              completed: dashboardTourCompleted,
              currentStep: dashboardTourStep,
            }}
            initialModules={Object.fromEntries(
              ["interview", "speech", "cv", "simulation"].map((id) => [
                id,
                {
                  completed: moduleTourStateRaw?.[id]?.completed ?? false,
                  currentStep: moduleTourStateRaw?.[id]?.currentStep ?? 0,
                },
              ]),
            )}
          >
            {/* DriverJsPreloader removed after merge — file no longer exists. */}
            <StudentLayoutShell
              userName={session.user.name ?? "Student"}
              userEmail={session.user.email ?? ""}
              userImage={existingUser.image}
              contractExpired={contractExpired}
              suspended={suspended}
              dashboardTourCompleted={dashboardTourCompleted}
              dashboardTourStep={dashboardTourStep}
              targetCluster={targetCluster}
              targetRole={targetRole}
            >
              {children}
            </StudentLayoutShell>
          </TourStatusProvider>
        ) : (
          <DashboardLayoutClient
            contractExpired={contractExpired}
            expiredDate={expiredDate}
            suspended={suspended}
            sidebarRole={sidebarRole}
            ssoEnabled={ssoEnabled}
            ssoEnforceSSO={ssoEnforceSSO}
            ssoConfigs={ssoConfigs}
            ssoHasLinkedIdentity={ssoHasLinkedIdentity}
            dashboardTourCompleted={dashboardTourCompleted}
            dashboardTourStep={dashboardTourStep}
            targetCluster={targetCluster}
            targetRole={targetRole}
          >
            {children}
          </DashboardLayoutClient>
        )}
      </div>
    </OrganizationsProvider>
  );
}
