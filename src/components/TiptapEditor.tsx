import { computePosition, flip, offset, shift, size } from '@floating-ui/dom';
import { Editor } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import StarterKit from '@tiptap/starter-kit';
import {
  For,
  Show,
  createEffect,
  createSignal,
  onCleanup,
  onMount,
  type Component,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { CheckIcon, ChevronDownIcon, TrashIcon } from './Icons';
import { ImagePickerModal } from './ImagePickerModal';

export interface OutlineHeading {
  level: number;
  text: string;
  pos: number;
}

interface TiptapEditorProps {
  initialContent: string;
  onChange: (html: string, plainText: string) => void;
  onHeadingsChange?: (headings: OutlineHeading[]) => void;
  onReady?: (controls: {
    focusHeading: (pos: number) => void;
    setContent: (html: string) => void;
    getPlainText: () => string;
  }) => void;
}

interface SlashCommandItem {
  id: string;
  label: string;
  desc: string;
  badge: string;
  run: (editor: Editor) => void;
}

const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: 'h1',
    label: 'Judul Besar',
    desc: 'Judul bagian utama',
    badge: 'H1',
    run: (ed) => ed.chain().focus().toggleHeading({ level: 1 }).run(),
  },
  {
    id: 'h2',
    label: 'Subjudul',
    desc: 'Subjudul bagian',
    badge: 'H2',
    run: (ed) => ed.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    id: 'h3',
    label: 'Subjudul Kecil',
    desc: 'Subjudul tingkat lanjut',
    badge: 'H3',
    run: (ed) => ed.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    id: 'bullet',
    label: 'Daftar Poin',
    desc: 'Daftar tidak berurutan',
    badge: '•',
    run: (ed) => ed.chain().focus().toggleBulletList().run(),
  },
  {
    id: 'ordered',
    label: 'Daftar Bernomor',
    desc: 'Daftar berurutan 1, 2, 3',
    badge: '1.',
    run: (ed) => ed.chain().focus().toggleOrderedList().run(),
  },
  {
    id: 'quote',
    label: 'Kutipan',
    desc: 'Sorot pernyataan penting',
    badge: '“”',
    run: (ed) => ed.chain().focus().toggleBlockquote().run(),
  },
  {
    id: 'code',
    label: 'Blok Kode',
    desc: 'Potongan kode terformat',
    badge: '</>',
    run: (ed) => ed.chain().focus().toggleCodeBlock().run(),
  },
  {
    id: 'table',
    label: 'Tabel',
    desc: 'Sisipkan tabel 3×3 dengan header',
    badge: '▦',
    run: (ed) =>
      ed.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  {
    id: 'hr',
    label: 'Garis Pemisah',
    desc: 'Pembatas antar bagian',
    badge: '—',
    run: (ed) => ed.chain().focus().setHorizontalRule().run(),
  },
];

