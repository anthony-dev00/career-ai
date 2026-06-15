import { ReactNode } from "react";

export type WindowStatus = "normal" | "minimized" | "maximized";

export type SimulationWindowContent = ReactNode | (() => ReactNode);

export interface SimulationWindowOptions {
  id?: string;
  title?: string;
  type?: string;
  width?: number;
  height?: number;
  minWidth?: number;
  minHeight?: number;
  x?: number;
  y?: number;
  z?: number;
  resizable?: boolean;
  draggable?: boolean;
  mountPoint?: HTMLElement;
  content?: SimulationWindowContent;
}

export interface SimulationWindowPosition {
  x: number;
  y: number;
  z: number;
}

export interface SimulationWindowSize {
  width: number;
  height: number;
}

export interface RenderState {
  position: SimulationWindowPosition;
  size: SimulationWindowSize;
  status: WindowStatus;
}
