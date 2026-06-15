"use client";

import { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { DashboardMobileHeader } from "./dashboard-mobile-header";
import { DashboardSidebar } from "./dashboard-sidebar";
import SessionProvider from "@/components/SessionProvider";
import AccessibilityWidget from "@/components/accessibility/AccessibilityWidget";
import { ChatwootWidget } from "@/components/support/ChatwootWidget";
import { ContractExpiryBanner } from "./contract-expiry-banner";
import { SuspensionBanner } from "./suspension-banner";
import { SsoLinkingBanner } from "./sso-linking-banner";
import { SsoEnforceGate } from "./sso-enforce-gate";

interface DashboardLayoutClientProps {
  children: React.ReactNode;
  contractExpired?: boolean;
  expiredDate?: string | null;
  suspended?: boolean;
  sidebarRole?: "STUDENT" | "TEACHER" | "ORG_ADMIN";
  ssoEnabled?: boolean;
  ssoEnforceSSO?: boolean;
  ssoConfigs?: { id: string; provider: string }[];
  ssoHasLinkedIdentity?: boolean;
  // Tour + onboarding-interest state. Currently only consumed by the
  // student layout shell, but the props land on this client too so the
  // server layout can pass the same payload to both branches without a
  // student/non-student type fork.
  dashboardTourCompleted?: boolean;
  dashboardTourStep?: number;
  targetCluster?: string | null;
  targetRole?: string | null;
}

export function DashboardLayoutClient({
  children,
  contractExpired,
  expiredDate,
  suspended,
  sidebarRole,
  ssoEnabled,
  ssoEnforceSSO,
  ssoConfigs,
  ssoHasLinkedIdentity,
  // Accepted but unused here — they belong to the student shell. Kept
  // in the destructure so the props don't leak into JSX spread.
  dashboardTourCompleted: _dashboardTourCompleted,
  dashboardTourStep: _dashboardTourStep,
  targetCluster: _targetCluster,
  targetRole: _targetRole,
}: DashboardLayoutClientProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    if (searchParams.get("ssoLinked") === "true") {
      toast.success("SSO account linked successfully!");
      // Remove the query param to prevent repeat toasts on refresh
      const url = new URL(window.location.href);
      url.searchParams.delete("ssoLinked");
      router.replace(url.pathname + url.search, { scroll: false });
    }
  }, [searchParams, router]);

  return (
    <>
      {/* Sticky Accessibility Widget */}
      <div
        className="sticky z-9999 float-right"
        style={{ right: "-15px", top: "1vh" }}
      >
        <div className="absolute right-2 top-0 md:right-6">
          <AccessibilityWidget />
        </div>
      </div>

      {/* Chatwoot live-chat widget. Renders nothing in the DOM tree —
          injects its own iframe bottom-left via the SDK script. */}
      <ChatwootWidget />

      <div className="flex h-screen flex-col bg-background lg:flex-row">
        {/* Mobile header — visible below lg */}
        <DashboardMobileHeader onOpenSidebar={() => setSidebarOpen(true)} />

        {/* Sidebar — inline on desktop, Sheet drawer on mobile */}
        <DashboardSidebar
          mobileOpen={sidebarOpen}
          onMobileOpenChange={setSidebarOpen}
          initialRole={sidebarRole}
        />

        {/* Main content */}
        <main className="flex-1 overflow-auto">
          {suspended && <SuspensionBanner />}
          {contractExpired && expiredDate && (
            <ContractExpiryBanner expiredDate={expiredDate} />
          )}
          {ssoEnabled && !ssoHasLinkedIdentity && (
            <SsoLinkingBanner
              ssoEnabled={ssoEnabled}
              enforceSSO={ssoEnforceSSO ?? false}
              hasLinkedIdentity={ssoHasLinkedIdentity ?? false}
              configs={ssoConfigs ?? []}
            />
          )}
          <SessionProvider>
            {ssoEnforceSSO && !ssoHasLinkedIdentity ? (
              <SsoEnforceGate configs={ssoConfigs ?? []} />
            ) : (
              children
            )}
          </SessionProvider>
        </main>
      </div>
    </>
  );
}
