import type { ReactNode } from "react";
import type {
  DesignDocument,
  DesignLayer,
  LayerKind,
} from "../../domain/design/document";
export type SidebarProps = {
  doc: DesignDocument;
  pageId: string;
  openPage: (id: string) => void;
  addPage: () => void;
  renamePage: (id: string, name: string) => void;
  frame?: DesignLayer;
  selectedIds: string[];
  narrow: boolean;
  width: number;
  maxHeight: number;
  resize: (width: number) => void;
  select: (id: string, additive?: boolean) => void;
  openFrame: (id: string) => void;
  update: (id: string, patch: Partial<DesignLayer>) => void;
  back: () => void;
  motion: () => void;
  close: () => void;
  pick: (tool: "move" | LayerKind | "hand") => void;
  tool: "move" | LayerKind | "hand";
  preset: (width: number, height: number) => void;
  drop: (ids: string[], targetId: string, position: 'before' | 'after' | 'inside') => void;
  canDrop: (ids: string[], targetId: string, position: 'before' | 'after' | 'inside') => boolean;
  fallback: ReactNode;
};
