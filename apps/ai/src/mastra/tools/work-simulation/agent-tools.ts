import { createTool } from "@mastra/core/tools";
import { z } from "zod";

import { validateMarkdown } from "../../lib/work-simulation/generation/markdoc";
import { generateRoleContextPage } from "../../lib/work-simulation/search/role-context";
import { searchImages } from "../../lib/work-simulation/search/search-images";
import { listVoiceOptionsForTool } from "../../lib/work-simulation/search/voices";
import {
  describeRoleContextInput,
  imageSearchInput,
  listVoicesInput,
} from "./schemas";

function createImageSearchTool() {
  return createTool({
    id: "search_scene_images",
    description:
      "Search workplace stock images using Brave first, then Unsplash fallback.",
    inputSchema: imageSearchInput,
    execute: async (inputData) => {
      const results = await Promise.all(
        inputData.queries.map(async (query) => {
          const result = await searchImages(query, inputData.topK ?? 3);
          return {
            query,
            ...result,
          };
        }),
      );

      return { results };
    },
  });
}

export function buildPlanningAgentTools(defaults: {
  cluster: string | null;
  role: string | null;
}) {
  return {
    describe_role_context: createTool({
      id: "describe_role_context",
      description:
        "Generate a role-context summary for the requested cluster and role.",
      inputSchema: describeRoleContextInput,
      execute: async (inputData) => {
        return generateRoleContextPage({
          cluster: inputData.cluster ?? defaults.cluster ?? null,
          role: inputData.role ?? defaults.role ?? null,
          topK: inputData.topK ?? 5,
        });
      },
    }),
    search_scene_images: createImageSearchTool(),
  };
}

function createValidateMarkdocTool() {
  return createTool({
    id: "validate_markdoc",
    description:
      "Validate a Markdoc markdown string for syntax errors, structural issues, and readability. Call this before finalizing your description scene output to ensure the markdown parses cleanly.",
    inputSchema: z.object({
      markdown: z.string().describe("The Markdoc markdown string to validate."),
    }),
    execute: async (inputData) => {
      const result = await validateMarkdown(inputData.markdown);
      return {
        valid: result.ok,
        errorCount: result.errors.length,
        warningCount: result.warnings.length,
        errors: result.errors,
        warnings: result.warnings,
        suggestion: result.ok
          ? "Markdown is valid. You can proceed."
          : "Fix the listed errors before finalizing. Common issues: missing blank lines between blocks, unclosed tags, wrong tag names.",
      };
    },
  });
}

