import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import {
  BadgeCheck,
  ChevronLeft,
  FileText,
  Sparkles,
  X,
  PanelLeftOpen,
  PanelLeftClose,
} from "lucide-react";

/* ─── Sidebar collapse state lifted to a context so the top bar can render
       its own "Open the reference description" CTA. ─── */

type SimulationSidebarState = {
  isCollapsed: boolean;
  setCollapsed: (value: boolean) => void;
};

const SimulationSidebarContext = createContext<SimulationSidebarState | null>(
  null,
);

export function SimulationSidebarStateProvider({
  children,
  initiallyCollapsed = true,
}: {
  children: ReactNode;
  initiallyCollapsed?: boolean;
}) {
  const [isCollapsed, setIsCollapsed] = useState(initiallyCollapsed);
  const value = useMemo(
    () => ({ isCollapsed, setCollapsed: setIsCollapsed }),
    [isCollapsed],
  );
  return (
    <SimulationSidebarContext.Provider value={value}>
      {children}
    </SimulationSidebarContext.Provider>
  );
}

export function useSimulationSidebar(): SimulationSidebarState {
  const ctx = useContext(SimulationSidebarContext);
  if (!ctx) {
    // Fall back to a no-op so the sidebar still works if used outside the
    // provider (e.g., in a Storybook).
    return { isCollapsed: true, setCollapsed: () => undefined };
  }
  return ctx;
}

import { cn } from "@/lib/utils";
import {
  useSimulation,
  type SimulationConnectionStatus,
} from "@/components/simulation/state/SimulationProvider";
import { sceneFallbackLabel } from "@/components/simulation/scene/SceneRenderer";
import {
  deriveTaskFlowMeta,
  sceneHasContent,
  type TaskFlowStatus,
} from "@/components/simulation/shared/scene-helpers";
import { getSceneTypeIcon } from "@/components/simulation/shared/SceneTypeBadge";
import { TaskStatusPill } from "@/components/simulation/shared/TaskStatusPill";
import { Pill } from "@instructure/ui";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PHASE_LABEL: Record<string, string> = {
  idle: "Queued",
  session: "Planning",
  tasks: "Drafting tasks",
  scenes: "Filling scenes",
  completed: "Ready",
  paused: "Paused",
  error: "Needs attention",
};

// ---------------------------------------------------------------------------
// Main Sidebar
// ---------------------------------------------------------------------------

type SimulationSidebarVariant = "desktop" | "mobile";

