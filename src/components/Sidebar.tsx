import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  type Component,
  type JSX,
} from 'solid-js';
import { notifySuccess } from '../data/errorStore';
import {
  DEFAULT_SIDEBAR_LAYOUT,
  applySidebarDrop,
  canNestItem,
  cloneSidebarLayout,
  findItemLocation,
  isDefaultSidebarLayout,
  isNoOpSidebarDrop,
  loadSidebarLayout,
  moveSidebarItemByKeyboard,
  saveSidebarLayout,
  type SidebarDropMode,
  type SidebarDropTarget,
  type SidebarItemId,
  type SidebarNode,
} from '../data/sidebarLayout';
import {
  canManageOrders,
  canManageTags,
  canManageUsers,
  type UserRole,
} from '../services/authClient';
import {
  ChevronRightIcon,
  CloseIcon,
  GalleryIcon,
  HomeIcon,
  OrdersIcon,
  PostsIcon,
  RefreshIcon,
  ServicesIcon,
  SettingsIcon,
  TagsIcon,
  TrashIcon,
  UserIcon,
  ViewSiteIcon,
} from './Icons';

export type NavSectionId =
  | 'dashboard'
  | 'view-site'
  | 'posts'
  | 'orders'
  | 'services'
  | 'tags'
  | 'gallery'
  | 'users'
  | 'settings'
  | 'trash'
  | 'account';

export type PostsSubId =
  | 'all'
  | 'drafts'
  | 'scheduled'
  | 'published';

interface SidebarProps {
  activeNav: NavSectionId;
  userId?: string;
  userRole: UserRole;
  minimized?: boolean;
  mobileOpen: boolean;
  onSelectNav: (nav: NavSectionId) => void;
  onNewPost: () => void;
  onCloseMobile: () => void;
}

interface SidebarItemMeta {
  label: string;
  icon: () => JSX.Element;
}

const SIDEBAR_ITEMS: Record<SidebarItemId, SidebarItemMeta> = {
  dashboard: { label: 'Dasbor', icon: () => <HomeIcon size={18} /> },
  'view-site': { label: 'Lihat situs', icon: () => <ViewSiteIcon size={18} /> },
  posts: { label: 'Postingan', icon: () => <PostsIcon size={18} /> },
  orders: { label: 'Pesanan', icon: () => <OrdersIcon size={18} /> },
  services: { label: 'Produk / Jasa', icon: () => <ServicesIcon size={18} /> },
  tags: { label: 'Kategori', icon: () => <TagsIcon size={18} /> },
  gallery: { label: 'Galeri', icon: () => <GalleryIcon size={18} /> },
  users: { label: 'Pengguna', icon: () => <UserIcon size={18} /> },
  settings: { label: 'Pengaturan', icon: () => <SettingsIcon size={18} /> },
  trash: { label: 'Tempat Sampah', icon: () => <TrashIcon size={18} /> },
};

const HOLD_DELAY_MS = 220;
const MOUSE_DRAG_THRESHOLD_PX = 6;
const TOUCH_CANCEL_THRESHOLD_PX = 10;
const AUTO_SCROLL_EDGE_PX = 36;
const AUTO_SCROLL_MAX_SPEED = 420;

