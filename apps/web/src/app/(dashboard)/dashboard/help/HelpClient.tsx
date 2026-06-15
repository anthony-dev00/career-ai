"use client";

import { useCallback, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  Alert,
  Button,
  FileDrop,
  Flex,
  Heading,
  IconAttachMediaLine,
  IconTrashLine,
  IconUploadSolid,
  Pill,
  Text,
  TextArea,
  TextInput,
  View,
} from "@instructure/ui";

import {
  HELP_MAX_FILES as MAX_FILES,
  HELP_MAX_FILE_BYTES as MAX_FILE_BYTES,
  HELP_MAX_TOTAL_BYTES as MAX_TOTAL_BYTES,
} from "@/lib/help/constants";
import type { HelpCategory } from "@/lib/help/types";

import {
  CATEGORY_META,
  CATEGORY_ORDER,
  LIVE_CHAT_TILE,
  type AccentTone,
} from "./constants";
import { HelpTile } from "./HelpTile";
import { LiveChatPanel } from "./LiveChatPanel";

// `lastCategory` rides on the live_chat mode so flipping back to a
// form tile restores whichever category the user was on. Without
// it, the pill/placeholder/file rules would silently snap back to
// `feature_request` every time live chat is closed.
type Mode =
  | { kind: "form"; category: HelpCategory }
  | { kind: "live_chat"; lastCategory: HelpCategory };

function pillColor(tone: AccentTone): "info" | "danger" | "success" {
  if (tone === "danger") return "danger";
  if (tone === "info") return "info";
  return "success";
}

