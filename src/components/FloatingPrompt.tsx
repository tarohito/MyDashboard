import { Show, createSignal, type Component } from 'solid-js';
import { formatRupiah, type DashboardStore } from '../data/dashboardStore';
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
    const published = props.store.articles().filter((a) => a.status === 'Dipublikasi').length;
    const drafts = props.store.articles().filter((a) => a.status === 'Draft').length;
    const activeOrders = props.store.orders().filter((o) => o.status !== 'Selesai');
    const totalRevenue = props.store.orders().reduce((sum, o) => sum + o.price, 0);
    return `Ringkasan live: ${published} artikel terbit (${drafts} draft), ${props.store.projects().length} proyek portofolio, dan ${activeOrders.length} orderan jasa aktif (total nilai ${formatRupiah(totalRevenue)}).`;
  };

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    const text = query().trim();
    if (!text) return;

    const lower = text.toLowerCase();
    if (lower.includes('order') || lower.includes('jasa') || lower.includes('omzet') || lower.includes('klien')) {
      const active = props.store.orders().filter((o) => o.status !== 'Selesai');
      const total = active.reduce((sum, o) => sum + o.price, 0);
      setAssistantReply(
        `Saat ini ada ${active.length} orderan jasa aktif (Menunggu/Diproses) senilai ${formatRupiah(total)}. Halaman Orderan Jasa sudah dibuka.`,
      );
      props.onNavigate?.('orderan');
    } else if (lower.includes('artikel') || lower.includes('blog') || lower.includes('draft')) {
      const drafts = props.store.articles().filter((a) => a.status === 'Draft').length;
      setAssistantReply(
        `Ada ${props.store.articles().length} artikel tersimpan (${drafts} masih Draft). Anda bisa tambah atau ubah status di halaman Artikel.`,
      );
      props.onNavigate?.('artikel');
    } else if (lower.includes('proyek') || lower.includes('porto')) {
      const featured = props.store.projects().filter((p) => p.featured).length;
      setAssistantReply(
        `Tercatat ${props.store.projects().length} proyek portofolio (${featured} proyek unggulan). Membuka halaman Proyek & Porto.`,
      );
      props.onNavigate?.('proyek');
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
            placeholder="Tanyakan apa saja (mis: rekap orderan)"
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