export const Sidebar: Component<SidebarProps> = (props) => {
  const [isScrolling, setIsScrolling] = createSignal(false);
  const [layout, setLayout] = createSignal<SidebarNode[]>(
    loadSidebarLayout(props.userId ?? 'default'),
  );
  const [expandedParents, setExpandedParents] = createSignal<Record<string, boolean>>({
    posts: true,
    orders: true,
  });

  // Drag-and-drop reactive state
  const [draggingId, setDraggingId] = createSignal<SidebarItemId | null>(null);
  const [dropTarget, setDropTarget] = createSignal<SidebarDropTarget | null>(null);
  const [dragPos, setDragPos] = createSignal<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragWidth, setDragWidth] = createSignal<number>(216);
  const [liveAnnouncement, setLiveAnnouncement] = createSignal('');

  let scrollRef: HTMLDivElement | undefined;
  let navRef: HTMLElement | undefined;
  let scrollHideTimer: number | undefined;
  let suppressClickTimer: number | undefined;
  let suppressNextClick = false;
  let announceTimer: number | undefined;

  // Reload per-user sidebar layout when active user changes
  createEffect(() => {
    const uid = props.userId ?? 'default';
    setLayout(loadSidebarLayout(uid));
  });

  const allowedIds = createMemo<Set<SidebarItemId>>(() => {
    const set = new Set<SidebarItemId>(['dashboard', 'view-site', 'posts', 'gallery', 'trash']);
    if (canManageTags(props.userRole)) {
      set.add('tags');
    }
    if (canManageOrders(props.userRole)) {
      set.add('orders');
      set.add('services');
    }
    if (canManageUsers(props.userRole)) {
      set.add('users');
      set.add('settings');
    }
    return set;
  });

  // Build visible tree while respecting RBAC (if a parent is hidden by role, promote permitted children)
  const visibleNodes = createMemo<SidebarNode[]>(() => {
    const allowed = allowedIds();
    const result: SidebarNode[] = [];
    for (const node of layout()) {
      const permittedChildren = node.children.filter((c) => allowed.has(c));
      if (allowed.has(node.id)) {
        result.push({ id: node.id, children: permittedChildren });
      } else {
        for (const childId of permittedChildren) {
          result.push({ id: childId, children: [] });
        }
      }
    }
    return result;
  });

  const hasCustomLayout = createMemo(() => !isDefaultSidebarLayout(layout()));

  // Auto-expand the parent group whenever an active submenu item is selected (e.g. from Dashboard shortcuts)
  createEffect(() => {
    const active = props.activeNav;
    if (active === 'account') return;
    const loc = findItemLocation(layout(), active);
    if (loc && loc.kind === 'child') {
      setExpandedParents((prev) => (prev[loc.parentId] === true ? prev : { ...prev, [loc.parentId]: true }));
    }
  });

  const isParentExpanded = (parentId: SidebarItemId) => expandedParents()[parentId] ?? true;

  const toggleParentExpanded = (parentId: SidebarItemId) => {
    setExpandedParents((prev) => ({
      ...prev,
      [parentId]: !(prev[parentId] ?? true),
    }));
  };

  const announce = (message: string) => {
    window.clearTimeout(announceTimer);
    setLiveAnnouncement('');
    announceTimer = window.setTimeout(() => {
      setLiveAnnouncement(message);
    }, 40);
  };

  const commitLayout = (
    next: SidebarNode[],
    expandedParentId?: SidebarItemId,
    message?: string,
  ) => {
    setLayout(next);
    saveSidebarLayout(props.userId ?? 'default', next);
    if (expandedParentId) {
      setExpandedParents((prev) => ({ ...prev, [expandedParentId]: true }));
    }
    if (message) {
      announce(message);
    }
  };

  const handleResetLayout = () => {
    const reset = cloneSidebarLayout(DEFAULT_SIDEBAR_LAYOUT);
    commitLayout(reset, 'posts', 'Susunan menu sidebar dikembalikan ke default.');
    notifySuccess('Susunan menu sidebar dikembalikan ke default.');
  };

  // --- Pointer-based click-and-hold / drag-and-drop ---
  interface PendingPointerSession {
    id: SidebarItemId;
    pointerId: number;
    pointerType: string;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    width: number;
    lastClientX: number;
    lastClientY: number;
    activated: boolean;
    holdTimer: number | undefined;
    rafId: number | undefined;
    lastFrameTime: number;
  }

  let dragSession: PendingPointerSession | null = null;

  const computeDropTarget = (
    draggedId: SidebarItemId,
    clientY: number,
  ): SidebarDropTarget | null => {
    if (!navRef) return null;
    const elements = Array.from(
      navRef.querySelectorAll<HTMLElement>('[data-nav-drop-id]'),
    );
    const currentLayout = layout();
    const draggedLoc = findItemLocation(currentLayout, draggedId);
    const draggedHasChildren = draggedLoc?.kind === 'root' && draggedLoc.hasChildren;

    const candidates: {
      id: SidebarItemId;
      parentId: SidebarItemId | null;
      rect: DOMRect;
    }[] = [];

    for (const el of elements) {
      const id = el.dataset.navDropId as SidebarItemId | undefined;
      if (!id || id === draggedId) continue;
      const parentAttr = el.dataset.navParentId;
      const parentId = parentAttr ? (parentAttr as SidebarItemId) : null;
      // Do not allow dropping a parent onto its own child
      if (parentId === draggedId) continue;
      // Do not allow a parent with children to drop into any submenu slot
      if (draggedHasChildren && parentId !== null) continue;
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0) continue;
      candidates.push({ id, parentId, rect });
    }

    if (candidates.length === 0) return null;

    // Find the candidate under clientY, or clamp to first/last
    let chosen = candidates[candidates.length - 1];
    if (clientY <= candidates[0].rect.top) {
      chosen = candidates[0];
    } else {
      for (let i = 0; i < candidates.length; i += 1) {
        const c = candidates[i];
        const next = candidates[i + 1];
        if (clientY <= c.rect.bottom) {
          chosen = c;
          break;
        }
        if (next && clientY < next.rect.top) {
          // Pointer is in the gap between c and next
          const midGap = (c.rect.bottom + next.rect.top) / 2;
          chosen = clientY < midGap ? c : next;
          break;
        }
      }
    }

    const relY = Math.max(0, Math.min(1, (clientY - chosen.rect.top) / chosen.rect.height));
    let mode: SidebarDropMode;

    if (chosen.parentId === null) {
      if (canNestItem(currentLayout, draggedId, chosen.id)) {
        if (relY < 0.27) {
          mode = 'before';
        } else if (relY > 0.73) {
          mode = 'after';
        } else {
          mode = 'inside';
        }
      } else {
        mode = relY < 0.5 ? 'before' : 'after';
      }
    } else {
      mode = relY < 0.5 ? 'before' : 'after';
    }

    const candidate: SidebarDropTarget = {
      targetId: chosen.id,
      parentId: chosen.parentId,
      mode,
    };

    if (isNoOpSidebarDrop(currentLayout, draggedId, candidate)) {
      return null;
    }

    return candidate;
  };

  const stopAutoScrollLoop = () => {
    if (dragSession?.rafId !== undefined) {
      window.cancelAnimationFrame(dragSession.rafId);
      dragSession.rafId = undefined;
    }
  };

  const runAutoScrollFrame = (now: number) => {
    if (!dragSession || !dragSession.activated) return;
    const container = scrollRef;
    if (container) {
      const dt = Math.min(0.05, (now - dragSession.lastFrameTime) / 1000);
      dragSession.lastFrameTime = now;
      const rect = container.getBoundingClientRect();
      const edge = Math.min(AUTO_SCROLL_EDGE_PX, rect.height / 3);
      let delta = 0;

      if (dragSession.lastClientY < rect.top + edge) {
        const ratio = Math.min(1.5, (rect.top + edge - dragSession.lastClientY) / edge);
        delta = -AUTO_SCROLL_MAX_SPEED * ratio * dt;
      } else if (dragSession.lastClientY > rect.bottom - edge) {
        const ratio = Math.min(1.5, (dragSession.lastClientY - (rect.bottom - edge)) / edge);
        delta = AUTO_SCROLL_MAX_SPEED * ratio * dt;
      }

      if (delta !== 0) {
        const prevTop = container.scrollTop;
        container.scrollTop = prevTop + delta;
        if (container.scrollTop !== prevTop) {
          setDropTarget(computeDropTarget(dragSession.id, dragSession.lastClientY));
        }
      }
    }

    dragSession.rafId = window.requestAnimationFrame(runAutoScrollFrame);
  };

  const detachDragListeners = () => {
    document.removeEventListener('pointermove', handleDocumentPointerMove);
    document.removeEventListener('pointerup', handleDocumentPointerUp);
    document.removeEventListener('pointercancel', handleDocumentPointerCancel);
    document.removeEventListener('keydown', handleDocumentKeyDown);
  };

  const cleanupDragSession = () => {
    if (dragSession) {
      window.clearTimeout(dragSession.holdTimer);
      stopAutoScrollLoop();
      dragSession = null;
    }
    detachDragListeners();
    document.documentElement.classList.remove('is-dragging-nav');
    setDraggingId(null);
    setDropTarget(null);
  };

  const activateDrag = () => {
    if (!dragSession || dragSession.activated) return;
    dragSession.activated = true;
    window.clearTimeout(dragSession.holdTimer);
    dragSession.holdTimer = undefined;
    document.documentElement.classList.add('is-dragging-nav');
    setDraggingId(dragSession.id);
    setDragWidth(dragSession.width);
    setDragPos({
      x: dragSession.lastClientX - dragSession.offsetX,
      y: dragSession.lastClientY - dragSession.offsetY,
    });
    setDropTarget(computeDropTarget(dragSession.id, dragSession.lastClientY));
    dragSession.lastFrameTime = performance.now();
    dragSession.rafId = window.requestAnimationFrame(runAutoScrollFrame);
    announce(
      `Memindahkan menu ${SIDEBAR_ITEMS[dragSession.id].label}. Geser ke atas atau bawah untuk ubah urutan, atau ke tengah menu utama lain untuk menjadikannya submenu. Tekan Escape untuk batal.`,
    );
  };

  const handleDocumentPointerMove = (e: PointerEvent) => {
    if (!dragSession || e.pointerId !== dragSession.pointerId) return;
    dragSession.lastClientX = e.clientX;
    dragSession.lastClientY = e.clientY;

    if (!dragSession.activated) {
      const dist = Math.hypot(e.clientX - dragSession.startX, e.clientY - dragSession.startY);
      if (dragSession.pointerType === 'touch') {
        if (dist > TOUCH_CANCEL_THRESHOLD_PX) {
          // Let native touch scroll happen if user swiped before hold threshold
          cleanupDragSession();
        }
        return;
      }
      if (dist >= MOUSE_DRAG_THRESHOLD_PX) {
        activateDrag();
      }
      return;
    }

    if (e.cancelable) {
      e.preventDefault();
    }
    setDragPos({
      x: e.clientX - dragSession.offsetX,
      y: e.clientY - dragSession.offsetY,
    });
    setDropTarget(computeDropTarget(dragSession.id, e.clientY));
  };

  const handleDocumentPointerUp = (e: PointerEvent) => {
    if (!dragSession || e.pointerId !== dragSession.pointerId) return;
    const wasActivated = dragSession.activated;
    const draggedId = dragSession.id;
    const currentDrop = dropTarget();

    cleanupDragSession();

    if (wasActivated) {
      suppressNextClick = true;
      window.clearTimeout(suppressClickTimer);
      suppressClickTimer = window.setTimeout(() => {
        suppressNextClick = false;
      }, 120);

      if (currentDrop) {
        const res = applySidebarDrop(layout(), draggedId, currentDrop);
        if (res.changed) {
          const itemLabel = SIDEBAR_ITEMS[draggedId].label;
          const targetLabel = SIDEBAR_ITEMS[currentDrop.targetId].label;
          const msg =
            currentDrop.mode === 'inside'
              ? `${itemLabel} dimasukkan ke dalam menu ${targetLabel}.`
              : currentDrop.parentId
                ? `${itemLabel} dipindahkan di dalam submenu ${SIDEBAR_ITEMS[currentDrop.parentId].label}.`
                : `${itemLabel} dipindahkan ${currentDrop.mode === 'before' ? 'sebelum' : 'sesudah'} ${targetLabel}.`;
          commitLayout(res.next, res.expandedParentId, msg);
        }
      }
    }
  };

  const handleDocumentPointerCancel = (e: PointerEvent) => {
    if (!dragSession || e.pointerId !== dragSession.pointerId) return;
    const wasActivated = dragSession.activated;
    cleanupDragSession();
    if (wasActivated) {
      announce('Pemindahan menu dibatalkan.');
    }
  };

  const handleDocumentKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && dragSession?.activated) {
      e.preventDefault();
      cleanupDragSession();
      announce('Pemindahan menu dibatalkan.');
    }
  };

  const startPointerWatch = (id: SidebarItemId, e: PointerEvent) => {
    // Only primary mouse button / single active pointer
    if (e.button !== 0 || dragSession) return;
    // Ignore clicks on chevron expand/collapse trigger
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('[data-nav-chevron]')) return;

    const btnEl = e.currentTarget as HTMLElement;
    const rect = btnEl.getBoundingClientRect();

    dragSession = {
      id,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      width: Math.max(160, Math.min(rect.width, 232)),
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      activated: false,
      holdTimer: window.setTimeout(() => {
        activateDrag();
      }, HOLD_DELAY_MS),
      rafId: undefined,
      lastFrameTime: performance.now(),
    };

    document.addEventListener('pointermove', handleDocumentPointerMove, { passive: false });
    document.addEventListener('pointerup', handleDocumentPointerUp);
    document.addEventListener('pointercancel', handleDocumentPointerCancel);
    document.addEventListener('keydown', handleDocumentKeyDown);
  };

  const handleItemKeyDown = (id: SidebarItemId, e: KeyboardEvent) => {
    if (!e.altKey) return;
    let dir: 'up' | 'down' | 'in' | 'out' | null = null;
    if (e.key === 'ArrowUp') dir = 'up';
    else if (e.key === 'ArrowDown') dir = 'down';
    else if (e.key === 'ArrowRight') dir = 'in';
    else if (e.key === 'ArrowLeft') dir = 'out';
    if (!dir) return;

    e.preventDefault();
    const res = moveSidebarItemByKeyboard(layout(), id, dir, allowedIds());
    if (!res.changed) return;

    const label = SIDEBAR_ITEMS[id].label;
    const msg =
      dir === 'in' && res.expandedParentId
        ? `${label} dimasukkan ke dalam menu ${SIDEBAR_ITEMS[res.expandedParentId].label}.`
        : dir === 'out'
          ? `${label} dikeluarkan menjadi menu utama.`
          : `${label} dipindahkan ke ${dir === 'up' ? 'atas' : 'bawah'}.`;

    commitLayout(res.next, res.expandedParentId, msg);

    window.requestAnimationFrame(() => {
      const movedBtn = navRef?.querySelector<HTMLButtonElement>(`[data-nav-drop-id="${id}"]`);
      if (movedBtn) {
        movedBtn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        movedBtn.focus({ preventScroll: true });
      }
    });
  };

  const handleSidebarScroll = () => {
    setIsScrolling(true);
    window.clearTimeout(scrollHideTimer);
    scrollHideTimer = window.setTimeout(() => {
      setIsScrolling(false);
    }, 700);
  };

  onCleanup(() => {
    window.clearTimeout(scrollHideTimer);
    window.clearTimeout(suppressClickTimer);
    window.clearTimeout(announceTimer);
    cleanupDragSession();
  });

  const navItemClass = (active: boolean, nestTarget: boolean, isDragged: boolean) =>
    `nav-item group w-full flex items-center gap-[11px] rounded-[var(--radius-control)] border-0 text-left text-[13.5px] transition-all duration-150 ${
      nestTarget
        ? 'is-nest-target font-semibold'
        : active
          ? 'is-active bg-[var(--nav-active-bg)] text-[var(--text-primary)] font-semibold shadow-[var(--shadow-active-nav)]'
          : 'bg-transparent text-[var(--menu-item-text)] font-medium hover:bg-[var(--menu-item-hover)] hover:text-[var(--text-primary)]'
    } ${isDragged ? 'opacity-40' : ''}`;

  const renderDropLine = (id: SidebarItemId, position: 'before' | 'after') => {
    const dt = dropTarget();
    if (!dt || dt.targetId !== id || dt.mode !== position) return null;
    return (
      <span
        class={`sidebar-drop-line ${position === 'before' ? 'is-before' : 'is-after'}`}
        aria-hidden="true"
      />
    );
  };

  return (
    <>
      <div
        class={`sidebar-backdrop ${props.mobileOpen ? 'is-open' : ''}`}
        onClick={props.onCloseMobile}
      />

      <aside
        class={`sidebar shrink-0 bg-[var(--sidebar-bg)] border-r border-[var(--border-subtle)] flex flex-col justify-between select-none ${
          props.mobileOpen ? 'is-open' : ''
        } ${props.minimized ? 'is-minimized' : ''}`}
        aria-label="Navigasi utama"
      >
        <div
          ref={scrollRef}
          class={`sidebar-scroll flex-1 overflow-y-auto ${
            isScrolling() ? 'is-scrolling' : ''
          }`}
          onScroll={handleSidebarScroll}
        >
          <nav
            ref={navRef}
            class="nav-group flex flex-col gap-1"
            aria-label="Menu utama"
          >
            <For each={visibleNodes()}>
              {(node) => {
                const meta = () => SIDEBAR_ITEMS[node.id];
                const hasChildren = () => node.children.length > 0;
                const isOpen = () => isParentExpanded(node.id);
                const isActive = () => props.activeNav === node.id;
                const isDragged = () => draggingId() === node.id;
                const isNestTarget = () => {
                  const dt = dropTarget();
                  return dt?.targetId === node.id && dt.mode === 'inside';
                };

                return (
                  <div class="sidebar-nav-row flex flex-col">
                    {renderDropLine(node.id, 'before')}

                    <button
                      type="button"
                      data-nav-drop-id={node.id}
                      class={navItemClass(isActive(), isNestTarget(), isDragged())}
                      aria-label={meta().label}
                      aria-expanded={hasChildren() ? isOpen() : undefined}
                      title="Klik untuk buka · Tahan & geser untuk atur posisi atau kelompokkan menu"
                      onPointerDown={(e) => startPointerWatch(node.id, e)}
                      onKeyDown={(e) => handleItemKeyDown(node.id, e)}
                      onClick={() => {
                        if (suppressNextClick) return;
                        if (hasChildren()) {
                          if (props.activeNav === node.id) {
                            toggleParentExpanded(node.id);
                          } else {
                            setExpandedParents((prev) => ({ ...prev, [node.id]: true }));
                            props.onSelectNav(node.id);
                          }
                        } else {
                          props.onSelectNav(node.id);
                        }
                      }}
                    >
                      <span
                        class={`nav-icon inline-flex items-center justify-center w-[22px] h-[22px] shrink-0 ${
                          isActive() || isNestTarget()
                            ? 'text-[var(--text-primary)]'
                            : 'text-[#4b4f5e] dark:text-zinc-400 group-hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {meta().icon()}
                      </span>
                      <span class="nav-label truncate">{meta().label}</span>

                      <Show
                        when={isNestTarget()}
                        fallback={
                          <Show when={hasChildren()}>
                            <span
                              data-nav-chevron="true"
                              class="posts-add-btn ml-auto inline-flex items-center justify-center w-5 h-5 shrink-0 text-[#525866] dark:text-zinc-400 group-hover:text-[var(--text-primary)]"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleParentExpanded(node.id);
                              }}
                            >
                              <ChevronRightIcon
                                size={15}
                                class={`transition-transform duration-150 ${isOpen() ? 'rotate-90' : ''}`}
                              />
                            </span>
                          </Show>
                        }
                      >
                        <span class="ml-auto inline-flex items-center px-1.5 py-0.5 rounded-[var(--radius-compact)] bg-[var(--brand-primary)] text-white text-[10.5px] font-semibold leading-none shrink-0">
                          Masuk
                        </span>
                      </Show>
                    </button>

                    <Show when={hasChildren() && isOpen()}>
                      <div
                        class="posts-submenu my-1 ml-[23px] pl-3.5 border-l border-[var(--tree-line)] flex-col gap-0.5"
                        role="group"
                        aria-label={`Submenu ${meta().label}`}
                      >
                        <For each={node.children}>
                          {(childId) => {
                            const childMeta = () => SIDEBAR_ITEMS[childId];
                            const isChildActive = () => props.activeNav === childId;
                            const isChildDragged = () =>
                              draggingId() === childId || draggingId() === node.id;

                            return (
                              <div class="sidebar-nav-row">
                                {renderDropLine(childId, 'before')}
                                <button
                                  type="button"
                                  data-nav-drop-id={childId}
                                  data-nav-parent-id={node.id}
                                  class={`w-full flex items-center justify-between gap-2 px-2.5 py-[7px] rounded-[var(--radius-compact)] border-0 text-left text-[13.5px] transition-all duration-150 ${
                                    isChildActive()
                                      ? 'bg-[var(--nav-active-bg)] text-[var(--text-primary)] font-semibold shadow-[var(--shadow-active-nav)]'
                                      : 'bg-transparent text-[var(--menu-item-icon)] font-normal hover:bg-[var(--menu-item-hover)] hover:text-[var(--text-primary)]'
                                  } ${isChildDragged() ? 'opacity-40' : ''}`}
                                  title="Klik untuk buka · Tahan & geser untuk keluarkan atau pindahkan menu"
                                  onPointerDown={(e) => startPointerWatch(childId, e)}
                                  onKeyDown={(e) => handleItemKeyDown(childId, e)}
                                  onClick={() => {
                                    if (suppressNextClick) return;
                                    props.onSelectNav(childId);
                                  }}
                                >
                                  <span class="truncate">{childMeta().label}</span>
                                </button>
                                {renderDropLine(childId, 'after')}
                              </div>
                            );
                          }}
                        </For>
                      </div>
                    </Show>

                    {renderDropLine(node.id, 'after')}
                  </div>
                );
              }}
            </For>
          </nav>
        </div>

        <Show when={hasCustomLayout()}>
          <div class="sidebar-reset-wrap">
            <button
              type="button"
              class="sidebar-reset-btn w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-compact)] border border-[var(--border-subtle)] bg-transparent text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--menu-item-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              aria-label="Reset urutan menu"
              title="Reset urutan menu"
              onClick={handleResetLayout}
            >
              <span class="sidebar-reset-icon inline-flex items-center justify-center shrink-0">
                <RefreshIcon size={15} />
              </span>
              <span class="sidebar-reset-label truncate">Reset urutan menu</span>
            </button>
          </div>
        </Show>

        <div class="mobile-drawer-close-wrap">
          <button
            type="button"
            class="mobile-drawer-close-btn"
            aria-label="Tutup menu navigasi"
            onClick={props.onCloseMobile}
          >
            <CloseIcon size={20} />
          </button>
        </div>

        {/* Screen-reader live region for drag & keyboard reorder announcements */}
        <span class="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {liveAnnouncement()}
        </span>
      </aside>

      {/* Floating pointer-following drag preview */}
      <Show when={draggingId()}>
        {(activeDragId) => {
          const meta = () => SIDEBAR_ITEMS[activeDragId()];
          return (
            <div
              class="sidebar-drag-ghost"
              aria-hidden="true"
              style={{
                width: `${dragWidth()}px`,
                transform: `translate3d(${dragPos().x}px, ${dragPos().y}px, 0) scale(1.02)`,
              }}
            >
              <span class="inline-flex items-center justify-center w-[22px] h-[22px] shrink-0 text-[var(--brand-primary)]">
                {meta().icon()}
              </span>
              <span class="truncate">{meta().label}</span>
            </div>
          );
        }}
      </Show>
    </>
  );
};
