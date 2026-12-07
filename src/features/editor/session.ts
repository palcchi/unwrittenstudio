/** Working position shared by Design and Motion for this browser session.
 * This is deliberately separate from the saved project document and backups.
 * Selections use Design source IDs so both workspaces refer to the same object.
 */
import type { AnimatableProperty } from '../../domain/motion/composition';
import type { KeyframeRef } from '../../domain/timeline/keyframes';
export type CanvasView = { zoom: number; pan: { x: number; y: number } };
export type MotionSelection = { layerId: string | null; property: AnimatableProperty; keys: KeyframeRef[] };
export type PageSession = {
  view?: CanvasView;
  selectedIds?: string[];
  activeFrameId?: string;
  motionTimes?: Record<string, number>;
  motionSelections?: Record<string, MotionSelection>;
  autoKey?: boolean;
};

const sessions = new Map<string, Map<string, PageSession>>();

export function readPageSession(documentId: string, pageId: string): PageSession {
  return sessions.get(documentId)?.get(pageId) ?? {};
}

export function writePageSession(documentId: string, pageId: string, patch: PageSession) {
  let pages = sessions.get(documentId);
  if (!pages) {
    pages = new Map();
    sessions.set(documentId, pages);
  }
  const previous = pages.get(pageId) ?? {};
  pages.set(pageId, {
    ...previous,
    ...patch,
    ...(patch.motionTimes ? { motionTimes: { ...previous.motionTimes, ...patch.motionTimes } } : {}),
    ...(patch.motionSelections ? { motionSelections: { ...previous.motionSelections, ...patch.motionSelections } } : {}),
  });
}
