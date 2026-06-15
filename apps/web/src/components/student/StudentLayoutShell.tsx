"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import { ScreenReaderContent } from "@instructure/ui";
import { StudentInstUIProvider } from "./StudentInstUIProvider";
import { StudentSidebar, GLOBAL_NAV_WIDTH } from "./StudentSidebar";
import { curriculumClassIdFromPathname } from "@/lib/student/student-path";
import { PageTourWrapper } from "@/components/tour/PageTourWrapper";
import { TourReplayProvider } from "@/components/tour/TourReplayContext";
import { getTourGroupByStep } from "@/lib/tour/page-steps";
import AccessibilityWidget from "@/components/accessibility/AccessibilityWidget";
import { ChatwootWidget } from "@/components/support/ChatwootWidget";

// Sidebar widths: primary rail is always rendered; the 220 px course panel
// only appears when a class is open (see StudentSidebar for the rule).
const COURSE_PANEL_WIDTH = 220;
const MOBILE_BREAKPOINT = 1024;

interface StudentLayoutShellProps {
  children: React.ReactNode;
  userName: string;
  userEmail: string;
  /** Current avatar URL (from User.image). Null when the student hasn't uploaded one. */
  userImage?: string | null;
  contractExpired?: boolean;
  suspended?: boolean;
  dashboardTourCompleted?: boolean;
  dashboardTourStep?: number;
  targetCluster?: string | null;
  targetRole?: string | null;
}

