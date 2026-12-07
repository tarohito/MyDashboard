export type SidebarItemId =
  | 'dashboard'
  | 'view-site'
  | 'posts'
  | 'orders'
  | 'services'
  | 'tags'
  | 'gallery'
  | 'users'
  | 'trash';

export interface SidebarNode {
  id: SidebarItemId;
  children: SidebarItemId[];
}

export type SidebarDropMode = 'before' | 'after' | 'inside';

export interface SidebarDropTarget {
  targetId: SidebarItemId;
  parentId: SidebarItemId | null;
  mode: SidebarDropMode;
}

export const ALL_SIDEBAR_ITEM_IDS: readonly SidebarItemId[] = [
  'dashboard',
  'view-site',
  'posts',
  'orders',
  'services',
  'tags',
  'gallery',
  'users',
  'trash',
] as const;

const VALID_ID_SET = new Set<string>(ALL_SIDEBAR_ITEM_IDS);

export const DEFAULT_SIDEBAR_LAYOUT: readonly SidebarNode[] = [
  { id: 'dashboard', children: [] },
  { id: 'view-site', children: [] },
  { id: 'posts', children: ['tags'] },
  { id: 'orders', children: ['services'] },
  { id: 'gallery', children: [] },
  { id: 'users', children: [] },
  { id: 'trash', children: [] },
];

export function cloneSidebarLayout(layout: readonly SidebarNode[]): SidebarNode[] {
  return layout.map((node) => ({
    id: node.id,
    children: [...node.children],
  }));
}

export function sanitizeSidebarLayout(raw: unknown): SidebarNode[] {
  if (!Array.isArray(raw)) {
    return cloneSidebarLayout(DEFAULT_SIDEBAR_LAYOUT);
  }

  const seen = new Set<SidebarItemId>();
  const result: SidebarNode[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const rawId = (entry as { id?: unknown }).id;
    if (typeof rawId !== 'string' || !VALID_ID_SET.has(rawId)) continue;
    const id = rawId as SidebarItemId;
    if (seen.has(id)) continue;
    seen.add(id);

    const children: SidebarItemId[] = [];
    const rawChildren = (entry as { children?: unknown }).children;
    if (Array.isArray(rawChildren)) {
      for (const childRaw of rawChildren) {
        if (typeof childRaw !== 'string' || !VALID_ID_SET.has(childRaw)) continue;
        const childId = childRaw as SidebarItemId;
        if (seen.has(childId) || childId === id) continue;
        seen.add(childId);
        children.push(childId);
      }
    }

    result.push({ id, children });
  }

  // Append any missing known items so future features or partial saves never vanish
  for (const id of ALL_SIDEBAR_ITEM_IDS) {
    if (!seen.has(id)) {
      result.push({ id, children: [] });
    }
  }

  return result;
}

function storageKey(userId: string): string {
  return `mydashboard_v2_sidebar_nav_${userId || 'default'}`;
}

export function loadSidebarLayout(userId: string): SidebarNode[] {
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return cloneSidebarLayout(DEFAULT_SIDEBAR_LAYOUT);
    return sanitizeSidebarLayout(JSON.parse(raw));
  } catch {
    return cloneSidebarLayout(DEFAULT_SIDEBAR_LAYOUT);
  }
}

export function saveSidebarLayout(userId: string, layout: readonly SidebarNode[]): void {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(layout));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function isDefaultSidebarLayout(layout: readonly SidebarNode[]): boolean {
  if (layout.length !== DEFAULT_SIDEBAR_LAYOUT.length) return false;
  for (let i = 0; i < layout.length; i += 1) {
    const a = layout[i];
    const b = DEFAULT_SIDEBAR_LAYOUT[i];
    if (a.id !== b.id || a.children.length !== b.children.length) return false;
    for (let j = 0; j < a.children.length; j += 1) {
      if (a.children[j] !== b.children[j]) return false;
    }
  }
  return true;
}

export type ItemLocation =
  | { kind: 'root'; rootIndex: number; hasChildren: boolean }
  | { kind: 'child'; parentId: SidebarItemId; rootIndex: number; childIndex: number };

export function findItemLocation(
  layout: readonly SidebarNode[],
  id: SidebarItemId,
): ItemLocation | null {
  for (let i = 0; i < layout.length; i += 1) {
    const node = layout[i];
    if (node.id === id) {
      return { kind: 'root', rootIndex: i, hasChildren: node.children.length > 0 };
    }
    const childIndex = node.children.indexOf(id);
    if (childIndex !== -1) {
      return { kind: 'child', parentId: node.id, rootIndex: i, childIndex };
    }
  }
  return null;
}

export function itemHasChildren(
  layout: readonly SidebarNode[],
  id: SidebarItemId,
  allowedSet?: ReadonlySet<SidebarItemId>,
): boolean {
  const node = layout.find((n) => n.id === id);
  if (!node) return false;
  if (!allowedSet) return node.children.length > 0;
  return node.children.some((c) => allowedSet.has(c));
}

export function canNestItem(
  layout: readonly SidebarNode[],
  draggedId: SidebarItemId,
  targetParentId: SidebarItemId,
): boolean {
  if (draggedId === targetParentId) return false;
  const draggedLoc = findItemLocation(layout, draggedId);
  if (!draggedLoc) return false;
  // Enforce max 1 nesting level: a parent that already owns children cannot be nested inside another item
  if (draggedLoc.kind === 'root' && draggedLoc.hasChildren) return false;
  // Target must be a root item
  const targetLoc = findItemLocation(layout, targetParentId);
  return targetLoc?.kind === 'root';
}

