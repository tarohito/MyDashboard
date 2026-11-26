import { Show, createSignal, type Component } from 'solid-js';
import { ArrowUpIcon, DockPanelIcon, MenuIcon, MicIcon, SparkleAgentIcon } from './Icons';

interface FloatingPromptProps {
  onSuggestAction?: (action: 'search' | 'transfer' | 'dns') => void;
  onToggleMobileMenu?: () => void;
}

export const FloatingPrompt: Component<FloatingPromptProps> = (props) => {
  const [query, setQuery] = createSignal('');
  const [listening, setListening] = createSignal(false);
  const [assistantReply, setAssistantReply] = createSignal<string | null>(null);

  const hasText = () => query().trim().length > 0;

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    const text = query().trim();
    if (!text) return;

    const lower = text.toLowerCase();
    if (lower.includes('transfer')) {
      setAssistantReply(
        'Untuk mentransfer domain, siapkan kode EPP/Auth dari registrar lama lalu masukkan pada menu Transfer domain.',
      );
      props.onSuggestAction?.('transfer');
    } else if (lower.includes('dns') || lower.includes('nameserver')) {
      setAssistantReply(
        'Anda dapat mengelola A, CNAME, MX, dan TXT record melalui tab DNS di panel sebelah kiri.',
      );
      props.onSuggestAction?.('dns');
    } else {
      setAssistantReply(
        `Siap membantu terkait "${text}". Gunakan tombol "Beli domain baru" untuk memeriksa ketersediaan domain .com atau .id secara langsung.`,
      );
    }
    setQuery('');
  };

  return (
    <div class="floating-prompt-wrap">
      <Show when={assistantReply()}>
        {(reply) => (
          <div class="ai-reply-popover" role="status">
            <div class="ai-reply-top">
              <span>Asisten AI</span>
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
            placeholder="Tanyakan apa saja"
            aria-label="Tanyakan apa saja kepada asisten AI"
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
              aria-label="Tampilkan atau sembunyikan asisten"
              title="Panel asisten"
              onClick={() =>
                setAssistantReply((prev) =>
                  prev
                    ? null
                    : 'Halo! Tanyakan apa saja tentang pembelian domain baru, transfer domain, atau pengaturan DNS.',
                )
              }
            >
              <DockPanelIcon size={19} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