export function SimulationSidebar({
  onToggle,
  onNavigate,
  variant = "desktop",
}: {
  onToggle?: () => void;
  onNavigate?: () => void;
  variant?: SimulationSidebarVariant;
}) {
  const { state, connectionStatus, scoring, basePath } = useSimulation();
  const pathname = usePathname();
  const params = useParams<{
    id: string;
    taskId?: string;
    sceneId?: string;
  }>();

  const currentTaskId = normaliseParam(params.taskId);
  const currentSceneId = normaliseParam(params.sceneId);

  const phase = state.status.phase;
  const phaseLabel = PHASE_LABEL[phase] ?? phase;
  const simulationName =
    state.session.name ?? state.session.role ?? "Simulation";
  const isMobile = variant === "mobile";
  // Collapse state lives in the context so the top bar can render an
  // "Open the reference description" CTA in sync with the sidebar.
  const { isCollapsed: ctxCollapsed, setCollapsed } = useSimulationSidebar();
  // Mobile variant is always "open" (it's a Tray). Desktop reads from context.
  const isCollapsed = !isMobile && ctxCollapsed;
  const setIsCollapsed = (v: boolean) => setCollapsed(v);
  const effectiveOnToggle = isMobile ? onToggle : undefined;

  return (
    <aside
      className={cn(
        "relative z-30 flex h-full min-h-0 shrink-0 flex-col overflow-visible transition-all duration-300 ease-in-out",
        isMobile
          ? "w-full rounded-3xl border border-border bg-card shadow-2xl overflow-hidden"
          : isCollapsed
            ? "hidden w-14 border-r border-border/70 bg-card/95 lg:flex"
            : "hidden w-[20vw] min-w-[16rem] max-w-[22rem] border-r border-border/70 bg-card/95 lg:flex",
      )}
    >
      {/* Toggle Button (Desktop Only) */}
      {!isMobile && (
        <button
          type="button"
          onClick={() => setIsCollapsed(!isCollapsed)}
          aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            "absolute -right-4 top-7 z-40 flex items-center justify-center",
            "h-8 w-8 rounded-full",
            "border border-slate-200 bg-white shadow-md",
            "text-slate-500 transition-all",
            "hover:bg-[#eef2ff] hover:text-[#335DD3] hover:border-[#c9cff8] hover:shadow-lg",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#335DD3]/40 focus-visible:ring-offset-2",
          )}
        >
          {isCollapsed ? (
            <PanelLeftOpen className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      )}

      {/* Header */}
      <SidebarHeader
        simulationName={simulationName}
        phaseLabel={phaseLabel}
        connectionStatus={connectionStatus}
        onToggle={effectiveOnToggle}
        variant={variant}
        isCollapsed={isCollapsed}
      />

      {/* Scrollable nav */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <nav className="px-3 py-4">
          <div className="space-y-4">
            {state.tasks.length === 0 ? (
              <SidebarPlaceholder />
            ) : (
              state.tasks.map((task, index) => {
                const taskHref = `${basePath}/${task.id}`;
                const isTaskActive = currentTaskId === task.id;
                const hasScenes = task.scenes.length > 0;
                const taskMeta = deriveTaskFlowMeta(task);
                const priorTasksDrafted = state.tasks
                  .slice(0, index)
                  .every((prior) =>
                    prior.scenes.every((scene) => sceneHasContent(scene)),
                  );
                const taskLocked = !priorTasksDrafted;
                const taskDescription =
                  taskMeta.totalScenes === 0 || taskMeta.readyScenes === 0
                    ? "Scenes are drafting."
                    : `${taskMeta.completedScenes}/${taskMeta.totalScenes} scenes completed`;
                return (
                  <div key={task.id} className="space-y-2">
                    <SidebarLink
                      href={taskHref}
                      label={task.name ?? `Task ${index + 1}`}
                      icon={BadgeCheck}
                      status={taskMeta.status}
                      description={taskDescription}
                      active={
                        isTaskActive && !currentSceneId && pathname === taskHref
                      }
                      disabled={taskLocked}
                      onNavigate={onNavigate}
                      isCollapsed={isCollapsed}
                    />
                    <SidebarSceneList
                      taskHref={taskHref}
                      scenes={task.scenes}
                      hasScenes={hasScenes}
                      currentSceneId={currentSceneId}
                      taskLocked={taskLocked}
                      scoring={scoring.scenes}
                      onNavigate={onNavigate}
                      isCollapsed={isCollapsed}
                    />
                  </div>
                );
              })
            )}
          </div>
        </nav>
      </div>
    </aside>
  );
}

// ---------------------------------------------------------------------------
// Sidebar Header
// ---------------------------------------------------------------------------

function SidebarHeader({
  simulationName,
  phaseLabel,
  connectionStatus,
  onToggle,
  variant,
  isCollapsed,
}: {
  simulationName: string;
  phaseLabel: string;
  connectionStatus: SimulationConnectionStatus;
  onToggle?: () => void;
  variant: SimulationSidebarVariant;
  isCollapsed?: boolean;
}) {
  const isMobile = variant === "mobile";
  const ToggleIcon = isMobile ? X : ChevronLeft;
  const toggleLabel = isMobile ? "Close flow" : "Hide flow";

  if (isCollapsed) {
    return (
      <div className="relative border-b border-border/80 px-2 py-3 flex flex-col items-center justify-center">
        <div
          className="flex flex-col items-center gap-2"
          title={simulationName}
        >
          <Sparkles className="size-5 text-primary" />
        </div>
      </div>
    );
  }

  return (
    <div className="relative border-b border-border/80 px-4 py-4 min-h-[110px]">
      {onToggle ? (
        <button
          type="button"
          onClick={onToggle}
          className={cn(
            "absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full border border-border bg-card shadow-md hover:bg-accent",
            isMobile ? "size-8" : "size-6",
          )}
          aria-label={toggleLabel}
          title={toggleLabel}
        >
          <ToggleIcon className={cn(isMobile ? "size-4" : "size-3")} />
        </button>
      ) : null}
      <h2 className="mt-2 line-clamp-2 text-lg font-semibold text-foreground">
        {simulationName}
      </h2>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
        <Pill color="primary">
          {phaseLabel}
        </Pill>
        <ConnectionBadge status={connectionStatus} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sidebar Task Link
// ---------------------------------------------------------------------------

function SidebarLink({
  href,
  label,
  icon: Icon,
  active,
  status,
  description,
  disabled,
  onNavigate,
  isCollapsed,
}: {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  active?: boolean;
  status: TaskFlowStatus;
  description?: string;
  disabled?: boolean;
  onNavigate?: () => void;
  isCollapsed?: boolean;
}) {
  if (isCollapsed) {
    const title = `${label}${description ? ` - ${description}` : ""}`;
    const content = (
      <div className="flex justify-center items-center h-full w-full">
        <Icon
          className={cn(
            "size-5 transition",
            active
              ? "text-primary-foreground"
              : disabled
                ? "text-muted-foreground/40"
                : "text-muted-foreground group-hover:text-primary",
          )}
        />
      </div>
    );

    if (disabled) {
      return (
        <div
          title={title}
          className="group flex h-11 w-11 mx-auto items-center justify-center rounded-full border border-dashed border-border bg-muted/50"
          aria-disabled="true"
        >
          {content}
        </div>
      );
    }

    return (
      <Link
        href={href}
        title={title}
        onClick={onNavigate}
        className={cn(
          "group flex h-11 w-11 mx-auto items-center justify-center rounded-full border border-transparent transition",
          "hover:border-border hover:bg-secondary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
          active &&
            "border-primary bg-primary shadow-sm hover:border-[#18388f] hover:bg-[#18388f]",
        )}
      >
        {content}
      </Link>
    );
  }

  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon
            className={cn(
              "size-4 transition",
              active
                ? "text-primary-foreground"
                : disabled
                  ? "text-muted-foreground/50"
                  : "text-muted-foreground group-hover:text-primary",
            )}
          />
          <span className="text-sm font-medium">{label}</span>
        </div>
        <TaskStatusPill status={status} />
      </div>
      {description ? (
        <p
          className={cn(
            "mt-2 text-xs",
            disabled ? "text-muted-foreground/50" : "text-muted-foreground",
          )}
        >
          {description}
        </p>
      ) : null}
    </>
  );

  if (disabled) {
    return (
      <div
        className="group block rounded-xl border border-dashed border-border bg-muted/50 px-3 py-3 text-sm text-muted-foreground"
        aria-disabled="true"
      >
        {content}
      </div>
    );
  }

  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={cn(
        "group block rounded-xl border border-transparent px-3 py-3 text-sm transition",
        "hover:border-border hover:bg-secondary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        active &&
          "border-primary bg-primary text-primary-foreground shadow-sm hover:border-[#18388f] hover:bg-[#18388f] hover:text-white",
      )}
    >
      {content}
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Scene Links List
// ---------------------------------------------------------------------------

function SidebarSceneList({
  taskHref,
  scenes,
  hasScenes,
  currentSceneId,
  taskLocked,
  scoring,
  onNavigate,
  isCollapsed,
}: {
  taskHref: string;
  scenes: Array<{ id: string; title?: string | null; type?: string | null }>;
  hasScenes: boolean;
  currentSceneId?: string;
  taskLocked: boolean;
  scoring: Record<string, { score?: number } | undefined>;
  onNavigate?: () => void;
  isCollapsed?: boolean;
}) {
  if (isCollapsed) {
    if (!hasScenes) {
      return (
        <div className="mx-auto mt-1 flex w-11 items-center justify-center">
          <div
            className="h-8 w-8 rounded-md border border-dashed border-border bg-muted/30"
            title="Scenes are on the way."
          />
        </div>
      );
    }

    return (
      <div className="mx-auto mt-1 flex w-11 flex-col items-center gap-1">
        {scenes.map((scene) => {
          const sceneHref = `${taskHref}/${scene.id}`;
          const isReady = sceneHasContent(scene as never);
          const isSceneActive = currentSceneId === scene.id;
          const sceneScore = scoring[scene.id];
          const SceneIcon = getSceneTypeIcon(scene.type ?? "");
          return (
            <SidebarSceneLink
              key={scene.id}
              href={sceneHref}
              label={scene.title ?? sceneFallbackLabel(scene as never)}
              type={scene.type}
              icon={SceneIcon}
              active={isSceneActive}
              disabled={taskLocked || !isReady}
              score={sceneScore?.score}
              onNavigate={onNavigate}
              isCollapsed
            />
          );
        })}
      </div>
    );
  }

  if (!hasScenes) {
    return (
      <div className="ml-4 border-l border-border pl-2">
        <div className="flex items-center gap-2 rounded-lg border border-dashed border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          <div className="size-3 rounded-full animate-pulse bg-[#E1E5E8]" />
          Scenes are on the way.
        </div>
      </div>
    );
  }

  return (
    <div className="ml-4 space-y-1 border-l border-border pl-2">
      {scenes.map((scene) => {
        const sceneHref = `${taskHref}/${scene.id}`;
        const isReady = sceneHasContent(scene as never);
        const isSceneActive = currentSceneId === scene.id;
        const sceneScore = scoring[scene.id];
        const SceneIcon = getSceneTypeIcon(scene.type ?? "");
        return (
          <SidebarSceneLink
            key={scene.id}
            href={sceneHref}
            label={scene.title ?? sceneFallbackLabel(scene as never)}
            type={scene.type}
            icon={SceneIcon}
            active={isSceneActive}
            disabled={taskLocked || !isReady}
            score={sceneScore?.score}
            onNavigate={onNavigate}
          />
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Individual Scene Link
// ---------------------------------------------------------------------------

function SidebarSceneLink({
  href,
  label,
  type,
  icon: Icon,
  active,
  disabled,
  score,
  onNavigate,
  isCollapsed,
}: {
  href: string;
  label: string;
  type?: string | null;
  icon: ComponentType<{ className?: string }>;
  active?: boolean;
  disabled?: boolean;
  score?: number;
  onNavigate?: () => void;
  isCollapsed?: boolean;
}) {
  if (isCollapsed) {
    const title = `${label}${type ? ` (${type})` : ""}${typeof score === "number" ? ` - Score ${Math.round(score)}` : ""}`;
    if (disabled) {
      return (
        <div
          title={title}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-dashed border-border bg-muted/30"
          aria-disabled="true"
        >
          <Icon className="size-3.5 text-muted-foreground/45" />
        </div>
      );
    }

    return (
      <Link
        href={href}
        title={title}
        onClick={onNavigate}
        className={cn(
          "flex h-8 w-8 items-center justify-center rounded-md transition",
          "hover:bg-secondary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
          active
            ? "bg-primary text-primary-foreground shadow-sm hover:bg-[#18388f]"
            : "text-muted-foreground hover:text-primary",
        )}
      >
        <Icon className="size-3.5" />
      </Link>
    );
  }

  if (disabled) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-dashed border-border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
        <div className="flex items-center gap-2">
          <FileText className="size-4 text-muted-foreground/50" />
          <div className="flex flex-col">
            <span className="font-medium">{label}</span>
            {type ? (
              <span className="text-[10px] uppercase tracking-[0.35em] text-muted-foreground/60">
                {type}
              </span>
            ) : null}
          </div>
        </div>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground/50">
          Drafting
        </span>
      </div>
    );
  }

  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={cn(
        "group flex items-center justify-between rounded-lg px-3 py-2 text-sm transition",
        "hover:bg-secondary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        active &&
          "bg-primary text-primary-foreground shadow-sm hover:bg-[#18388f] hover:text-white",
      )}
    >
      <div className="flex items-center gap-2">
        <Icon
          className={cn(
            "size-4 transition",
            active
              ? "text-primary-foreground"
              : "text-muted-foreground group-hover:text-primary",
          )}
        />
        <div className="flex flex-col leading-tight">
          <span className="font-medium">{label}</span>
          {type ? (
            <span
              className={cn(
                "text-[10px] uppercase tracking-[0.35em]",
                active
                  ? "text-primary-foreground/70 group-hover:text-white/80"
                  : "text-muted-foreground",
              )}
            >
              {type}
            </span>
          ) : null}
          {typeof score === "number" ? (
            <span
              className={cn(
                "text-[10px] uppercase tracking-[0.35em]",
                active ? "text-white/85" : "text-emerald-500",
              )}
            >
              Score {Math.round(score)}
            </span>
          ) : null}
        </div>
      </div>
      {active ? (
        <span
          className={cn(
            "text-[10px] font-semibold uppercase tracking-wide",
            "text-primary-foreground",
          )}
        >
          Live
        </span>
      ) : null}
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Placeholder & Connection Badge
// ---------------------------------------------------------------------------

function SidebarPlaceholder() {
  return (
    <div className="space-y-3 rounded-xl border border-dashed border-border bg-muted/50 px-3 py-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <div className="size-1 rounded-full animate-pulse bg-[#E1E5E8]" />
        Generating...
      </div>
      <div className="space-y-2">
        <div className="h-3 w-5 rounded animate-pulse bg-[#E1E5E8]" />
        <div className="h-3 w-4 rounded animate-pulse bg-[#E1E5E8]" />
      </div>
    </div>
  );
}

const CONNECTION_TONE: Record<SimulationConnectionStatus, string> = {
  connecting: "text-blue-600",
  open: "text-emerald-600",
  error: "text-destructive",
  closed: "text-muted-foreground",
};

function ConnectionBadge({ status }: { status: SimulationConnectionStatus }) {
  const tone = CONNECTION_TONE[status];
  const label = {
    connecting: "Connecting",
    open: "Live",
    error: "Retrying",
    closed: "Paused",
  }[status];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide",
        tone,
      )}
    >
      <span className="size-2 rounded-full bg-current" />
      {label}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function normaliseParam(
  value: string | string[] | undefined,
): string | undefined {
  if (!value) return undefined;
  return Array.isArray(value) ? value[0] : value;
}
