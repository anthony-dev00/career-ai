"use client";

/**
 * Simulation shell.
 *
 * One unified layout (no separate legacy-results branch). Composes:
 *   - sidebar (desktop) / Tray (mobile) — task + scene navigation
 *   - top breadcrumb — InstUI Breadcrumb
 *   - shift timer — elapsed since session creation
 *   - curriculum return-to-lesson banner — when launched from a lesson
 *
 * Replaces the previous dual-layout split that diverged
 * sidebar+gradient chrome for /results vs sidebar+plain chrome for
 * everywhere else.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { ArrowLeft, Menu } from "lucide-react";
import { Breadcrumb, Button, Tray } from "@instructure/ui";
import {
  SimulationProvider,
  useSimulation,
} from "@/components/simulation/state/SimulationProvider";
import { sceneFallbackLabel } from "@/components/simulation/scene/SceneRenderer";
import {
  SimulationSidebar,
  SimulationSidebarStateProvider,
} from "@/components/simulation/layout/SimulationSidebar";
import { SimulationAutoNavigator } from "@/components/simulation/state/SimulationAutoNavigator";
import { SimulationInstUIProvider } from "@/components/simulation/SimulationInstUIProvider";
import type { SimulationGenerationState } from "@/types/simulations/session";
import { useToolSessionWrite } from "@/hooks/useToolSessionWrite";

export function SimulationLayoutShell({
  initialState,
  children,
  ownerId,
  mode,
  basePath,
  resultsPath,
}: {
  initialState: SimulationGenerationState;
  children: ReactNode;
  ownerId: string;
  mode?: "interactive" | "readonly";
  basePath?: string;
  resultsPath?: string;
}) {
  return (
    <SimulationInstUIProvider>
      <SimulationProvider
        initialState={initialState}
        ownerId={ownerId}
        mode={mode}
        basePath={basePath}
        resultsPath={resultsPath}
      >
        <SimulationSidebarStateProvider initiallyCollapsed>
          <SimulationAutoNavigator />
          <SimulationLayoutContent>{children}</SimulationLayoutContent>
        </SimulationSidebarStateProvider>
      </SimulationProvider>
    </SimulationInstUIProvider>
  );
}

function SimulationLayoutContent({ children }: { children: ReactNode }) {
  const { state } = useSimulation();
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
  const simulationId = params.id as string;
  const writeToolSession = useToolSessionWrite();
  const launchedRef = useRef(false);
  const [mobileFlowOpen, setMobileFlowOpen] = useState(false);

  const [curriculumReturnTo, setCurriculumReturnTo] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (!simulationId) return;
    try {
      const raw = sessionStorage.getItem(`curriculum:${simulationId}`);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        curriculumClassId?: string;
        curriculumLessonId?: string;
        returnTo?: string;
      };
      if (parsed.curriculumClassId && parsed.curriculumLessonId) {
        setCurriculumReturnTo(
          parsed.returnTo ??
            `/curriculum/classes/${parsed.curriculumClassId}/lessons/${parsed.curriculumLessonId}`,
        );
        if (!launchedRef.current) {
          launchedRef.current = true;
          void writeToolSession(
            parsed.curriculumClassId,
            parsed.curriculumLessonId,
            {
              toolType: "WORK_SIMULATION",
              sessionId: simulationId,
              status: "LAUNCHED",
            },
          );
        }
      }
    } catch {
      sessionStorage.removeItem(`curriculum:${simulationId}`);
    }
  }, [simulationId, writeToolSession]);

  const closeMobileFlow = useCallback(() => {
    setMobileFlowOpen(false);
  }, []);

  useEffect(() => {
    setMobileFlowOpen(false);
  }, [pathname]);

  const sessionTitle = state.session.name ?? state.session.role ?? "Simulation";

  return (
    // h-dvh + overflow-hidden owns the viewport for the whole simulation
    // experience. Parent layouts (Student + Dashboard) use `minHeight: 100vh`
    // which lets pages exceed the viewport — Sim needs the opposite, a
    // hard ceiling so the sidebar + scene + sticky chrome can each scroll
    // independently inside it.
    <div className="relative flex h-dvh w-full overflow-hidden bg-background">
      <SimulationSidebar variant="desktop" />
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile-only top strip — just the Flow toggle so phones can
            reach the task nav. Desktop is intentionally bare: the left
            sidebar exposes its own edge-tab, the breadcrumb owns
            navigation context, and the SceneDetailView header owns
            scene chrome. Killing the session-title + reference toggle
            row reclaims that vertical space for the actual scene. */}
        <div className="flex items-center gap-3 border-b border-border/60 bg-background/85 px-3 py-2 backdrop-blur lg:hidden">
          <Button
            size="small"
            color="secondary"
            onClick={() => setMobileFlowOpen(true)}
            renderIcon={<Menu className="size-4" aria-hidden />}
            withBackground={false}
          >
            Flow
          </Button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-foreground">
              {sessionTitle}
            </p>
          </div>
        </div>

        {/* InstUI breadcrumb replaces the bespoke chevron strip */}
        <SimulationBreadcrumb />

        {curriculumReturnTo && (
          <div className="border-b border-border/40 px-3 py-1.5">
            <Button
              size="small"
              color="secondary"
              renderIcon={<ArrowLeft className="size-3" aria-hidden />}
              onClick={() => router.push(curriculumReturnTo)}
            >
              Return to Lesson
            </Button>
          </div>
        )}

        {/* Children area — flex-col stacks scene children vertically AND
            lets them fill the full available width. The previous `flex`
            (row, shrink-wrap) left children clinging to the left gutter
            with empty space on the right. */}
        <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
          {children}
        </div>
      </div>

      {/* Mobile flow Tray (InstUI) — opened from the top-bar Flow button */}
      <Tray
        label="Simulation flow"
        open={mobileFlowOpen}
        onDismiss={closeMobileFlow}
        placement="start"
        size="medium"
        shouldCloseOnDocumentClick
        shouldContainFocus
        shouldReturnFocus
      >
        <div className="flex h-full flex-col">
          <SimulationSidebar
            onToggle={closeMobileFlow}
            onNavigate={closeMobileFlow}
            variant="mobile"
          />
        </div>
      </Tray>
    </div>
  );
}

