import type { FloatingOptions, Options, Styles } from "react-joyride";
import { TourTooltip } from "./TourTooltip";

export const TOUR_JOYRIDE_OPTIONS = {
  buttons: ["back", "close", "primary"],
  closeButtonAction: "close",
  dismissKeyAction: false,
  overlayClickAction: false,
  scrollDuration: 250,
  scrollOffset: 96,
  showProgress: false,
  spotlightPadding: 12,
  spotlightRadius: 8,
  targetWaitTimeout: 2000,
  width: 430,
  zIndex: 10000,
} satisfies Partial<Options>;

export const TOUR_JOYRIDE_STYLES = {
  tooltip: { backgroundColor: "transparent", boxShadow: "none", padding: 0 },
  tooltipContent: { padding: 0 },
  tooltipFooter: { padding: 0 },
} satisfies Partial<Styles>;

export const TOUR_FLOATING_OPTIONS = {
  flipOptions: {
    padding: 20,
  },
  shiftOptions: {
    crossAxis: true,
    padding: 20,
  },
  strategy: "fixed",
} satisfies Partial<FloatingOptions>;

export const TOUR_TOOLTIP_COMPONENT = TourTooltip;