type Status =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "success" }
  | { kind: "error"; message: string };

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function HelpClient({
  userName,
  userEmail,
}: {
  userName: string;
  userEmail: string;
}) {
  const [mode, setMode] = useState<Mode>({
    kind: "form",
    category: "feature_request",
  });
  // Stable name the rest of the file (placeholders, validators, file
  // rules) reads from. Falls back to the cached last-form category
  // while live chat is open.
  const category: HelpCategory =
    mode.kind === "form" ? mode.category : mode.lastCategory;
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [fileError, setFileError] = useState<string | null>(null);

  const meta = CATEGORY_META[category];

  const totalSize = useMemo(
    () => files.reduce((sum, f) => sum + f.size, 0),
    [files],
  );

  const handleDropAccepted = useCallback(
    (accepted: ArrayLike<DataTransferItem | File>) => {
      setFileError(null);
      const incoming: File[] = [];
      for (let i = 0; i < accepted.length; i++) {
        const item = accepted[i];
        if (item instanceof File) incoming.push(item);
      }

      setFiles((prev) => {
        const next = [...prev];
        for (const f of incoming) {
          if (next.length >= MAX_FILES) {
            setFileError(`Max ${MAX_FILES} attachments`);
            break;
          }
          if (f.size > MAX_FILE_BYTES) {
            setFileError(`"${f.name}" exceeds 10 MB`);
            continue;
          }
          if (
            next.reduce((s, x) => s + x.size, 0) + f.size >
            MAX_TOTAL_BYTES
          ) {
            setFileError("Total attachments exceed 15 MB");
            break;
          }
          if (next.some((x) => x.name === f.name && x.size === f.size)) {
            continue;
          }
          next.push(f);
        }
        return next;
      });
    },
    [],
  );

  const removeFile = useCallback((idx: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
    setFileError(null);
  }, []);

  const handleCategoryChange = useCallback((next: HelpCategory) => {
    if (!CATEGORY_ORDER.includes(next)) return;
    setMode({ kind: "form", category: next });
    setStatus({ kind: "idle" });
    // Files are tied to the previous category's contract; drop them so
    // the user isn't surprised when feature_request silently discards.
    setFiles([]);
    setFileError(null);
  }, []);

  const handleLiveChatSelect = useCallback(() => {
    setMode((prev) => ({
      kind: "live_chat",
      lastCategory: prev.kind === "form" ? prev.category : prev.lastCategory,
    }));
    setStatus({ kind: "idle" });
    // Try to open immediately — the panel also auto-opens once the
    // SDK reports ready, but this covers the warm-cache path where
    // the script already booted before the user clicked.
    if (typeof window !== "undefined" && window.$chatwoot) {
      window.$chatwoot.toggle("open");
    }
  }, []);

  const canSubmit =
    status.kind !== "submitting" &&
    title.trim().length >= 3 &&
    message.trim().length >= 10;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;

    setStatus({ kind: "submitting" });
    try {
      const fd = new FormData();
      fd.append("category", category);
      fd.append("title", title.trim());
      fd.append("message", message.trim());
      if (meta.acceptsFiles) {
        for (const f of files) fd.append("attachments", f, f.name);
      }

      const res = await fetch("/api/help/submit", {
        method: "POST",
        body: fd,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const errMsg =
          (data as { error?: string }).error ?? "Failed to send message";

        if (res.status === 429) {
          // Server message already mentions the category ("Too many
          // feature requests. Please slow down."); append Retry-After
          // so the user knows when to come back. Toast > inline Alert
          // here — throttling is transient, doesn't need to live in
          // the form's success/error slot.
          const retrySec = Number.parseInt(
            res.headers.get("Retry-After") ?? "",
            10,
          );
          const retryHint = Number.isFinite(retrySec)
            ? ` Try again in ${retrySec}s.`
            : "";
          toast.error(`${errMsg}${retryHint}`, { duration: 5000 });
          setStatus({ kind: "idle" });
          return;
        }

        setStatus({ kind: "error", message: errMsg });
        return;
      }

      setStatus({ kind: "success" });
      setTitle("");
      setMessage("");
      setFiles([]);
    } catch (err) {
      setStatus({
        kind: "error",
        message: err instanceof Error ? err.message : "Network error",
      });
    }
  }

  return (
    <View as="div" padding="large" maxWidth="56rem" margin="0 auto">
      <View as="div" margin="0 0 medium 0">
        <Heading level="h1" margin="0 0 x-small 0">
          Help &amp; Support
        </Heading>
        <Text color="secondary">
          Pick how you want to reach us. Replies come back to{" "}
          <Text weight="bold">{userEmail}</Text>.
        </Text>
      </View>

      {/* Tile row — 2 form categories + 1 live-chat action. Wraps on
          narrow viewports; all tiles share the 14rem min width. */}
      <View as="div" margin="0 0 medium 0">
        <Flex gap="small" wrap="wrap" alignItems="stretch">
          {CATEGORY_ORDER.map((id) => {
            const m = CATEGORY_META[id];
            return (
              <Flex.Item key={id} size="14rem" shouldGrow shouldShrink>
                <HelpTile
                  icon={m.icon}
                  label={m.label}
                  helper={m.helper}
                  footnote={m.destinationLabel}
                  accent={m.accent}
                  selected={mode.kind === "form" && mode.category === id}
                  selectable
                  onActivate={() => handleCategoryChange(id)}
                />
              </Flex.Item>
            );
          })}
          <Flex.Item size="14rem" shouldGrow shouldShrink>
            <HelpTile
              icon={LIVE_CHAT_TILE.icon}
              label={LIVE_CHAT_TILE.label}
              helper={LIVE_CHAT_TILE.helper}
              footnote={LIVE_CHAT_TILE.destinationLabel}
              accent={LIVE_CHAT_TILE.accent}
              // Tile IS a stateful selector — clicking it swaps the
              // form slot for LiveChatPanel and clicking another tile
              // restores the form. aria-pressed reflects that. Label
              // stays state-neutral ("Live chat") so screen readers
              // don't pair an action verb with a toggle state.
              selected={mode.kind === "live_chat"}
              selectable
              ariaLabel="Live chat"
              onActivate={handleLiveChatSelect}
            />
          </Flex.Item>
        </Flex>
      </View>

      {mode.kind === "live_chat" ? (
        <LiveChatPanel />
      ) : (
      <View
        as="div"
        background="primary"
        borderRadius="large"
        borderWidth="small"
        shadow="resting"
        padding="large"
      >
        <form onSubmit={handleSubmit} noValidate>
          <Flex direction="column" gap="medium">
            <Flex.Item>
              <TextInput
                renderLabel="From"
                value={userName ? `${userName} <${userEmail}>` : userEmail}
                interaction="readonly"
              />
            </Flex.Item>

            <Flex.Item>
              <TextInput
                renderLabel="Title"
                placeholder={meta.titlePlaceholder}
                value={title}
                onChange={(_e, v) => setTitle(v)}
                isRequired
                messages={
                  title.length > 0 && title.trim().length < 3
                    ? [{ type: "error", text: "At least 3 characters" }]
                    : []
                }
              />
            </Flex.Item>

            <Flex.Item>
              <TextArea
                label="Message"
                placeholder={meta.messagePlaceholder}
                value={message}
                onChange={(e) => setMessage(e.currentTarget.value)}
                height="14rem"
                maxHeight="28rem"
                required
                messages={
                  message.length > 0 && message.trim().length < 10
                    ? [{ type: "error", text: "At least 10 characters" }]
                    : []
                }
              />
            </Flex.Item>

            {meta.acceptsFiles && (
              <Flex.Item>
                <View as="div" margin="0 0 x-small 0">
                  <Text weight="bold">Attachments</Text>{" "}
                  <Text size="small" color="secondary">
                    Optional — up to {MAX_FILES} files, 15 MB total
                  </Text>
                </View>
                <FileDrop
                  accept={meta.fileAccept}
                  shouldAllowMultiple
                  shouldAllowRepeats={false}
                  onDropAccepted={handleDropAccepted}
                  onDropRejected={() =>
                    setFileError("One or more files were rejected")
                  }
                  renderLabel={
                    <View
                      as="div"
                      padding="medium"
                      background="secondary"
                      textAlign="center"
                    >
                      <IconUploadSolid size="small" />
                      <View as="div" margin="x-small 0 0 0">
                        <Text weight="bold">
                          Drag and drop, or{" "}
                          <Text color="brand">browse your files</Text>
                        </Text>
                      </View>
                      <Text size="small" color="secondary">
                        {meta.fileHint}
                      </Text>
                    </View>
                  }
                />
                {fileError && (
                  <View as="div" margin="x-small 0 0 0">
                    <Text color="danger" size="small">
                      {fileError}
                    </Text>
                  </View>
                )}
                {files.length > 0 && (
                  <View
                    as="div"
                    margin="small 0 0 0"
                    padding="small"
                    background="secondary"
                    borderRadius="medium"
                  >
                    <Flex direction="column" gap="x-small">
                      {files.map((f, i) => (
                        <Flex.Item key={`${f.name}-${i}`}>
                          <Flex
                            alignItems="center"
                            justifyItems="space-between"
                            gap="small"
                          >
                            <Flex.Item shouldGrow shouldShrink>
                              <Flex gap="x-small" alignItems="center">
                                <IconAttachMediaLine />
                                <View as="div">
                                  <Text>{f.name}</Text>{" "}
                                  <Text size="small" color="secondary">
                                    ({formatBytes(f.size)})
                                  </Text>
                                </View>
                              </Flex>
                            </Flex.Item>
                            <Flex.Item>
                              <Button
                                size="small"
                                color="secondary"
                                onClick={() => removeFile(i)}
                                renderIcon={<IconTrashLine />}
                                aria-label={`Remove ${f.name}`}
                              >
                                Remove
                              </Button>
                            </Flex.Item>
                          </Flex>
                        </Flex.Item>
                      ))}
                      <Flex.Item>
                        <Text size="small" color="secondary">
                          Total: {formatBytes(totalSize)} /{" "}
                          {formatBytes(MAX_TOTAL_BYTES)}
                        </Text>
                      </Flex.Item>
                    </Flex>
                  </View>
                )}
              </Flex.Item>
            )}

            {status.kind === "success" && (
              <Flex.Item>
                <Alert variant="success" margin="0">
                  Submitted. {meta.destinationLabel}
                </Alert>
              </Flex.Item>
            )}
            {status.kind === "error" && (
              <Flex.Item>
                <Alert variant="error" margin="0">
                  {status.message}
                </Alert>
              </Flex.Item>
            )}

            <Flex.Item>
              <Flex
                justifyItems="space-between"
                alignItems="center"
                gap="small"
              >
                <Flex.Item>
                  <Pill color={pillColor(meta.accent)}>{meta.label}</Pill>
                </Flex.Item>
                <Flex.Item>
                  <Button
                    type="submit"
                    color="primary"
                    interaction={canSubmit ? "enabled" : "disabled"}
                  >
                    {status.kind === "submitting" ? "Sending…" : "Submit"}
                  </Button>
                </Flex.Item>
              </Flex>
            </Flex.Item>
          </Flex>
        </form>
      </View>
      )}
    </View>
  );
}
