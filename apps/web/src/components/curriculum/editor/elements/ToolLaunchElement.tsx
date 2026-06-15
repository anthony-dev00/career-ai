"use client";

import Link from "next/link";
import {
  type PlateElementProps,
  PlateElement,
  useEditorReadOnly,
  useEditorRef,
} from "platejs/react";
import { CheckCircle, ExternalLink, Rocket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCurriculumLessonViewer } from "@/components/curriculum/editor/curriculum-lesson-viewer-context";
import { useOptionalLessonWorkspace } from "@/components/providers/lesson-workspace-provider";
import { cn } from "@/lib/utils";
import { TOOL_ICONS, TOOL_NAMES } from "./constants";
import { readToolFields } from "./utils";
import { DeleteBlockButton } from "./DeleteBlockButton";

const TOOL_OPTIONS = Object.entries(TOOL_NAMES);

export function ToolLaunchElement(props: PlateElementProps) {
  const viewer = useCurriculumLessonViewer();
  const workspaceApi = useOptionalLessonWorkspace();
  const editor = useEditorRef();
  const { element } = props;
  const { toolType, label } = readToolFields(element);
  const toolName = TOOL_NAMES[toolType] ?? toolType.replace(/_/g, " ");
  const buttonLabel = label ?? `Launch ${toolName}`;
  const ToolIcon = TOOL_ICONS[toolType] ?? Rocket;

  // Editor mode: viewer is null when rendered inside CurriculumEditor (not LessonViewClient).
  // The consolidated viewer also mounts without a viewer context but
  // is read-only — gate the inspector on `useEditorReadOnly()` so
  // destructive controls only appear when the editor accepts edits.
  const readOnly = useEditorReadOnly();
  const isEditorMode = viewer === null && !workspaceApi;
  const showInspector = isEditorMode && !readOnly;

  const canvasStudentChrome =
    viewer != null &&
    !viewer.isTeacher &&
    viewer.isStudentPreview !== true;

  const updateField = (field: string, value: unknown) => {
    const path = editor.api.findPath(element);
    if (path) {
      editor.tf.setNodes({ [field]: value } as Record<string, unknown>, { at: path });
    }
  };

  const href =
    viewer?.resolveToolLaunchUrl(toolType) ?? "";

  const sessionMatchesLessonTool =
    viewer?.toolActivityConfig?.toolType === toolType;

  const showCompletedBadge =
    sessionMatchesLessonTool &&
    viewer?.toolSession?.status === "COMPLETED";

  const isStudent = href.length > 0 && viewer && !viewer.isTeacher;
  const isStaffWithTool = href.length > 0 && viewer?.isTeacher;
  const isMappedPlatformTool = toolType !== "NONE" && Boolean(TOOL_ICONS[toolType]);

  return (
    <PlateElement
      as="div"
      className={cn(
        "my-5 rounded-xl border p-4 sm:p-5 sm:my-7",
        canvasStudentChrome
          ? "border-[#BFDBFE] bg-gradient-to-b from-[#EFF6FF] via-white to-white shadow-[0_2px_10px_rgba(0,86,210,0.08)]"
          : "border-primary/20 bg-primary/5",
      )}
      {...props}
    >
      {/* Editable properties bar (editor mode only). See ActivityStep
       *  for why we stop every event from reaching Slate — same fix
       *  for the "Cannot resolve a Slate point" runtime error when
       *  typing into the embedded form inputs. */}
      {showInspector && (
        <div
          className="flex flex-wrap items-center gap-3 border-b border-dashed border-primary/20 px-4 py-2.5 mb-3"
          contentEditable={false}
          onMouseDown={(e) => e.stopPropagation()}
          onMouseDownCapture={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          onKeyDownCapture={(e) => e.stopPropagation()}
          onBeforeInput={(e) => e.stopPropagation()}
          onInput={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-1.5">
            <label className="text-[10px] font-medium text-muted-foreground uppercase">Tool</label>
            <Select
              value={toolType}
              onValueChange={(v) => updateField("toolType", v)}
            >
              <SelectTrigger className="h-7 w-44 text-xs">
                <SelectValue placeholder="Select tool" />
              </SelectTrigger>
              <SelectContent>
                {TOOL_OPTIONS.map(([key, name]) => (
                  <SelectItem key={key} value={key}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5">
            <label className="text-[10px] font-medium text-muted-foreground uppercase">Label</label>
            <Input
              value={label ?? ""}
              onChange={(e) => updateField("label", e.target.value || undefined)}
              className="h-7 w-48 text-xs px-1.5"
              placeholder="Button label"
            />
          </div>
          <DeleteBlockButton editor={editor} element={element} label="tool launch" />
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-5">
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg sm:h-12 sm:w-12",
            canvasStudentChrome ? "bg-[#0056D2]/10 ring-1 ring-[#0056D2]/15" : "bg-primary/10",
          )}
        >
          <ToolIcon
            className={cn("h-5 w-5 sm:h-6 sm:w-6", canvasStudentChrome ? "text-[#0056D2]" : "text-primary")}
            aria-hidden
          />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "text-sm font-semibold text-foreground sm:text-base",
                canvasStudentChrome && "text-[#0f172a]",
              )}
            >
              {toolName}
            </span>
            {showCompletedBadge ? (
              <Badge variant="success" className="gap-1 text-[10px] font-normal">
                <CheckCircle className="h-3 w-3" aria-hidden />
                Completed
              </Badge>
            ) : null}
          </div>
          <div
            className={cn(
              "text-sm leading-relaxed text-foreground [&_p]:mb-2 [&_p:last-child]:mb-0",
              canvasStudentChrome && "text-[1.02rem] leading-8 sm:text-[1.05rem]",
            )}
          >
            {props.children}
          </div>
          {!isEditorMode && (
            <>
              {isStudent ? (
                <Button size="sm" className="mt-1 gap-2 w-fit" asChild>
                  <Link
                    href={href}
                    className="!text-primary-foreground no-underline hover:!text-primary-foreground"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                    {buttonLabel}
                  </Link>
                </Button>
              ) : isStaffWithTool ? (
                <Button size="sm" variant="outline" className="mt-1 gap-2 w-fit" asChild>
                  <Link
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                    Preview {toolName}
                  </Link>
                </Button>
              ) : href || isMappedPlatformTool ? (
                <Button size="sm" className="mt-1 gap-2 w-fit" disabled>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  {buttonLabel}
                </Button>
              ) : (
                <div
                  className="rounded-md border border-dashed border-muted-foreground/30 bg-background/60 px-3 py-2 text-xs text-muted-foreground"
                  role="status"
                >
                  This activity will use the{" "}
                  <span className="font-medium text-foreground">{toolName}</span> —
                  coming soon
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </PlateElement>
  );
}
