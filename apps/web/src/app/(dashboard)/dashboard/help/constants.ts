import type { ComponentType } from "react";
import {
  IconLifePreserverLine,
  IconStarLine,
  IconTroubleLine,
} from "@instructure/ui";

import type { HelpCategory } from "@/lib/help/types";

export type AccentTone = "success" | "danger" | "info";

type IconComponent = ComponentType<{
  size?: "x-small" | "small" | "medium" | "large" | "x-large";
}>;

export interface CategoryMeta {
  id: HelpCategory;
  label: string;
  helper: string;
  titlePlaceholder: string;
  messagePlaceholder: string;
  acceptsFiles: boolean;
  // `accept` attribute fed to the underlying <input type="file">. Hints
  // the OS picker — server still re-validates MIME + extension.
  fileAccept: string;
  fileHint: string;
  destinationLabel: string;
  icon: IconComponent;
  // Drives the selected-card ring, the form header pill, and the
  // success alert tint. Instructure semantic color names so we never
  // hardcode hex.
  accent: AccentTone;
}

export const CATEGORY_META: Record<HelpCategory, CategoryMeta> = {
  feature_request: {
    id: "feature_request",
    label: "Feature Request",
    helper: "Share an idea or improvement you'd like to see.",
    titlePlaceholder: "Short summary of the idea",
    messagePlaceholder:
      "What problem would this solve? Who would benefit? Any examples?",
    acceptsFiles: true,
    fileAccept: "image/png,image/jpeg,image/gif,image/webp",
    fileHint: "Screenshots or mockups — images only, max 10 MB each",
    destinationLabel:
      "We will implement it for future updates! Thanks for helping us improve.",
    icon: IconStarLine,
    accent: "success",
  },
  bug: {
    id: "bug",
    label: "Issue or Bug",
    helper: "Something broke. Screenshots help a lot.",
    titlePlaceholder: "What went wrong?",
    messagePlaceholder:
      "What did you do? What did you expect? What happened instead?",
    acceptsFiles: true,
    fileAccept:
      "image/png,image/jpeg,image/gif,image/webp,application/pdf,text/plain",
    fileHint: "Images, PDFs, or logs — max 10 MB each",
    destinationLabel:
      "We will get back to you with updates and fixes. Thanks for making our product stronger!",
    icon: IconTroubleLine,
    accent: "danger",
  },
};

export const CATEGORY_ORDER: HelpCategory[] = ["feature_request", "bug"];

// Live Chat tile is *not* a form category — it triggers the Chatwoot
// widget instead of POSTing to /api/help/submit. Keeping its meta in
// the same file so the help page renders all three tiles uniformly.
export interface LiveChatTileMeta {
  label: string;
  helper: string;
  destinationLabel: string;
  icon: IconComponent;
  accent: AccentTone;
}

export const LIVE_CHAT_TILE: LiveChatTileMeta = {
  label: "Live Chat",
  helper: "Chat with our team in real time. Conversation history is saved.",
  destinationLabel: "Opens our support chat. Replies come back any device you sign in on.",
  icon: IconLifePreserverLine,
  accent: "info",
};
