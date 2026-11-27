import { Editor } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import TextAlign from '@tiptap/extension-text-align';
import StarterKit from '@tiptap/starter-kit';
import {
  For,
  Show,
  createSignal,
  onCleanup,
  onMount,
  type Component,
} from 'solid-js';

export interface OutlineHeading {
  level: number;
  text: string;
  pos: number;
}

interface TiptapEditorProps {
  initialContent: string;
  onChange: (html: string, plainText: string) => void;
  onHeadingsChange?: (headings: OutlineHeading[]) => void;
  onReady?: (controls: { focusHeading: (pos: number) => void }) => void;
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
    id: 'hr',
    label: 'Garis Pemisah',
    desc: 'Pembatas antar bagian',
    badge: '—',
    run: (ed) => ed.chain().focus().setHorizontalRule().run(),
  },
];

export const TiptapEditor: Component<TiptapEditorProps> = (props) => {
  let mountRef: HTMLDivElement | undefined;
  let imageInputRef: HTMLInputElement | undefined;

  const [editor, setEditor] = createSignal<Editor | null>(null);
  const [tick, setTick] = createSignal(0);
  const [slashOpen, setSlashOpen] = createSignal(false);
  const [slashFilter, setSlashFilter] = createSignal('');
  const [linkPopoverOpen, setLinkPopoverOpen] = createSignal(false);
  const [linkUrl, setLinkUrl] = createSignal('');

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

  const checkSlashTrigger = (ed: Editor) => {
    const { from } = ed.state.selection;
    const $from = ed.state.doc.resolve(from);
    const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc');
    const match = textBefore.match(/(?:^|\s)\/([a-zA-Z0-9]*)$/);
    if (match) {
      setSlashFilter(match[1].toLowerCase());
      setSlashOpen(true);
    } else {
      setSlashOpen(false);
      setSlashFilter('');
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

  onMount(() => {
    if (!mountRef) return;
    const ed = new Editor({
      element: mountRef,
      content: props.initialContent || '',
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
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
          if (slashOpen() && event.key === 'Enter') {
            const first = filteredSlashCommands()[0];
            if (first) {
              event.preventDefault();
              executeSlashCommand(first);
              return true;
            }
          }
          return false;
        },
      },
      onUpdate: ({ editor: instance }) => {
        setTick((t) => t + 1);
        props.onChange(instance.getHTML(), instance.getText());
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
    extractHeadings(ed);
    props.onReady?.({
      focusHeading: (pos: number) => {
        ed.chain().focus().setTextSelection(pos + 1).scrollIntoView().run();
      },
    });

    onCleanup(() => {
      ed.destroy();
    });
  });

  const isActive = (name: string, attrs?: Record<string, unknown>) => {
    tick();
    return editor()?.isActive(name, attrs) ?? false;
  };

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
        : 'text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-primary)]'
    }`;

  const handleInsertImageFile = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        editor()?.chain().focus().setImage({ src: reader.result, alt: file.name }).run();
      }
    };
    reader.readAsDataURL(file);
  };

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
      {/* Formatting Toolbar */}
      <div
        class="flex flex-wrap items-center gap-1 p-1.5 rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]"
        role="toolbar"
        aria-label="Format konten"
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
          type="button"
          class={btnClass(isActive('heading', { level: 1 }))}
          data-tooltip="Judul Besar"
          onClick={() => editor()?.chain().focus().toggleHeading({ level: 1 }).run()}
        >
          H1
        </button>
        <button
          type="button"
          class={btnClass(isActive('heading', { level: 2 }))}
          data-tooltip="Subjudul"
          onClick={() => editor()?.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          H2
        </button>
        <button
          type="button"
          class={btnClass(isActive('heading', { level: 3 }))}
          data-tooltip="Subjudul Kecil"
          onClick={() => editor()?.chain().focus().toggleHeading({ level: 3 }).run()}
        >
          H3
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
          class={btnClass(isActive('codeBlock'))}
          data-tooltip="Blok kode"
          onClick={() => editor()?.chain().focus().toggleCodeBlock().run()}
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
          onClick={() => imageInputRef?.click()}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="m21 15-5-5L5 21" />
          </svg>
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

      {/* Hidden inline image picker */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        class="hidden"
        onChange={(e) => {
          handleInsertImageFile(e.currentTarget.files?.[0]);
          e.currentTarget.value = '';
        }}
      />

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
          <button type="button" class="btn-primary !h-9" onClick={handleApplyLink}>
            Terapkan
          </button>
          <button
            type="button"
            class="subview-back-btn !h-9"
            onClick={() => setLinkPopoverOpen(false)}
          >
            Tutup
          </button>
        </div>
      </Show>

      {/* Tiptap ProseMirror Surface */}
      <div
        class="min-h-[280px] p-4 rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--surface-card)] cursor-text transition-colors focus-within:border-[var(--brand-primary)]"
        onClick={() => editor()?.chain().focus().run()}
      >
        <div ref={mountRef} />
      </div>

      {/* Slash Command '/' Menu */}
      <Show when={slashOpen() && filteredSlashCommands().length > 0}>
        <div
          class="absolute left-0 mt-1 w-64 p-1.5 rounded-[var(--radius-panel)] border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-[var(--shadow-popover)] z-30"
          role="menu"
          aria-label="Perintah cepat"
        >
          <div class="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Blok Konten
          </div>
          <For each={filteredSlashCommands()}>
            {(cmd) => (
              <button
                type="button"
                role="menuitem"
                class="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[var(--radius-compact)] text-left hover:bg-[var(--sidebar-hover)] transition-colors"
                onMouseDown={(e) => {
                  e.preventDefault();
                  executeSlashCommand(cmd);
                }}
              >
                <span class="w-7 h-7 rounded-[var(--radius-compact)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[11px] font-bold text-[var(--text-primary)] inline-flex items-center justify-center shrink-0">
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
      </Show>
    </div>
  );
};
