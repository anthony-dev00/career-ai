// Categories the structured form submits. Live chat is *not* here —
// it routes through the Chatwoot website widget, not /api/help/submit.
export const HELP_CATEGORIES = ["feature_request", "bug"] as const;

export type HelpCategory = (typeof HELP_CATEGORIES)[number];

export interface HelpSubmitter {
  id: string;
  name: string;
  email: string;
  ip: string;
}

export interface HelpAttachment {
  filename: string;
  contentType: string;
  bytes: Buffer;
}

export interface HelpPayload {
  category: HelpCategory;
  title: string;
  message: string;
  attachments: HelpAttachment[];
  submitter: HelpSubmitter;
}
