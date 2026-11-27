import { Show, createSignal, type Component } from 'solid-js';
import { formatCount, type DashboardStore } from '../data/dashboardStore';
import type { NavSectionId } from './Sidebar';
import { ArrowUpIcon, DockPanelIcon, MenuIcon, MicIcon, SparkleAgentIcon } from './Icons';

interface FloatingPromptProps {
  store: DashboardStore;
  onNavigate?: (nav: NavSectionId) => void;
  onToggleMobileMenu?: () => void;
}

export const FloatingPrompt: Component<FloatingPromptProps> = (props) => {
  const [query, setQuery] = createSignal('');
  const [listening, setListening] = createSignal(false);
  const [assistantReply, setAssistantReply] = createSignal<string | null>(null);

  const hasText = () => query().trim().length > 0;

  const buildSummary = () => {
    const published = props.store.posts().filter((p) => p.status === 'Published').length;
    const drafts = props.store.posts().filter((p) => p.status === 'Draft').length;
    const scheduled = props.store.posts().filter((p) => p.status === 'Scheduled').length;
    const activeOffers = props.store.offers().filter((o) => o.active).length;
    return `Ringkasan live: ${published} post terbit (${drafts} draft, ${scheduled} terjadwal), ${formatCount(props.store.totalMemberCount())} member aktif, ${props.store.pages().length} halaman, dan ${activeOffers} offer berjalan.`;
  };

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    const text = query().trim();
    if (!text) return;

    const lower = text.toLowerCase();
    if (lower.includes('member') || lower.includes('pelanggan') || lower.includes('subscriber')) {
      setAssistantReply(
        `Total member terverifikasi saat ini ${formatCount(props.store.totalMemberCount())}. Membuka halaman Members.`,
      );
      props.onNavigate?.('members');
    } else if (lower.includes('post') || lower.includes('draft') || lower.includes('artikel') || lower.includes('newsletter')) {
      const drafts = props.store.posts().filter((p) => p.status === 'Draft').length;
      setAssistantReply(
        `Tercatat ${props.store.posts().length} posts (${drafts} masih Draft). Membuka halaman Posts.`,
      );
      props.onNavigate?.('posts');
    } else if (lower.includes('page') || lower.includes('halaman')) {
      setAssistantReply(`Tersedia ${props.store.pages().length} halaman publikasi. Membuka halaman Pages.`);
      props.onNavigate?.('pages');
    } else if (lower.includes('tag') || lower.includes('kategori')) {
      setAssistantReply(`Tersedia ${props.store.tags().length} tags aktif. Membuka halaman Tags.`);
      props.onNavigate?.('tags');
    } else if (lower.includes('offer') || lower.includes('promo') || lower.includes('diskon')) {
      setAssistantReply(`Membuka halaman Offers & promo membership.`);
      props.onNavigate?.('offers');
    } else if (lower.includes('site') || lower.includes('preview')) {
      setAssistantReply(`Menampilkan pratinjau situs publik.`);
      props.onNavigate?.('view-site');
    } else {
      setAssistantReply(buildSummary());
    }
    setQuery('');
  };

  return (
    <div class="floating-prompt-wrap">
      <Show when={assistantReply()}>
        {(reply) => (
          <div class="ai-reply-popover" role="status">
            <div class="ai-reply-top">
              <span>Asisten Dashboard</span>
              <button
                type="button"
                class="ai-reply-close"
                aria-label="Tutup balasan asisten"
                onClick={() => setAssistantReply(null)}
              >
                ×
              </button>
            </div>
            <p class="ai-reply-text">{reply()}</p>
          </div>
        )}
      </Show>

      <div class="floating-bottom-row">
        <button
          type="button"
          class="mobile-fab-menu-btn"
          aria-label="Buka menu navigasi"
          onClick={props.onToggleMobileMenu}
        >
          <MenuIcon size={20} />
        </button>

        <form class="floating-prompt-bar" onSubmit={handleSubmit}>
          <span class="prompt-spark-icon">
            <SparkleAgentIcon size={20} />
          </span>

          <input
            type="text"
            class="prompt-input"
            placeholder="Tanyakan apa saja (mis: rekap posts atau members)"
            aria-label="Tanyakan apa saja kepada asisten dashboard"
            value={query()}
            onInput={(e) => setQuery(e.currentTarget.value)}
          />

          <div class="prompt-actions">
            <button
              type="button"
              class={`prompt-icon-btn ${listening() ? 'is-listening' : ''}`}
              aria-label="Input suara"
              title="Input suara"
              onClick={() => setListening((v) => !v)}
            >
              <MicIcon size={19} />
            </button>

            <button
              type="submit"
              class={`prompt-send-btn ${hasText() ? 'is-ready' : ''}`}
              aria-label="Kirim pertanyaan"
              disabled={!hasText()}
            >
              <ArrowUpIcon size={18} />
            </button>

            <span class="prompt-divider" aria-hidden="true" />

            <button
              type="button"
              class="prompt-icon-btn prompt-dock-btn"
              aria-label="Ringkasan live dashboard"
              title="Ringkasan live"
              onClick={() => setAssistantReply((prev) => (prev ? null : buildSummary()))}
            >
              <DockPanelIcon size={19} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