function SimulationBreadcrumb() {
  const { state, basePath } = useSimulation();
  const params = useParams<{ taskId?: string; sceneId?: string }>();

  const taskId = normaliseParam(params.taskId);
  const sceneId = normaliseParam(params.sceneId);

  const task = state.tasks.find((item) => item.id === taskId);
  const scene = task?.scenes.find((item) => item.id === sceneId);

  const simulationLabel = (
    state.session.name ??
    state.session.role ??
    "Simulation"
  ).trim();
  const taskLabel = task?.name?.trim() || "Task";
  const sceneLabel =
    scene?.title?.trim() ||
    (scene ? sceneFallbackLabel(scene) : "Scene");

  // InstUI Breadcrumb walks children via React.Children.map and dereferences
  // .props on each entry. Falsy children blow it up, so build the link array
  // explicitly and only render the ones we want.
  const crumbs: ReactNode[] = [
    <Breadcrumb.Link key="sim" href={basePath}>
      {simulationLabel}
    </Breadcrumb.Link>,
  ];
  if (taskId) {
    crumbs.push(
      <Breadcrumb.Link key="task" href={`${basePath}/${taskId}`}>
        {taskLabel}
      </Breadcrumb.Link>,
    );
  }
  if (taskId && sceneId) {
    crumbs.push(<Breadcrumb.Link key="scene">{sceneLabel}</Breadcrumb.Link>);
  }
  return (
    <div className="border-b border-border/60 bg-background/80 px-3 py-2 backdrop-blur">
      <Breadcrumb label="Simulation navigation" size="small">
        {crumbs}
      </Breadcrumb>
    </div>
  );
}

function normaliseParam(
  value: string | string[] | undefined,
): string | undefined {
  if (!value) return undefined;
  return Array.isArray(value) ? value[0] : value;
}
