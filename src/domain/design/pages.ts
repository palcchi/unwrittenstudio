import { createId, type DesignDocument, type DesignLayer } from "./document";

export type DesignPage = { id: string; name: string; background: string };
export const createPage = (name: string): DesignPage => ({
  id: createId("page"),
  name,
  background: "#FFFFFF",
});

/** Upgrade older documents once. Source IDs and frame-local child coordinates stay stable. */
export function normalizePages(doc: DesignDocument): DesignDocument {
  if (doc.pages?.length) return doc;
  const page = createPage("Page 1");
  const placed: DesignLayer[] = [];
  const layers = doc.layers.map((layer) => {
    if (layer.parentId) return layer;
    let next = { ...layer, pageId: page.id };
    if (next.type === "frame") {
      const overlaps = placed.some(
        (other) =>
          next.x < other.x + other.width &&
          next.x + next.width > other.x &&
          next.y < other.y + other.height &&
          next.y + next.height > other.y,
      );
      if (overlaps)
        next = {
          ...next,
          x: Math.max(...placed.map((other) => other.x + other.width)) + 160,
        };
      placed.push(next);
    }
    return next;
  });
  return { ...doc, pages: [{ ...page, background: doc.background }], layers };
}

export function pageLayers(doc: DesignDocument, pageId: string): DesignLayer[] {
  const byId = new Map(doc.layers.map((layer) => [layer.id, layer]));
  return doc.layers.filter((layer) => {
    let root = layer;
    const visited = new Set<string>();
    while (root.parentId && byId.has(root.parentId)) {
      if (visited.has(root.id)) return false;
      visited.add(root.id);
      root = byId.get(root.parentId)!;
    }
    return (root.pageId ?? doc.pages[0]?.id) === pageId;
  });
}

export function sourceFrame(
  doc: DesignDocument,
  id: string,
): DesignLayer | undefined {
  const byId = new Map(doc.layers.map((layer) => [layer.id, layer]));
  let current = byId.get(id);
  const visited = new Set<string>();
  while (current) {
    if (current.type === "frame") return current;
    if (visited.has(current.id)) return;
    visited.add(current.id);
    current = byId.get(current.parentId ?? "");
  }
}
