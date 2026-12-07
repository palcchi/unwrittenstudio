import type { ReactNode } from "react";
import type {
  DesignDocument,
  DesignLayer,
  LayerKind,
} from "../../domain/design/document";
export type CanvasProps = {
  doc: DesignDocument;
  frame: DesignLayer | undefined;
  pageId: string;
  selectedIds: string[];
  scale: number;
  zoom: number;
  pan: { x: number; y: number };
  tool: "move" | LayerKind | "hand";
  select: (ids: string[]) => void;
  change: (doc: DesignDocument) => void;
  begin: () => void;
  end: () => void;
  setView: (zoom: number, pan: { x: number; y: number }) => void;
  create: (
    kind: LayerKind,
    bounds: {
      x: number;
      y: number;
      width: number;
      height: number;
      rotation?: number;
    },
    parentId: string | null,
  ) => void;
  fitSelectionRequest?: number;
  fitPageRequest?: number;
  /** Skip the first automatic fit when restoring an existing page viewport. */
  initialFit?: boolean;
  fallback: ReactNode;
};