export function StudentLayoutShell({
  children,
  userName,
  userEmail,
  userImage,
  contractExpired = false,
  suspended = false,
  dashboardTourCompleted = true,
  dashboardTourStep = 0,
  targetCluster = null,
  targetRole = null,
}: StudentLayoutShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const hasRedirected = useRef(false);
  const [dashboardTourActive, setDashboardTourActive] = useState(
    !dashboardTourCompleted,
  );

  const startDashboardTour = useCallback(async () => {
    // Reset backend tour state so the multi-page tour can restart fresh.
    try {
      await fetch("/api/tour/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: false }),
      });
    } catch {
      // Best-effort reset; PageTourWrapper will still attempt to start.
    }
    setDashboardTourActive(true);
  }, []);

  const handleTourCompleted = useCallback(() => {
    setDashboardTourActive(false);
  }, []);

  const handleTourDismissed = useCallback(() => {
    setDashboardTourActive(false);
  }, []);

  const tourReplayValue = useMemo(
    () => ({
      isDashboardTourActive: dashboardTourActive,
      startDashboardTour,
    }),
    [dashboardTourActive, startDashboardTour],
  );

  const [isMobile, setIsMobile] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Sidebar takes the wider footprint only when a class is open.
  const inClass = curriculumClassIdFromPathname(pathname) != null;
  const sidebarWidth = inClass ? GLOBAL_NAV_WIDTH + COURSE_PANEL_WIDTH : GLOBAL_NAV_WIDTH;

  useEffect(() => {
    function check() {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    }
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // Resume redirect: if the user is mid-tour, redirect them once on initial
  // mount to the page that matches their saved step. We only redirect once
  // (guarded by hasRedirected) so manual navigation away from the tour page
  // is not repeatedly overridden — the ResumeTourBanner on the dashboard
  // provides an explicit way to get back.
  useEffect(() => {
    if (hasRedirected.current) return;
    if (
      typeof dashboardTourStep === "number" &&
      dashboardTourStep > 0 &&
      !dashboardTourCompleted
    ) {
      const group = getTourGroupByStep(dashboardTourStep);
      if (group && pathname !== group.page) {
        hasRedirected.current = true;
        router.push(group.page);
      }
    }
  }, [dashboardTourStep, dashboardTourCompleted, pathname, router]);

  return (
    <StudentInstUIProvider>
      <div style={{ minHeight: "100vh", background: "#F5F5F5" }}>
        {/*
          Skip-to-content link (WCAG 2.4.1).
          - Hidden offscreen until keyboard-focused (Tab from the address bar).
          - Click handler is needed because the layout's `<main>` lives inside
            a `height: 100vh; overflow: hidden` shell, so the default anchor
            scroll does nothing and the *focus* never moves to the target.
          - On activate: move focus to `<main>` (programmatically focusable via
            tabindex=-1) AND scroll the main column's first scrollable
            descendant to the top, so the next Tab lands inside lesson content
            instead of looping back through the chrome.
        */}
        <a
          href="#main-content"
          style={{
            position: "absolute",
            top: -40,
            left: 8,
            zIndex: 200,
            background: "#fff",
            padding: "8px 12px",
            border: "2px solid #0770A3",
            borderRadius: 4,
            fontSize: 14,
            fontWeight: 600,
            color: "#0770A3",
            textDecoration: "none",
          }}
          onFocus={(e) => {
            e.currentTarget.style.top = "8px";
          }}
          onBlur={(e) => {
            e.currentTarget.style.top = "-40px";
          }}
          onClick={(e) => {
            e.preventDefault();
            const main = document.getElementById("main-content");
            if (!main) return;
            // Move focus so the next Tab starts inside main.
            main.focus({ preventScroll: true });
            // Scroll the first scrollable descendant (or the main element
            // itself) to the top — covers both flat pages and the lesson view
            // where the actual scroll container is nested.
            const scroller =
              main.querySelector<HTMLElement>("[data-scroll-root]") ?? main;
            scroller.scrollTo({ top: 0, behavior: "smooth" });
          }}
        >
          Skip to main content
        </a>

        {/* Banners */}
        {suspended && (
          <div
            role="alert"
            style={{
              background: "#FCE8E8",
              borderBottom: "1px solid #F5C6C6",
              padding: "8px 16px",
              textAlign: "center",
              fontSize: 13,
              color: "#B91C1C",
            }}
          >
            Your account has been suspended. Contact your administrator.
          </div>
        )}
        {contractExpired && (
          <div
            role="alert"
            style={{
              background: "#FEF3C7",
              borderBottom: "1px solid #FDE68A",
              padding: "8px 16px",
              textAlign: "center",
              fontSize: 13,
              color: "#92400E",
            }}
          >
            Your organization&apos;s access has expired. Contact your administrator.
          </div>
        )}

        {/* Mobile header */}
        {isMobile && (
          <header
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              height: 48,
              background: "#394B58",
              display: "flex",
              alignItems: "center",
              padding: "0 16px",
              gap: 12,
              zIndex: 100,
              boxShadow: "0 1px 4px rgba(0,0,0,0.2)",
            }}
          >
            <button
              onClick={() => setMobileSidebarOpen((o) => !o)}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: "4px 8px",
                color: "#fff",
                fontSize: 20,
                lineHeight: 1,
              }}
              aria-label={mobileSidebarOpen ? "Close menu" : "Open menu"}
            >
              {mobileSidebarOpen ? "✕" : "☰"}
            </button>
            <span style={{ color: "#fff", fontWeight: 700, fontSize: 15 }}>ThorneAI</span>
          </header>
        )}

        {/* Mobile sidebar overlay */}
        {isMobile && mobileSidebarOpen && (
          <>
            {/* Backdrop */}
            <div
              onClick={() => setMobileSidebarOpen(false)}
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(0,0,0,0.45)",
                zIndex: 110,
              }}
            />
            {/* Sidebar drawer */}
            <div
              style={{
                position: "fixed",
                top: 0,
                left: 0,
                bottom: 0,
                width: sidebarWidth,
                zIndex: 120,
                display: "flex",
              }}
            >
              <StudentSidebar
                userName={userName}
                userEmail={userEmail}
                userImage={userImage}
                targetCluster={targetCluster}
                targetRole={targetRole}
              />
            </div>
          </>
        )}

        <TourReplayProvider value={tourReplayValue}>
          {/* Desktop layout */}
          {!isMobile && (
            <>
              {/* Fixed sidebar */}
              <div
                style={{
                  position: "fixed",
                  top: 0,
                  left: 0,
                  bottom: 0,
                  width: sidebarWidth,
                  display: "flex",
                  zIndex: 50,
                  transition: "width 160ms ease",
                }}
              >
                <StudentSidebar
                  userName={userName}
                  userEmail={userEmail}
                  userImage={userImage}
                  targetCluster={targetCluster}
                  targetRole={targetRole}
                />
              </div>

              {/* Main content offset by sidebar.
                  `tabIndex={-1}` makes the element programmatically focusable
                  so the skip link can move focus here (it's not a natural
                  tab stop). */}
              <main
                id="main-content"
                tabIndex={-1}
                style={{
                  marginLeft: sidebarWidth,
                  minHeight: "100vh",
                  transition: "margin-left 160ms ease",
                  outline: "none",
                }}
              >
                {children}
              </main>
            </>
          )}

          {/* Mobile content (offset for fixed header) */}
          {isMobile && (
            <main
              id="main-content"
              tabIndex={-1}
              style={{ paddingTop: 48, minHeight: "100vh", outline: "none" }}
            >
              {children}
            </main>
          )}
        </TourReplayProvider>

        <ScreenReaderContent>Logged in as {userName}</ScreenReaderContent>

        <AccessibilityWidget />
        <ChatwootWidget />

        <PageTourWrapper
          enabled={dashboardTourActive}
          onCompleted={handleTourCompleted}
          onDismissed={handleTourDismissed}
        />
      </div>
    </StudentInstUIProvider>
  );
}