export const TiptapEditor: Component<TiptapEditorProps> = (props) => {
  let mountRef: HTMLDivElement | undefined;
  let toolbarRef: HTMLDivElement | undefined;
  let slashMenuRef: HTMLDivElement | undefined;
  let headingTriggerRef: HTMLButtonElement | undefined;
  let headingMenuRef: HTMLDivElement | undefined;
  let tableTriggerRef: HTMLButtonElement | undefined;
  let tableMenuRef: HTMLDivElement | undefined;

  const [editor, setEditor] = createSignal<Editor | null>(null);
  const [tick, setTick] = createSignal(0);
  const [slashOpen, setSlashOpen] = createSignal(false);
  const [slashFilter, setSlashFilter] = createSignal('');
  const [slashCoords, setSlashCoords] = createSignal<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });
  const [slashActiveIndex, setSlashActiveIndex] = createSignal(0);
  const [headingMenuOpen, setHeadingMenuOpen] = createSignal(false);
  const [headingCoords, setHeadingCoords] = createSignal<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });
  const [tableMenuOpen, setTableMenuOpen] = createSignal(false);
  const [tableCoords, setTableCoords] = createSignal<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });
  const [tableHoverRows, setTableHoverRows] = createSignal(0);
  const [tableHoverCols, setTableHoverCols] = createSignal(0);
  const [tableWithHeader, setTableWithHeader] = createSignal(true);
  const [linkPopoverOpen, setLinkPopoverOpen] = createSignal(false);
  const [linkUrl, setLinkUrl] = createSignal('');
  const [imagePickerOpen, setImagePickerOpen] = createSignal(false);

  const [wordCount, setWordCount] = createSignal(0);
  const [charCount, setCharCount] = createSignal(0);
  const [readMinutes, setReadMinutes] = createSignal(0);

  const updateStats = (plainText: string) => {
    const trimmed = plainText.trim();
    const chars = trimmed.length;
    const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
    setCharCount(chars);
    setWordCount(words);
    setReadMinutes(words > 0 ? Math.max(1, Math.ceil(words / 200)) : 0);
  };

  const extractHeadings = (ed: Editor) => {
    if (!props.onHeadingsChange) return;
    const headings: OutlineHeading[] = [];
    ed.state.doc.descendants((node, pos) => {
      if (node.type.name === 'heading') {
        const text = node.textContent.trim();
        if (text) {
          headings.push({
            level: Number(node.attrs.level) || 2,
            text,
            pos,
          });
        }
      }
    });
    props.onHeadingsChange(headings);
  };

  const updateSlashMenuPosition = (ed: Editor) => {
    try {
      const { from } = ed.state.selection;
      const coords = ed.view.coordsAtPos(from);
      const virtualEl = {
        getBoundingClientRect: () => ({
          width: 0,
          height: Math.max(1, coords.bottom - coords.top),
          x: coords.left,
          y: coords.top,
          top: coords.top,
          left: coords.left,
          right: coords.right,
          bottom: coords.bottom,
        }),
      };

      const formRect = mountRef?.closest('form')?.getBoundingClientRect();
      const formTop = formRect ? formRect.top : 64;
      const toolbarBottom = toolbarRef ? toolbarRef.getBoundingClientRect().bottom : 0;
      const safeTop = Math.max(
        formTop + 8,
        toolbarBottom > formTop ? toolbarBottom + 8 : formTop + 8,
      );
      const safeBottom = formRect
        ? Math.max(12, window.innerHeight - formRect.bottom + 12)
        : 12;
      const padding = { top: safeTop, bottom: safeBottom, left: 12, right: 12 };

      if (!slashMenuRef) {
        setSlashCoords({
          left: Math.max(12, coords.left),
          top: Math.max(safeTop, coords.bottom + 6),
        });
        return;
      }

      void computePosition(virtualEl, slashMenuRef, {
        placement: 'bottom-start',
        strategy: 'fixed',
        middleware: [
          offset(6),
          flip({ padding, fallbackStrategy: 'bestFit' }),
          shift({ padding }),
          size({
            padding,
            apply({ availableHeight, elements }) {
              elements.floating.style.maxHeight = `${Math.max(
                140,
                Math.min(280, Math.floor(availableHeight)),
              )}px`;
            },
          }),
        ],
      }).then(({ x, y }) => {
        setSlashCoords({ left: x, top: Math.max(safeTop, y) });
      });
    } catch {
      // Ignore transient coordsAtPos errors while editor is updating
    }
  };

  const checkSlashTrigger = (ed: Editor) => {
    const { from } = ed.state.selection;
    const $from = ed.state.doc.resolve(from);
    const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc');
    const match = textBefore.match(/(?:^|\s)\/([a-zA-Z0-9]*)$/);
    if (match) {
      const nextFilter = match[1].toLowerCase();
      if (nextFilter !== slashFilter()) {
        setSlashActiveIndex(0);
      }
      setSlashFilter(nextFilter);
      setSlashOpen(true);
      updateSlashMenuPosition(ed);
    } else {
      setSlashOpen(false);
      setSlashFilter('');
      setSlashActiveIndex(0);
    }
  };

  const executeSlashCommand = (cmd: SlashCommandItem) => {
    const ed = editor();
    if (!ed) return;
    const { from } = ed.state.selection;
    const $from = ed.state.doc.resolve(from);
    const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc');
    const match = textBefore.match(/\/([a-zA-Z0-9]*)$/);
    if (match) {
      const deleteFrom = from - match[0].length;
      ed.chain().focus().deleteRange({ from: deleteFrom, to: from }).run();
    }
    cmd.run(ed);
    setSlashOpen(false);
    setSlashFilter('');
    setSlashActiveIndex(0);
  };

  const filteredSlashCommands = () => {
    const q = slashFilter();
    if (!q) return SLASH_COMMANDS;
    return SLASH_COMMANDS.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.desc.toLowerCase().includes(q),
    );
  };

  createEffect(() => {
    const isOpen = slashOpen() && filteredSlashCommands().length > 0;
    if (!isOpen) return;

    const reposition = () => {
      const ed = editor();
      if (ed) updateSlashMenuPosition(ed);
    };

    const raf = requestAnimationFrame(reposition);
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    onCleanup(() => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    });
  });

  onMount(() => {
    if (!mountRef) return;
    const ed = new Editor({
      element: mountRef,
      content: props.initialContent || '',
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
          trailingNode: false,
          link: {
            openOnClick: false,
            HTMLAttributes: {
              rel: 'noopener noreferrer nofollow',
              target: '_blank',
            },
          },
        }),
        TextAlign.configure({
          types: ['heading', 'paragraph'],
        }),
        Placeholder.configure({
          placeholder: "Mulai menulis, atau ketik '/' untuk perintah",
        }),
        Image.configure({
          inline: false,
          allowBase64: true,
        }),
        Table.configure({
          resizable: true,
        }),
        TableRow,
        TableHeader,
        TableCell,
      ],
      editorProps: {
        attributes: {
          class: 'tiptap-content outline-none',
        },
        handleKeyDown: (_view, event) => {
          if (slashOpen() && event.key === 'Escape') {
            setSlashOpen(false);
            return true;
          }
          if (slashOpen() && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            const list = filteredSlashCommands();
            if (list.length > 0) {
              event.preventDefault();
              setSlashActiveIndex((idx) =>
                event.key === 'ArrowDown'
                  ? (idx + 1) % list.length
                  : (idx - 1 + list.length) % list.length,
              );
              return true;
            }
          }
          if (slashOpen() && event.key === 'Enter') {
            const list = filteredSlashCommands();
            const picked = list[slashActiveIndex()] ?? list[0];
            if (picked) {
              event.preventDefault();
              executeSlashCommand(picked);
              return true;
            }
          }
          return false;
        },
      },
      onUpdate: ({ editor: instance }) => {
        setTick((t) => t + 1);
        const text = instance.getText();
        updateStats(text);
        props.onChange(instance.getHTML(), text);
        extractHeadings(instance);
        checkSlashTrigger(instance);
      },
      onSelectionUpdate: ({ editor: instance }) => {
        setTick((t) => t + 1);
        checkSlashTrigger(instance);
      },
      onTransaction: () => {
        setTick((t) => t + 1);
      },
    });

    setEditor(ed);
    updateStats(ed.getText());
    extractHeadings(ed);
    props.onReady?.({
      focusHeading: (pos: number) => {
        ed.chain().focus().setTextSelection(pos + 1).scrollIntoView().run();
      },
      setContent: (html: string) => {
        ed.commands.setContent(html || '', { emitUpdate: false });
        updateStats(ed.getText());
        extractHeadings(ed);
      },
      getPlainText: () => ed.getText(),
    });

    onCleanup(() => {
      ed.destroy();
    });
  });

  const isActive = (name: string, attrs?: Record<string, unknown>) => {
    tick();
    return editor()?.isActive(name, attrs) ?? false;
  };

  const allSelectedBlocksMatch = (
    ed: Editor,
    nodeName: string,
    attrs?: Record<string, unknown>,
  ) => {
    const { from, to } = ed.state.selection;
    let found = 0;
    let allMatch = true;
    ed.state.doc.nodesBetween(from, to, (node) => {
      if (!node.isTextblock) return;
      found += 1;
      if (node.type.name !== nodeName) {
        allMatch = false;
        return false;
      }
      if (attrs) {
        for (const [k, v] of Object.entries(attrs)) {
          if (node.attrs[k] !== v) {
            allMatch = false;
            return false;
          }
        }
      }
    });
    return found > 0 && allMatch;
  };

  const isBlockActive = (name: string, attrs?: Record<string, unknown>) => {
    tick();
    const ed = editor();
    if (!ed) return false;
    return ed.isActive(name, attrs) || allSelectedBlocksMatch(ed, name, attrs);
  };

  const handleToggleHeading = (level: 1 | 2 | 3) => {
    const ed = editor();
    if (!ed) return;
    if (ed.isActive('heading', { level }) || allSelectedBlocksMatch(ed, 'heading', { level })) {
      ed.chain().focus().setParagraph().run();
    } else {
      ed.chain().focus().setHeading({ level }).run();
    }
  };

  const handleToggleCodeBlock = () => {
    const ed = editor();
    if (!ed) return;
    if (ed.isActive('codeBlock') || allSelectedBlocksMatch(ed, 'codeBlock')) {
      ed.chain().focus().setParagraph().run();
    } else {
      ed.chain().focus().setCodeBlock().run();
    }
  };

  const activeHeadingKey = (): 'p' | 'h1' | 'h2' | 'h3' => {
    if (isBlockActive('heading', { level: 1 })) return 'h1';
    if (isBlockActive('heading', { level: 2 })) return 'h2';
    if (isBlockActive('heading', { level: 3 })) return 'h3';
    return 'p';
  };

  const activeHeadingLabel = () => {
    const key = activeHeadingKey();
    if (key === 'h1') return 'Heading 1';
    if (key === 'h2') return 'Heading 2';
    if (key === 'h3') return 'Heading 3';
    return 'Teks biasa';
  };

  const updateHeadingMenuPosition = () => {
    if (!headingTriggerRef || !headingMenuRef) return;
    void computePosition(headingTriggerRef, headingMenuRef, {
      placement: 'bottom-start',
      strategy: 'fixed',
      middleware: [offset(6), flip({ padding: 12 }), shift({ padding: 12 })],
    }).then(({ x, y }) => {
      setHeadingCoords({ left: x, top: y });
    });
  };

  createEffect(() => {
    if (!headingMenuOpen()) return;
    const raf = requestAnimationFrame(updateHeadingMenuPosition);
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (headingTriggerRef?.contains(target) || headingMenuRef?.contains(target))
      ) {
        return;
      }
      setHeadingMenuOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHeadingMenuOpen(false);
    };
    window.addEventListener('scroll', updateHeadingMenuPosition, true);
    window.addEventListener('resize', updateHeadingMenuPosition);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    onCleanup(() => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', updateHeadingMenuPosition, true);
      window.removeEventListener('resize', updateHeadingMenuPosition);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    });
  });

  const updateTableMenuPosition = () => {
    if (!tableTriggerRef || !tableMenuRef) return;
    void computePosition(tableTriggerRef, tableMenuRef, {
      placement: 'bottom-start',
      strategy: 'fixed',
      middleware: [offset(6), flip({ padding: 12 }), shift({ padding: 12 })],
    }).then(({ x, y }) => {
      setTableCoords({ left: x, top: y });
    });
  };

  createEffect(() => {
    if (!tableMenuOpen()) return;
    const raf = requestAnimationFrame(updateTableMenuPosition);
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (tableTriggerRef?.contains(target) || tableMenuRef?.contains(target))
      ) {
        return;
      }
      setTableMenuOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTableMenuOpen(false);
    };
    window.addEventListener('scroll', updateTableMenuPosition, true);
    window.addEventListener('resize', updateTableMenuPosition);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    onCleanup(() => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', updateTableMenuPosition, true);
      window.removeEventListener('resize', updateTableMenuPosition);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    });
  });

  const canUndo = () => {
    tick();
    return editor()?.can().undo() ?? false;
  };

  const canRedo = () => {
    tick();
    return editor()?.can().redo() ?? false;
  };

  const btnClass = (active = false) =>
    `h-8 min-w-8 px-2 rounded-[var(--radius-compact)] text-[13px] font-medium inline-flex items-center justify-center transition-colors ${
      active
        ? 'bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300 font-semibold'
        : 'text-[var(--text-secondary)] hover:bg-[var(--menu-item-hover)] hover:text-[var(--text-primary)]'
    }`;

  const handleApplyLink = (e: Event) => {
    e.preventDefault();
    const ed = editor();
    if (!ed) return;
    const raw = linkUrl().trim();
    if (!raw) {
      ed.chain().focus().unsetLink().run();
    } else {
      const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      ed.chain().focus().extendMarkRange('link').setLink({ href: normalized }).run();
    }
    setLinkPopoverOpen(false);
    setLinkUrl('');
  };

  return (
    <div class="space-y-2.5 relative">
      {/* Sticky Floating Toolbar & Link Popover */}
      <div ref={toolbarRef} class="sticky top-0 z-20 bg-[var(--canvas-bg)] pt-2 pb-1.5 space-y-2">
        {/* Formatting Toolbar */}
        <div
          class="flex flex-wrap items-center gap-1 p-1.5 rounded-[var(--radius-panel)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]"
        role="toolbar"
        aria-label="Format konten"
        onMouseDown={(e) => {
          e.preventDefault();
        }}
      >
        <button
          type="button"
          class={`${btnClass(isActive('bold'))} font-bold`}
          data-tooltip="Tebal (Ctrl+B)"
          onClick={() => editor()?.chain().focus().toggleBold().run()}
        >
          B
        </button>
        <button
          type="button"
          class={`${btnClass(isActive('italic'))} italic font-serif`}
          data-tooltip="Miring (Ctrl+I)"
          onClick={() => editor()?.chain().focus().toggleItalic().run()}
        >
          I
        </button>
        <button
          type="button"
          class={`${btnClass(isActive('underline'))} underline`}
          data-tooltip="Garis bawah (Ctrl+U)"
          onClick={() => editor()?.chain().focus().toggleUnderline().run()}
        >
          U
        </button>
        <button
          type="button"
          class={`${btnClass(isActive('strike'))} line-through`}
          data-tooltip="Coret"
          onClick={() => editor()?.chain().focus().toggleStrike().run()}
        >
          S
        </button>
        <button
          type="button"
          class={`${btnClass(isActive('code'))} font-mono text-xs`}
          data-tooltip="Kode inline"
          onClick={() => editor()?.chain().focus().toggleCode().run()}
        >
          &lt;/&gt;
        </button>

        <span class="w-px h-5 bg-[var(--border-subtle)] mx-1" aria-hidden="true" />

        <button
          ref={headingTriggerRef}
          type="button"
          class={`${btnClass(activeHeadingKey() !== 'p')} gap-1.5 px-2.5`}
          aria-haspopup="menu"
          aria-expanded={headingMenuOpen()}
          aria-label="Gaya teks dan heading"
          onClick={() => setHeadingMenuOpen((v) => !v)}
        >
          <span class="whitespace-nowrap">{activeHeadingLabel()}</span>
          <ChevronDownIcon
            size={13}
            class={`transition-transform duration-150 ${headingMenuOpen() ? 'rotate-180' : ''}`}
          />
        </button>

        <span class="w-px h-5 bg-[var(--border-subtle)] mx-1" aria-hidden="true" />

        <button
          type="button"
          class={btnClass(isActive('bulletList'))}
          data-tooltip="Daftar poin"
          onClick={() => editor()?.chain().focus().toggleBulletList().run()}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
            <line x1="9" y1="6" x2="20" y2="6" />
            <line x1="9" y1="12" x2="20" y2="12" />
            <line x1="9" y1="18" x2="20" y2="18" />
            <circle cx="4.5" cy="6" r="1.2" fill="currentColor" />
            <circle cx="4.5" cy="12" r="1.2" fill="currentColor" />
            <circle cx="4.5" cy="18" r="1.2" fill="currentColor" />
          </svg>
        </button>
        <button
          type="button"
          class={btnClass(isActive('orderedList'))}
          data-tooltip="Daftar bernomor"
          onClick={() => editor()?.chain().focus().toggleOrderedList().run()}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
            <line x1="10" y1="6" x2="20" y2="6" />
            <line x1="10" y1="12" x2="20" y2="12" />
            <line x1="10" y1="18" x2="20" y2="18" />
            <path d="M4 6h1v4" />
            <path d="M4 10h2" />
            <path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />
          </svg>
        </button>
        <button
          type="button"
          class={btnClass(isActive('blockquote'))}
          data-tooltip="Kutipan"
          onClick={() => editor()?.chain().focus().toggleBlockquote().run()}
        >
          &ldquo;&rdquo;
        </button>
        <button
          type="button"
          class={btnClass(isBlockActive('codeBlock'))}
          data-tooltip="Blok kode"
          onClick={handleToggleCodeBlock}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="m9 10-2 2 2 2" />
            <path d="m15 10 2 2-2 2" />
          </svg>
        </button>
        <button
          type="button"
          class={btnClass(false)}
          data-tooltip="Sisipkan gambar"
          onClick={() => setImagePickerOpen(true)}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="m21 15-5-5L5 21" />
          </svg>
        </button>
        <button
          ref={tableTriggerRef}
          type="button"
          class={`${btnClass(isActive('table'))} gap-1 px-2`}
          data-tooltip={isActive('table') ? 'Kelola tabel' : 'Sisipkan tabel'}
          aria-haspopup="menu"
          aria-expanded={tableMenuOpen()}
          onClick={() => {
            if (!tableMenuOpen()) {
              setTableHoverRows(0);
              setTableHoverCols(0);
            }
            setTableMenuOpen((v) => !v);
          }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <line x1="3" y1="10" x2="21" y2="10" />
            <line x1="3" y1="15" x2="21" y2="15" />
            <line x1="9" y1="4" x2="9" y2="20" />
            <line x1="15" y1="4" x2="15" y2="20" />
          </svg>
          <ChevronDownIcon
            size={12}
            class={`transition-transform duration-150 ${tableMenuOpen() ? 'rotate-180' : ''}`}
          />
        </button>
        <button
          type="button"
          class={btnClass(isActive('link'))}
          data-tooltip="Sisipkan tautan"
          onClick={() => {
            const currentHref = editor()?.getAttributes('link').href ?? '';
            setLinkUrl(currentHref);
            setLinkPopoverOpen((v) => !v);
          }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
          </svg>
        </button>

        <span class="w-px h-5 bg-[var(--border-subtle)] mx-1" aria-hidden="true" />

        <button
          type="button"
          class={btnClass(isActive('textAlign', { textAlign: 'left' }))}
          data-tooltip="Rata kiri"
          onClick={() => editor()?.chain().focus().setTextAlign('left').run()}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="15" y2="12" />
            <line x1="3" y1="18" x2="18" y2="18" />
          </svg>
        </button>
        <button
          type="button"
          class={btnClass(isActive('textAlign', { textAlign: 'center' }))}
          data-tooltip="Rata tengah"
          onClick={() => editor()?.chain().focus().setTextAlign('center').run()}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="6" y1="12" x2="18" y2="12" />
            <line x1="4" y1="18" x2="20" y2="18" />
          </svg>
        </button>
        <button
          type="button"
          class={btnClass(isActive('textAlign', { textAlign: 'right' }))}
          data-tooltip="Rata kanan"
          onClick={() => editor()?.chain().focus().setTextAlign('right').run()}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="9" y1="12" x2="21" y2="12" />
            <line x1="6" y1="18" x2="21" y2="18" />
          </svg>
        </button>

        <span class="w-px h-5 bg-[var(--border-subtle)] mx-1" aria-hidden="true" />

        <button
          type="button"
          class={`${btnClass(false)} disabled:opacity-40`}
          data-tooltip="Urungkan (Ctrl+Z)"
          disabled={!canUndo()}
          onClick={() => editor()?.chain().focus().undo().run()}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
            <path d="M9 14 4 9l5-5" />
            <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
          </svg>
        </button>
        <button
          type="button"
          class={`${btnClass(false)} disabled:opacity-40`}
          data-tooltip="Ulangi (Ctrl+Shift+Z)"
          disabled={!canRedo()}
          onClick={() => editor()?.chain().focus().redo().run()}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
            <path d="m15 14 5-5-5-5" />
            <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
          </svg>
        </button>
      </div>

        {/* Inline Link Popover */}
      <Show when={linkPopoverOpen()}>
        <div class="flex flex-wrap items-center gap-2 p-2.5 rounded-[var(--radius-panel)] border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-[var(--shadow-popover)]">
          <input
            type="url"
            class="domain-input !h-9 flex-1 min-w-[200px]"
            placeholder="https://contoh.com"
            value={linkUrl()}
            onInput={(e) => setLinkUrl(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleApplyLink(e);
              }
            }}
          />
          <button type="button" class="btn-primary" onClick={handleApplyLink}>
            Terapkan
          </button>
            <button
              type="button"
              class="subview-back-btn"
              onClick={() => setLinkPopoverOpen(false)}
            >
              Tutup
            </button>
          </div>
        </Show>
      </div>

      {/* Tiptap ProseMirror Surface */}
      <div
        class="min-h-[260px] py-2 flex flex-col justify-between cursor-text"
        onClick={() => editor()?.chain().focus().run()}
      >
        <div ref={mountRef} />

        {/* Live Word / Character / Read-time Divider */}
        <Show when={charCount() > 0 || wordCount() > 0}>
          <div
            class="flex items-center gap-3 pt-5 mt-3 select-none"
            aria-live="polite"
            onClick={(e) => e.stopPropagation()}
          >
            <span class="h-px flex-1 bg-[var(--border-subtle)]" aria-hidden="true" />
            <span class="text-[12px] font-medium text-[var(--text-muted)] tabular-nums whitespace-nowrap">
              {wordCount()} kata &nbsp;·&nbsp; {charCount()} karakter &nbsp;·&nbsp; {readMinutes()} menit baca
            </span>
            <span class="h-px flex-1 bg-[var(--border-subtle)]" aria-hidden="true" />
          </div>
        </Show>
      </div>

      {/* Slash Command '/' Menu anchored near cursor */}
      <Show when={slashOpen() && filteredSlashCommands().length > 0}>
        <Portal>
          <div
            ref={slashMenuRef}
            class="fixed w-64 max-h-[320px] overflow-y-auto p-1.5 rounded-[var(--radius-panel)] border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-[var(--shadow-popover)] z-50"
            style={{
              left: `${slashCoords().left}px`,
              top: `${slashCoords().top}px`,
            }}
            role="menu"
            aria-label="Perintah cepat"
          >
            <div class="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Blok Konten
            </div>
            <For each={filteredSlashCommands()}>
              {(cmd, idx) => (
                <button
                  type="button"
                  role="menuitem"
                  class={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[var(--radius-compact)] text-left transition-colors ${
                    slashActiveIndex() === idx()
                      ? 'bg-[var(--menu-item-hover)]'
                      : 'hover:bg-[var(--menu-item-hover)]'
                  }`}
                  onMouseEnter={() => setSlashActiveIndex(idx())}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    executeSlashCommand(cmd);
                  }}
                >
                  <span class="w-7 h-7 rounded-[var(--radius-compact)] bg-[var(--surface-subtle)] text-[11px] font-bold text-[var(--text-primary)] inline-flex items-center justify-center shrink-0">
                    {cmd.badge}
                  </span>
                  <div class="min-w-0">
                    <div class="text-[13px] font-medium text-[var(--text-primary)] leading-tight">
                      {cmd.label}
                    </div>
                    <div class="text-[11px] text-[var(--text-muted)] truncate">{cmd.desc}</div>
                  </div>
                </button>
              )}
            </For>
          </div>
        </Portal>
      </Show>

      {/* Heading Dropdown Menu */}
      <Show when={headingMenuOpen()}>
        <Portal>
          <div
            ref={headingMenuRef}
            class="fixed w-48 p-1.5 rounded-[var(--radius-panel)] border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-[var(--shadow-popover)] z-50 space-y-0.5"
            style={{
              left: `${headingCoords().left}px`,
              top: `${headingCoords().top}px`,
            }}
            role="menu"
            aria-label="Pilih gaya teks atau heading"
            onMouseDown={(e) => {
              e.preventDefault();
            }}
          >
            {(
              [
                { key: 'p', badge: 'P', label: 'Teks biasa', textClass: 'text-[13px] font-normal' },
                { key: 'h1', badge: 'H1', label: 'Heading 1', textClass: 'text-[15.5px] font-bold' },
                { key: 'h2', badge: 'H2', label: 'Heading 2', textClass: 'text-[14px] font-bold' },
                { key: 'h3', badge: 'H3', label: 'Heading 3', textClass: 'text-[13px] font-semibold' },
              ] as const
            ).map((opt) => {
              const selected = () => activeHeadingKey() === opt.key;
              return (
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected()}
                  class={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[var(--radius-compact)] text-left transition-colors cursor-pointer ${
                    selected()
                      ? 'bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300'
                      : 'text-[var(--text-primary)] hover:bg-[var(--menu-item-hover)]'
                  }`}
                  onClick={() => {
                    if (opt.key === 'p') {
                      editor()?.chain().focus().setParagraph().run();
                    } else if (opt.key === 'h1') {
                      handleToggleHeading(1);
                    } else if (opt.key === 'h2') {
                      handleToggleHeading(2);
                    } else {
                      handleToggleHeading(3);
                    }
                    setHeadingMenuOpen(false);
                  }}
                >
                  <span class="flex items-center gap-2.5 min-w-0">
                    <span class="w-6 h-6 rounded-[6px] bg-[var(--surface-subtle)] text-[10.5px] font-bold text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
                      {opt.badge}
                    </span>
                    <span class={`truncate ${opt.textClass}`}>{opt.label}</span>
                  </span>
                  <Show when={selected()}>
                    <CheckIcon size={14} class="shrink-0" />
                  </Show>
                </button>
              );
            })}
          </div>
        </Portal>
      </Show>

      {/* Table Picker & Actions Popover */}
      <Show when={tableMenuOpen()}>
        <Portal>
          <div
            ref={tableMenuRef}
            class={`fixed rounded-[var(--radius-panel)] border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-[var(--shadow-popover)] z-50 ${
              isActive('table') ? 'w-56 p-1.5 space-y-0.5' : 'w-[268px] p-3.5'
            }`}
            style={{
              left: `${tableCoords().left}px`,
              top: `${tableCoords().top}px`,
            }}
            role="menu"
            aria-label={isActive('table') ? 'Kelola tabel' : 'Sisipkan tabel'}
            onMouseDown={(e) => {
              e.preventDefault();
            }}
          >
            <Show
              when={isActive('table')}
              fallback={
                <>
                  {/* Dynamic Dimension Label */}
                  <div class="flex items-center justify-between mb-2.5">
                    <span class="text-[13px] font-semibold text-[var(--text-primary)] tabular-nums">
                      {tableHoverRows() > 0 && tableHoverCols() > 0
                        ? `${tableHoverRows()} × ${tableHoverCols()} tabel`
                        : 'Sisipkan tabel'}
                    </span>
                    <span class="text-[11px] text-[var(--text-muted)]">
                      {tableHoverRows() > 0 && tableHoverCols() > 0 ? 'Klik untuk sisipkan' : 'Arahkan kursor'}
                    </span>
                  </div>

                  {/* Interactive 10x10 Grid Picker */}
                  <div
                    class="grid grid-cols-10 gap-1 mb-3.5"
                    onMouseLeave={() => {
                      setTableHoverRows(0);
                      setTableHoverCols(0);
                    }}
                  >
                    <For each={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}>
                      {(row) => (
                        <For each={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}>
                          {(col) => {
                            const active = () => row <= tableHoverRows() && col <= tableHoverCols();
                            return (
                              <button
                                type="button"
                                aria-label={`Sisipkan tabel ${row} kali ${col}`}
                                class={`w-5 h-5 rounded-[4px] border transition-colors cursor-pointer ${
                                  active()
                                    ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)]'
                                    : 'bg-[var(--surface-card)] border-[var(--border-subtle)] hover:border-[var(--brand-primary)]/50'
                                }`}
                                onMouseEnter={() => {
                                  setTableHoverRows(row);
                                  setTableHoverCols(col);
                                }}
                                onFocus={() => {
                                  setTableHoverRows(row);
                                  setTableHoverCols(col);
                                }}
                                onClick={() => {
                                  editor()
                                    ?.chain()
                                    .focus()
                                    .insertTable({
                                      rows: row,
                                      cols: col,
                                      withHeaderRow: tableWithHeader(),
                                    })
                                    .run();
                                  setTableMenuOpen(false);
                                }}
                              />
                            );
                          }}
                        </For>
                      )}
                    </For>
                  </div>

                  {/* Header Row Toggle Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={tableWithHeader()}
                    class="flex items-center gap-2.5 w-full text-left cursor-pointer select-none"
                    onClick={() => setTableWithHeader((v) => !v)}
                  >
                    <span
                      class={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        tableWithHeader() ? 'bg-[var(--brand-primary)]' : 'bg-gray-300 dark:bg-slate-600'
                      }`}
                    >
                      <span
                        class={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                          tableWithHeader() ? 'translate-x-[18px]' : 'translate-x-[2px]'
                        }`}
                      />
                    </span>
                    <span class="text-[13px] font-medium text-[var(--text-primary)]">
                      Baris header
                    </span>
                  </button>
                </>
              }
            >
              <button
                type="button"
                role="menuitem"
                class="w-full flex items-center gap-2.5 text-left px-2.5 py-1.5 rounded-[var(--radius-compact)] text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--menu-item-hover)] transition-colors cursor-pointer"
                onClick={() => {
                  editor()?.chain().focus().addRowBefore().run();
                  setTableMenuOpen(false);
                }}
              >
                <svg class="shrink-0 text-[var(--text-muted)]" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="13" width="18" height="7" rx="1.5" />
                  <path d="M12 4v6" />
                  <path d="M9 7h6" />
                </svg>
                <span>Tambah baris di atas</span>
              </button>
              <button
                type="button"
                role="menuitem"
                class="w-full flex items-center gap-2.5 text-left px-2.5 py-1.5 rounded-[var(--radius-compact)] text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--menu-item-hover)] transition-colors cursor-pointer"
                onClick={() => {
                  editor()?.chain().focus().addRowAfter().run();
                  setTableMenuOpen(false);
                }}
              >
                <svg class="shrink-0 text-[var(--text-muted)]" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="4" width="18" height="7" rx="1.5" />
                  <path d="M12 14v6" />
                  <path d="M9 17h6" />
                </svg>
                <span>Tambah baris di bawah</span>
              </button>
              <button
                type="button"
                role="menuitem"
                class="w-full flex items-center gap-2.5 text-left px-2.5 py-1.5 rounded-[var(--radius-compact)] text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--menu-item-hover)] transition-colors cursor-pointer"
                onClick={() => {
                  editor()?.chain().focus().addColumnBefore().run();
                  setTableMenuOpen(false);
                }}
              >
                <svg class="shrink-0 text-[var(--text-muted)]" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="13" y="3" width="7" height="18" rx="1.5" />
                  <path d="M7 9v6" />
                  <path d="M4 12h6" />
                </svg>
                <span>Tambah kolom di kiri</span>
              </button>
              <button
                type="button"
                role="menuitem"
                class="w-full flex items-center gap-2.5 text-left px-2.5 py-1.5 rounded-[var(--radius-compact)] text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--menu-item-hover)] transition-colors cursor-pointer"
                onClick={() => {
                  editor()?.chain().focus().addColumnAfter().run();
                  setTableMenuOpen(false);
                }}
              >
                <svg class="shrink-0 text-[var(--text-muted)]" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="4" y="3" width="7" height="18" rx="1.5" />
                  <path d="M17 9v6" />
                  <path d="M14 12h6" />
                </svg>
                <span>Tambah kolom di kanan</span>
              </button>

              <div class="my-1 border-t border-[var(--border-subtle)]" />
              <button
                type="button"
                role="menuitem"
                class="w-full flex items-center gap-2.5 text-left px-2.5 py-1.5 rounded-[var(--radius-compact)] text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--menu-item-hover)] transition-colors cursor-pointer"
                onClick={() => {
                  editor()?.chain().focus().mergeOrSplit().run();
                  setTableMenuOpen(false);
                }}
              >
                <svg class="shrink-0 text-[var(--text-muted)]" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <path d="M12 4v16" />
                  <path d="m9 10-2 2 2 2" />
                  <path d="m15 10 2 2-2 2" />
                </svg>
                <span>Gabung / Pisah sel</span>
              </button>
              <button
                type="button"
                role="menuitem"
                class="w-full flex items-center gap-2.5 text-left px-2.5 py-1.5 rounded-[var(--radius-compact)] text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--menu-item-hover)] transition-colors cursor-pointer"
                onClick={() => {
                  editor()?.chain().focus().toggleHeaderRow().run();
                  setTableMenuOpen(false);
                }}
              >
                <svg class="shrink-0 text-[var(--text-muted)]" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <path d="M3 10h18" />
                  <path d="M9 10v10" />
                  <path d="M15 10v10" />
                </svg>
                <span>Toggle baris header</span>
              </button>

              <div class="my-1 border-t border-[var(--border-subtle)]" />
              <button
                type="button"
                role="menuitem"
                class="w-full flex items-center gap-2.5 text-left px-2.5 py-1.5 rounded-[var(--radius-compact)] text-[12.5px] text-[var(--text-secondary)] hover:bg-[var(--menu-item-hover)] transition-colors cursor-pointer"
                onClick={() => {
                  editor()?.chain().focus().deleteRow().run();
                  setTableMenuOpen(false);
                }}
              >
                <svg class="shrink-0 text-[var(--text-muted)]" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="5" width="18" height="7" rx="1.5" />
                  <path d="M9 17h6" />
                </svg>
                <span>Hapus baris</span>
              </button>
              <button
                type="button"
                role="menuitem"
                class="w-full flex items-center gap-2.5 text-left px-2.5 py-1.5 rounded-[var(--radius-compact)] text-[12.5px] text-[var(--text-secondary)] hover:bg-[var(--menu-item-hover)] transition-colors cursor-pointer"
                onClick={() => {
                  editor()?.chain().focus().deleteColumn().run();
                  setTableMenuOpen(false);
                }}
              >
                <svg class="shrink-0 text-[var(--text-muted)]" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="5" y="3" width="7" height="18" rx="1.5" />
                  <path d="M15 12h5" />
                </svg>
                <span>Hapus kolom</span>
              </button>
              <button
                type="button"
                role="menuitem"
                class="w-full flex items-center gap-2.5 text-left px-2.5 py-1.5 rounded-[var(--radius-compact)] text-[12.5px] font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors cursor-pointer"
                onClick={() => {
                  editor()?.chain().focus().deleteTable().run();
                  setTableMenuOpen(false);
                }}
              >
                <TrashIcon size={15} class="shrink-0" />
                <span>Hapus tabel</span>
              </button>
            </Show>
          </div>
        </Portal>
      </Show>

      <ImagePickerModal
        open={imagePickerOpen()}
        title="Sisipkan Gambar"
        subtitle="Pilih gambar dari pustaka media, unggah file baru, atau tempel tautan gambar."
        confirmLabel="Sisipkan"
        onSelect={({ url, alt }) => {
          editor()?.chain().focus().setImage({ src: url, alt }).run();
        }}
        onClose={() => setImagePickerOpen(false)}
      />
    </div>
  );
};
