import { createPlatePlugin } from "platejs/react";

/**
 * Plate.js plugin for `activity-step` nodes (markdown → Plate pipeline).
 */
export const ActivityStepPlugin = createPlatePlugin({
  key: "activity-step",
  node: {
    isElement: true,
    type: "activity-step",
  },
});
