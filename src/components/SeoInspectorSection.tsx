import { For, Show, createMemo, createSignal, type Component } from 'solid-js';
import type { PostSeoMeta } from '../data/dashboardStore';
import { CheckIcon, ChevronDownIcon } from './Icons';
import { InfoTooltip } from './InfoTooltip';

interface SeoInspectorSectionProps {
  title: string;
  slug: string;
  excerpt: string;
  author: string;
  tag: string;
  featuredImage?: string;
  featuredImageAlt: string;
  headingCount: number;
  seo: PostSeoMeta;
  onChangeSeo: (patch: Partial<PostSeoMeta>) => void;
}

const SITE_BASE_URL = 'https://rolab-web.rolabdesain.workers.dev';

export const SeoInspectorSection: Component<SeoInspectorSectionProps> = (props) => {
  const [open, setOpen] = createSignal(true);
  const [showAdvanced, setShowAdvanced] = createSignal(false);
  const [copiedSchema, setCopiedSchema] = createSignal(false);

  const rawTitle = createMemo(
    () => (props.seo.metaTitle || '').trim() || props.title.trim(),
  );

  const rawDescription = createMemo(
    () => (props.seo.metaDescription || '').trim() || props.excerpt.trim(),
  );

  const effectiveTitle = createMemo(
    () => rawTitle() || 'Judul artikel Anda',
  );

  const effectiveDescription = createMemo(
    () =>
      rawDescription() ||
      'Tambahkan deskripsi meta atau ringkasan artikel agar mudah ditemukan di Google, Bing, dan AI Search.',
  );

  const effectiveUrl = createMemo(() => {
    const cleanSlug = (props.slug || 'judul-artikel').replace(/^\/+/, '');
    return `${SITE_BASE_URL}/blog/${cleanSlug}`;
  });

  const effectiveSummary = createMemo(() => props.excerpt.trim());

  const titleLen = createMemo(() => rawTitle().length);
  const descLen = createMemo(() => rawDescription().length);

  const checks = createMemo(() => {
    const kw = (props.seo.focusKeyword || '').trim().toLowerCase();
    const titleOk = titleLen() >= 30 && titleLen() <= 60;
    const descOk = descLen() >= 110 && descLen() <= 160;
    const kwInTitleAndSlug =
      kw.length >= 2 &&
      rawTitle().toLowerCase().includes(kw) &&
      (props.slug || '').toLowerCase().includes(kw.replace(/\s+/g, '-'));
    const headingsOk = props.headingCount > 0;
    const imageAltOk = Boolean(props.featuredImage) && props.featuredImageAlt.trim().length >= 5;
    const tldrOk = effectiveSummary().length >= 40;

    return [
      { id: 'title', label: 'Meta Title optimal (30–60 karakter)', ok: titleOk },
      { id: 'desc', label: 'Meta Description optimal (110–160 karakter)', ok: descOk },
      {
        id: 'kw',
        label: kw
          ? `Focus Keyword "${props.seo.focusKeyword?.trim()}" ada di Meta Title & Slug`
          : 'Tentukan Focus Keyword',
        ok: kwInTitleAndSlug,
      },
      { id: 'headings', label: 'Memiliki subheading (H2/H3) terstruktur', ok: headingsOk },
      {
        id: 'alt',
        label: props.featuredImage
          ? props.featuredImageAlt.trim().length >= 5
            ? 'Featured Image memiliki Alt Text'
            : 'Lengkapi Alt Text pada Featured Image'
          : 'Tambahkan Featured Image beserta Alt Text',
        ok: imageAltOk,
      },
      { id: 'tldr', label: 'Excerpt / Summary siap dikutip AI Search', ok: tldrOk },
    ];
  });

  const passedCount = createMemo(() => checks().filter((c) => c.ok).length);

  const scoreToneClass = createMemo(() => {
    const score = passedCount();
    if (score >= 5) {
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
    }
    if (score >= 3) {
      return 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300';
    }
    return 'bg-gray-100 text-gray-600 dark:bg-[#27272a] dark:text-zinc-300';
  });

  const buildJsonLd = () => {
    const nowIso = new Date().toISOString();
    const schema: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      inLanguage: 'id-ID',
      headline: effectiveTitle(),
      description: effectiveDescription(),
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': (props.seo.canonicalUrl || '').trim() || effectiveUrl(),
      },
      author: {
        '@type': 'Person',
        name: props.author || 'Admin',
      },
      articleSection: props.tag,
      datePublished: nowIso,
      dateModified: nowIso,
    };
    if ((props.seo.focusKeyword || '').trim()) {
      schema.keywords = props.seo.focusKeyword?.trim();
    }
    if (effectiveSummary()) {
      schema.abstract = effectiveSummary();
    }
    if (props.featuredImage) {
      schema.image = props.featuredImage.startsWith('/')
        ? `${SITE_BASE_URL}${props.featuredImage}`
        : props.featuredImage;
    }
    return JSON.stringify(schema, null, 2);
  };

  const handleCopySchema = () => {
    navigator.clipboard?.writeText(buildJsonLd()).catch(() => {});
    setCopiedSchema(true);
    window.setTimeout(() => setCopiedSchema(false), 2200);
  };

  return (
    <div class="p-5 border-b border-[var(--border-subtle)] space-y-3.5">
      <button
        type="button"
        class="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
        aria-expanded={open()}
        onClick={() => setOpen((v) => !v)}
      >
        <div class="flex items-center gap-2 min-w-0">
          <h2 class="text-[14px] font-semibold text-[var(--text-primary)] truncate">
            SEO &amp; AI Search
          </h2>
          <span
            class={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${scoreToneClass()}`}
          >
            {passedCount()}/{checks().length}
          </span>
        </div>
        <ChevronDownIcon
          size={15}
          class={`text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${
            open() ? 'rotate-180' : ''
          }`}
        />
      </button>

      <Show when={open()}>
        <div class="space-y-3.5 pt-0.5">
          {/* Google / Bing SERP Live Preview */}
          <div class="p-3.5 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] space-y-1">
            <div class="text-[11px] text-[var(--text-muted)] truncate">{effectiveUrl()}</div>
            <div class="text-[14px] font-semibold text-[#1a0dab] dark:text-[#8ab4f8] leading-snug line-clamp-2">
              {effectiveTitle().slice(0, 65)}
            </div>
            <p class="text-[12px] text-[var(--text-secondary)] leading-relaxed line-clamp-2">
              {effectiveDescription().slice(0, 165)}
            </p>
          </div>

          {/* Focus Keyword */}
          <div class="space-y-1.5">
            <div class="flex items-center gap-1.5">
              <label
                for="seo-focus-keyword"
                class="inline-block w-fit cursor-pointer text-[12.5px] font-medium text-[var(--text-secondary)]"
              >
                Focus Keyword
              </label>
              <InfoTooltip text="Frasa utama yang ditargetkan agar artikel muncul di Google, Bing, dan hasil AI Search." />
            </div>
            <input
              id="seo-focus-keyword"
              type="text"
              class="domain-input"
              placeholder="Contoh: panduan desain web"
              value={props.seo.focusKeyword ?? ''}
              onInput={(e) => props.onChangeSeo({ focusKeyword: e.currentTarget.value })}
            />
          </div>

          {/* Meta Title */}
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <label
                for="seo-meta-title"
                class="inline-block w-fit cursor-pointer text-[12.5px] font-medium text-[var(--text-secondary)]"
              >
                Meta Title
              </label>
              <span
                class={`text-[11px] font-medium tabular-nums ${
                  titleLen() > 60
                    ? 'text-amber-600 dark:text-amber-400'
                    : titleLen() >= 30
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[var(--text-muted)]'
                }`}
              >
                {titleLen()}/60
              </span>
            </div>
            <input
              id="seo-meta-title"
              type="text"
              class="domain-input"
              placeholder={props.title.trim() || 'Otomatis mengikuti judul artikel'}
              value={props.seo.metaTitle ?? ''}
              onInput={(e) => props.onChangeSeo({ metaTitle: e.currentTarget.value })}
            />
          </div>

          {/* Meta Description */}
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <label
                for="seo-meta-description"
                class="inline-block w-fit cursor-pointer text-[12.5px] font-medium text-[var(--text-secondary)]"
              >
                Meta Description
              </label>
              <span
                class={`text-[11px] font-medium tabular-nums ${
                  descLen() > 160
                    ? 'text-amber-600 dark:text-amber-400'
                    : descLen() >= 110
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[var(--text-muted)]'
                }`}
              >
                {descLen()}/160
              </span>
            </div>
            <textarea
              id="seo-meta-description"
              rows={3}
              class="w-full p-3 rounded-[var(--radius-control)] border border-[var(--border-input)] bg-[var(--surface-input)] text-[13px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
              placeholder={
                props.excerpt.trim() ||
                'Otomatis mengikuti Ringkasan, atau tulis 110–160 karakter...'
              }
              value={props.seo.metaDescription ?? ''}
              onInput={(e) => props.onChangeSeo({ metaDescription: e.currentTarget.value })}
            />
          </div>

          {/* Real-time SEO & AI Checklist */}
          <div class="p-3.5 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] space-y-2">
            <div class="text-[11.5px] font-semibold text-[var(--text-secondary)]">
              SEO &amp; AI Checklist
            </div>
            <ul class="space-y-1.5">
              <For each={checks()}>
                {(item) => (
                  <li class="flex items-start gap-2 text-[12px]">
                    <span
                      class={`mt-0.5 w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 ${
                        item.ok
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-gray-200 dark:bg-slate-700 text-[var(--text-muted)]'
                      }`}
                    >
                      <Show
                        when={item.ok}
                        fallback={<span class="w-1.5 h-1.5 rounded-full bg-current" />}
                      >
                        <CheckIcon size={10} />
                      </Show>
                    </span>
                    <span
                      class={
                        item.ok
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)]'
                      }
                    >
                      {item.label}
                    </span>
                  </li>
                )}
              </For>
            </ul>
          </div>

          {/* Advanced Index & Canonical + Schema Copy */}
          <div class="space-y-2.5">
            <button
              type="button"
              class="text-xs font-semibold text-[var(--brand-primary)] hover:underline cursor-pointer"
              onClick={() => setShowAdvanced((v) => !v)}
            >
              {showAdvanced()
                ? 'Sembunyikan pengaturan lanjutan'
                : 'Canonical, Indexing & Schema'}
            </button>

            <Show when={showAdvanced()}>
              <div class="space-y-3 pt-1">
                <div class="space-y-1.5">
                  <label
                    for="seo-canonical-url"
                    class="inline-block w-fit cursor-pointer text-[12.5px] font-medium text-[var(--text-secondary)]"
                  >
                    Canonical URL (opsional)
                  </label>
                  <input
                    id="seo-canonical-url"
                    type="url"
                    class="domain-input"
                    placeholder={effectiveUrl()}
                    value={props.seo.canonicalUrl ?? ''}
                    onInput={(e) => props.onChangeSeo({ canonicalUrl: e.currentTarget.value })}
                  />
                </div>

                <label class="flex items-center justify-between gap-3 p-3 rounded-[var(--radius-control)] bg-[var(--surface-subtle)] cursor-pointer">
                  <span class="text-[12.5px] font-medium text-[var(--text-primary)]">
                    Izinkan Indexing (index, follow)
                  </span>
                  <input
                    type="checkbox"
                    class="accent-[var(--brand-primary)] w-4 h-4 cursor-pointer"
                    checked={!props.seo.noIndex}
                    onChange={(e) => props.onChangeSeo({ noIndex: !e.currentTarget.checked })}
                  />
                </label>

                <button
                  type="button"
                  class="subview-back-btn w-full"
                  onClick={handleCopySchema}
                >
                  {copiedSchema() ? 'JSON-LD Schema disalin!' : 'Salin JSON-LD Schema (BlogPosting)'}
                </button>
              </div>
            </Show>
          </div>
        </div>
      </Show>
    </div>
  );
};
