import { createPlatePlugin } from "platejs/react";

// Plate.js plugin for `tool-launch` nodes (markdown → Plate pipeline).

export const ToolLaunchPlugin = createPlatePlugin({
  key: "tool-launch",
  node: {
    isElement: true,
    type: "tool-launch",
  },
});
