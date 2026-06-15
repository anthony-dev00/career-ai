import { createPlatePlugin } from "platejs/react";

export const CODE_BLOCK_TYPE = "code_block";

/**
 * Plate.js plugin for `code_block` nodes.
 *
 * Custom Enter / Tab handling:
 * - Enter inserts a newline character inside the block (instead of splitting).
 * - Tab inserts two spaces for indentation.
 * - Use Mod+Enter (from ExitBreakPlugin) to exit the code block.
 */
export const CodeBlockPlugin = createPlatePlugin({
  key: CODE_BLOCK_TYPE,
  node: {
    isElement: true,
    type: CODE_BLOCK_TYPE,
  },
  handlers: {
    onKeyDown: ({ editor, event }) => {
      // Only handle keys when the cursor is inside a code_block
      const entry = editor.api.block({ match: { type: CODE_BLOCK_TYPE } });
      if (!entry) return;

      if (event.key === "Enter" && !event.shiftKey && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        editor.tf.insertText("\n");
      }

      if (event.key === "Tab") {
        event.preventDefault();
        editor.tf.insertText("  ");
      }
    },
  },
});
