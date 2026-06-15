import type { Config } from "@markdoc/markdoc";

export const DESCRIPTION_MARKDOC_TAGS = {
  callout: {
    render: "Callout",
    attributes: {
      type: {
        type: String,
        matches: ["info", "success", "warning", "danger"],
        default: "info",
      },
      title: { type: String },
    },
  },
  audio: {
    render: "AudioPlayer",
    attributes: {
      src: { type: String, required: true },
      title: { type: String },
    },
  },
  video: {
    render: "VideoPlayer",
    attributes: {
      src: { type: String, required: true },
      title: { type: String },
      caption: { type: String },
      poster: { type: String },
    },
  },
  stat: {
    render: "StatBlock",
    attributes: {
      label: { type: String, required: true },
      value: { type: String, required: true },
      change: { type: String },
      trend: {
        type: String,
        matches: ["up", "down", "neutral"],
        default: "neutral",
      },
    },
  },
  cta: {
    render: "CtaPanel",
    attributes: {
      href: { type: String },
      label: { type: String },
      subtext: { type: String },
    },
  },
  spotlight: {
    render: "SpotlightCard",
    attributes: {
      eyebrow: { type: String },
      title: { type: String, required: true },
      meta: { type: String },
    },
  },
  role_snapshot: {
    render: "RoleSnapshot",
    attributes: {
      title: { type: String },
      role: { type: String },
      purpose: { type: String },
    },
  },
  day_flow: {
    render: "DayFlow",
    attributes: {
      title: { type: String },
    },
  },
  scenario_walkthrough: {
    render: "ScenarioWalkthrough",
    attributes: {
      title: { type: String },
      scenario: { type: String },
    },
  },
  term_cards: {
    render: "TermCards",
    attributes: {
      title: { type: String },
    },
  },
  do_dont: {
    render: "DoDont",
    attributes: {
      title: { type: String },
    },
  },
  checkpoint: {
    render: "Checkpoint",
    attributes: {
      title: { type: String },
      prompt: { type: String },
    },
  },
} satisfies Config["tags"];

export const descriptionMarkdocConfig: Config = {
  nodes: {
    document: { render: "Document" },
    paragraph: { render: "Paragraph" },
    heading: {
      render: "Heading",
      attributes: {
        level: { type: Number, required: true },
        id: { type: String },
      },
    },
    list: {
      render: "List",
      attributes: {
        ordered: { type: Boolean },
      },
    },
    item: { render: "ListItem" },
    blockquote: { render: "PullQuote" },
    hr: { render: "Divider" },
    link: {
      render: "Link",
      attributes: {
        href: { type: String, required: true },
        title: { type: String },
      },
    },
    image: {
      render: "Image",
      attributes: {
        src: { type: String, required: true },
        alt: { type: String },
        title: { type: String },
        align: {
          type: String,
          matches: ["left", "right", "center", "full", "side"],
          default: "full",
        },
      },
    },
    code: { render: "InlineCode" },
    fence: {
      render: "Fence",
      attributes: {
        language: { type: String },
      },
    },
    table: { render: "Table" },
    thead: { render: "TableHead" },
    tbody: { render: "TableBody" },
    tr: { render: "TableRow" },
    th: { render: "TableHeaderCell" },
    td: { render: "TableCell" },
    strong: { render: "Strong" },
    em: { render: "Emphasis" },
  },
  tags: DESCRIPTION_MARKDOC_TAGS,
};