export function applySidebarDrop(
  layout: readonly SidebarNode[],
  draggedId: SidebarItemId,
  target: SidebarDropTarget,
): { next: SidebarNode[]; changed: boolean; expandedParentId?: SidebarItemId } {
  if (draggedId === target.targetId) {
    return { next: cloneSidebarLayout(layout), changed: false };
  }

  const draggedLoc = findItemLocation(layout, draggedId);
  if (!draggedLoc) {
    return { next: cloneSidebarLayout(layout), changed: false };
  }

  const draggedHasChildren = draggedLoc.kind === 'root' && draggedLoc.hasChildren;

  // Reject nesting a parent item inside another root or inside a submenu
  if (draggedHasChildren && (target.mode === 'inside' || target.parentId !== null)) {
    return { next: cloneSidebarLayout(layout), changed: false };
  }

  // Reject dropping a parent onto one of its own children
  if (draggedLoc.kind === 'root' && target.parentId === draggedId) {
    return { next: cloneSidebarLayout(layout), changed: false };
  }

  const next = cloneSidebarLayout(layout);

  // Extract dragged node (keeping its children if it was a root node)
  let extracted: SidebarNode;
  if (draggedLoc.kind === 'root') {
    const [removed] = next.splice(draggedLoc.rootIndex, 1);
    extracted = removed;
  } else {
    next[draggedLoc.rootIndex].children.splice(draggedLoc.childIndex, 1);
    extracted = { id: draggedId, children: [] };
  }

  let expandedParentId: SidebarItemId | undefined;

  if (target.mode === 'inside') {
    const parentNode = next.find((n) => n.id === target.targetId);
    if (!parentNode) {
      return { next: cloneSidebarLayout(layout), changed: false };
    }
    parentNode.children.push(extracted.id);
    expandedParentId = parentNode.id;
  } else if (target.parentId !== null) {
    const parentNode = next.find((n) => n.id === target.parentId);
    if (!parentNode) {
      return { next: cloneSidebarLayout(layout), changed: false };
    }
    const idx = parentNode.children.indexOf(target.targetId);
    if (idx === -1) {
      parentNode.children.push(extracted.id);
    } else {
      const insertAt = target.mode === 'before' ? idx : idx + 1;
      parentNode.children.splice(insertAt, 0, extracted.id);
    }
    expandedParentId = parentNode.id;
  } else {
    const idx = next.findIndex((n) => n.id === target.targetId);
    if (idx === -1) {
      next.push(extracted);
    } else {
      const insertAt = target.mode === 'before' ? idx : idx + 1;
      next.splice(insertAt, 0, extracted);
    }
  }

  const changed = JSON.stringify(next) !== JSON.stringify(layout);
  return { next, changed, expandedParentId: changed ? expandedParentId : undefined };
}

export function isNoOpSidebarDrop(
  layout: readonly SidebarNode[],
  draggedId: SidebarItemId,
  target: SidebarDropTarget,
): boolean {
  return !applySidebarDrop(layout, draggedId, target).changed;
}

export function moveSidebarItemByKeyboard(
  layout: readonly SidebarNode[],
  id: SidebarItemId,
  direction: 'up' | 'down' | 'in' | 'out',
  allowedSet: ReadonlySet<SidebarItemId>,
): { next: SidebarNode[]; changed: boolean; expandedParentId?: SidebarItemId } {
  const loc = findItemLocation(layout, id);
  if (!loc) return { next: cloneSidebarLayout(layout), changed: false };

  if (direction === 'in') {
    if (loc.kind !== 'root' || loc.hasChildren) {
      return { next: cloneSidebarLayout(layout), changed: false };
    }
    // Find previous visible root item
    for (let i = loc.rootIndex - 1; i >= 0; i -= 1) {
      const candidate = layout[i];
      if (allowedSet.has(candidate.id)) {
        return applySidebarDrop(layout, id, {
          targetId: candidate.id,
          parentId: null,
          mode: 'inside',
        });
      }
    }
    return { next: cloneSidebarLayout(layout), changed: false };
  }

  if (direction === 'out') {
    if (loc.kind !== 'child') {
      return { next: cloneSidebarLayout(layout), changed: false };
    }
    return applySidebarDrop(layout, id, {
      targetId: loc.parentId,
      parentId: null,
      mode: 'after',
    });
  }

  if (loc.kind === 'root') {
    const visibleRoots = layout.filter((n) => allowedSet.has(n.id));
    const visIdx = visibleRoots.findIndex((n) => n.id === id);
    const swapIdx = direction === 'up' ? visIdx - 1 : visIdx + 1;
    if (visIdx === -1 || swapIdx < 0 || swapIdx >= visibleRoots.length) {
      return { next: cloneSidebarLayout(layout), changed: false };
    }
    const targetRoot = visibleRoots[swapIdx];
    return applySidebarDrop(layout, id, {
      targetId: targetRoot.id,
      parentId: null,
      mode: direction === 'up' ? 'before' : 'after',
    });
  }

  // Child moving up/down within its parent
  const parentNode = layout[loc.rootIndex];
  const visibleChildren = parentNode.children.filter((c) => allowedSet.has(c));
  const visIdx = visibleChildren.findIndex((c) => c === id);
  const swapIdx = direction === 'up' ? visIdx - 1 : visIdx + 1;
  if (visIdx === -1 || swapIdx < 0 || swapIdx >= visibleChildren.length) {
    return { next: cloneSidebarLayout(layout), changed: false };
  }
  const targetChild = visibleChildren[swapIdx];
  return applySidebarDrop(layout, id, {
    targetId: targetChild,
    parentId: parentNode.id,
    mode: direction === 'up' ? 'before' : 'after',
  });
}