function createMarkdocTagReferenceTool() {
  return createTool({
    id: "markdoc_tag_reference",
    description:
      "Get the syntax reference and examples for a specific Markdoc custom tag. Use this if you are unsure about tag syntax or attributes.",
    inputSchema: z.object({
      tag: z
        .string()
        .describe(
          "The tag name to look up, e.g. 'role_snapshot', 'callout', 'day_flow'.",
        ),
    }),
    execute: async (inputData) => {
      const references: Record<
        string,
        { syntax: string; attributes: string; example: string }
      > = {
        callout: {
          syntax:
            '{% callout type="info" title="Title" %}\nContent\n{% /callout %}',
          attributes:
            'type: "info"|"success"|"warning"|"danger" (default: "info"); title: string (optional)',
          example:
            '{% callout type="warning" title="Safety First" %}\nAlways wear gloves when handling chemicals.\n{% /callout %}',
        },
        spotlight: {
          syntax:
            '{% spotlight title="Key Insight" eyebrow="Note" meta="Optional" %}\nContent\n{% /spotlight %}',
          attributes:
            "title: string (required); eyebrow: string (optional); meta: string (optional)",
          example:
            '{% spotlight title="Communication Matters" eyebrow="Pro Tip" %}\nGreeting customers by name increases satisfaction by 40%.\n{% /spotlight %}',
        },
        role_snapshot: {
          syntax:
            '{% role_snapshot title="Your Role" role="Job Title" purpose="What you do" %}\nBody text about the role.\n{% /role_snapshot %}',
          attributes:
            "title: string (optional); role: string (optional); purpose: string (optional)",
          example:
            '{% role_snapshot title="Meet Your Role" role="Junior Barista" purpose="Prepare drinks and serve customers efficiently" %}\nAs a Junior Barista at Sunrise Café, you work alongside 3 other baristas to serve about 200 customers per day.\n{% /role_snapshot %}',
        },
        day_flow: {
          syntax:
            '{% day_flow title="A Typical Shift" %}\n1. **7:00 AM** — Clock in.\n2. **7:15 AM** — Check prep list.\n{% /day_flow %}',
          attributes: "title: string (optional)",
          example:
            '{% day_flow title="Morning Shift at the Clinic" %}\n1. **8:00 AM** — Arrive and check the appointment board.\n2. **8:15 AM** — Set up exam rooms with clean supplies.\n3. **8:30 AM** — First patient arrives. Greet them at reception.\n4. **10:00 AM** — Mid-morning break.\n5. **10:15 AM** — Assist the vet with procedures.\n{% /day_flow %}',
        },
        scenario_walkthrough: {
          syntax:
            '{% scenario_walkthrough title="Handling a Situation" scenario="What happened" %}\n1. Step one.\n2. Step two.\n{% /scenario_walkthrough %}',
          attributes: "title: string (optional); scenario: string (optional)",
          example:
            '{% scenario_walkthrough title="Dealing with a Spill" scenario="A customer knocks over their drink near the register." %}\n1. **Stay calm** — Say "No worries, I will take care of it."\n2. **Get supplies** — Grab the mop and wet floor sign from the back.\n3. **Clean up** — Mop the area and place the sign.\n4. **Follow up** — Offer the customer a replacement drink.\n{% /scenario_walkthrough %}',
        },
        term_cards: {
          syntax:
            '{% term_cards title="Key Terms" %}\n- **Term** — Definition.\n- **Term** — Definition.\n{% /term_cards %}',
          attributes: "title: string (optional)",
          example:
            '{% term_cards title="Warehouse Vocabulary" %}\n- **SKU** — Stock Keeping Unit. A unique code for each product.\n- **Pick list** — A printed sheet showing which items to collect from shelves.\n- **Pallet jack** — A wheeled tool used to move heavy pallets.\n- **Bay** — A numbered section of shelving in the warehouse.\n{% /term_cards %}',
        },
        do_dont: {
          syntax:
            '{% do_dont title="Best Practices" %}\n**Do:**\n- Good practice.\n\n**Don\'t:**\n- Bad practice.\n{% /do_dont %}',
          attributes: "title: string (optional)",
          example:
            '{% do_dont title="Phone Etiquette" %}\n**Do:**\n- Answer within 3 rings.\n- Say "Good morning, Sunrise Clinic, how can I help you?"\n- Speak clearly and slowly.\n\n**Don\'t:**\n- Put callers on hold without asking first.\n- Eat or chew gum while on the phone.\n- Transfer without telling the caller where they are going.\n{% /do_dont %}',
        },
        checkpoint: {
          syntax:
            '{% checkpoint title="Quick Check" prompt="Your question here?" %}\nHint or context for the learner.\n{% /checkpoint %}',
          attributes: "title: string (optional); prompt: string (optional)",
          example:
            '{% checkpoint title="Knowledge Check" prompt="What should you do FIRST when a patient arrives at the front desk?" %}\nThink back to the day flow section. What is the very first step when someone walks in?\n{% /checkpoint %}',
        },
        stat: {
          syntax: '{% stat label="Label" value="Value" trend="up" /%}',
          attributes:
            'label: string (required); value: string (required); change: string (optional); trend: "up"|"down"|"neutral" (default: "neutral")',
          example:
            '{% stat label="Average customers per shift" value="120" trend="up" /%}',
        },
        cta: {
          syntax: '{% cta href="#section" label="Button text" /%}',
          attributes:
            "href: string (required); label: string (required); subtext: string (optional)",
          example:
            '{% cta href="#walkthrough" label="Jump to the walkthrough" subtext="See the step-by-step guide" /%}',
        },
        audio: {
          syntax: '{% audio src="url" title="Title" /%}',
          attributes: "src: string (required); title: string (optional)",
          example:
            '{% audio src="https://example.com/greeting.mp3" title="Example phone greeting" /%}',
        },
        video: {
          syntax: '{% video src="url" title="Title" caption="Caption" /%}',
          attributes:
            "src: string (required); title: string (optional); caption: string (optional); poster: string (optional)",
          example:
            '{% video src="https://example.com/demo.mp4" title="How to use the POS" caption="Watch Marcus demonstrate a transaction" /%}',
        },
      };

      const tagName = inputData.tag.toLowerCase().trim();
      const ref = references[tagName];

      if (!ref) {
        return {
          found: false,
          tag: tagName,
          message: `Unknown tag "${tagName}". Available tags: ${Object.keys(references).join(", ")}`,
        };
      }

      return {
        found: true,
        tag: tagName,
        ...ref,
      };
    },
  });
}

export function buildDescriptionAgentTools(defaults: {
  cluster: string | null;
  role: string | null;
}) {
  return {
    ...buildPlanningAgentTools(defaults),
    search_scene_images: createImageSearchTool(),
    validate_markdoc: createValidateMarkdocTool(),
    markdoc_tag_reference: createMarkdocTagReferenceTool(),
  };
}

export function buildChoiceAgentTools() {
  return {
    search_scene_images: createImageSearchTool(),
  };
}

export function buildClassifyAgentTools() {
  return buildChoiceAgentTools();
}

export function buildInteractionAgentTools(defaults: {
  cluster: string | null;
  role: string | null;
}) {
  return {
    list_voices: createTool({
      id: "list_voices",
      description: "List available ElevenLabs voices for persona selection.",
      inputSchema: listVoicesInput,
      execute: async (inputData) => {
        return listVoiceOptionsForTool({
          limit: inputData.limit ?? undefined,
          includeLegacy: inputData.includeLegacy ?? undefined,
        });
      },
    }),
    describe_role_context: createTool({
      id: "describe_role_context",
      description:
        "Generate a role-context summary for the requested cluster and role.",
      inputSchema: describeRoleContextInput,
      execute: async (inputData) => {
        return generateRoleContextPage({
          cluster: inputData.cluster ?? defaults.cluster ?? null,
          role: inputData.role ?? defaults.role ?? null,
          topK: inputData.topK ?? 5,
        });
      },
    }),
  };
}
