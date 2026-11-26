import { Show, createSignal } from 'solid-js';
import './App.css';
import { TopBar } from './components/TopBar';
import { Sidebar, type DomainSubId, type NavSectionId } from './components/Sidebar';
import { DomainContent } from './components/DomainContent';
import { FloatingPrompt } from './components/FloatingPrompt';

function App() {
  const [activeNav, setActiveNav] = createSignal<NavSectionId>('domain');
  const [activeDomainSub, setActiveDomainSub] = createSignal<DomainSubId>('pencarian');
  const [domainSearchActive, setDomainSearchActive] = createSignal(false);
  const [mobileMenuOpen, setMobileMenuOpen] = createSignal(false);

  const [referralModalOpen, setReferralModalOpen] = createSignal(false);
  const [copiedReferral, setCopiedReferral] = createSignal(false);

  const [feedbackModalOpen, setFeedbackModalOpen] = createSignal(false);
  const [feedbackText, setFeedbackText] = createSignal('');
  const [feedbackSent, setFeedbackSent] = createSignal(false);

  const handleSelectNav = (nav: NavSectionId) => {
    setActiveNav(nav);
    setDomainSearchActive(false);
    setMobileMenuOpen(false);
  };

  const handleSelectDomainSub = (sub: DomainSubId) => {
    setActiveNav('domain');
    setActiveDomainSub(sub);
    setDomainSearchActive(false);
    setMobileMenuOpen(false);
  };

  const handleCopyReferral = () => {
    navigator.clipboard?.writeText('https://hostinger.co.id/?REFERRALCODE=SOLIDJS435').catch(() => {});
    setCopiedReferral(true);
    setTimeout(() => setCopiedReferral(false), 2000);
  };

  const handleSubmitFeedback = (e: Event) => {
    e.preventDefault();
    if (!feedbackText().trim()) return;
    setFeedbackSent(true);
    setFeedbackText('');
    setTimeout(() => {
      setFeedbackSent(false);
      setFeedbackModalOpen(false);
    }, 1300);
  };

  return (
    <div class="app-shell">
      <TopBar
        onOpenReferral={() => setReferralModalOpen(true)}
        onNavigateHome={() => handleSelectNav('beranda')}
      />

      <div class="dashboard-frame">
        <Sidebar
          activeNav={activeNav()}
          activeDomainSub={activeDomainSub()}
          mobileOpen={mobileMenuOpen()}
          onSelectNav={handleSelectNav}
          onSelectDomainSub={handleSelectDomainSub}
          onOpenFeedback={() => {
            setMobileMenuOpen(false);
            setFeedbackModalOpen(true);
          }}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main class="main-stage">
          <DomainContent
            activeNav={activeNav()}
            activeDomainSub={activeDomainSub()}
            domainSearchActive={domainSearchActive()}
            onEnterDomainSearch={() => setDomainSearchActive(true)}
            onExitDomainSearch={() => setDomainSearchActive(false)}
            onSelectDomainSub={handleSelectDomainSub}
            onSelectNav={handleSelectNav}
          />

          <FloatingPrompt
            onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)}
            onSuggestAction={(action) => {
              setActiveNav('domain');
              if (action === 'transfer') {
                setActiveDomainSub('transfer');
              } else if (action === 'dns') {
                setActiveDomainSub('dns');
              } else {
                setActiveDomainSub('pencarian');
              }
            }}
          />
        </main>
      </div>

      {/* Referral Modal */}
      <Show when={referralModalOpen()}>
        <div class="modal-backdrop" onClick={() => setReferralModalOpen(false)}>
          <div class="modal-card" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h2 class="modal-title">Ajak teman &amp; raih komisi hingga $435</h2>
              <button
                type="button"
                class="modal-close"
                aria-label="Tutup modal"
                onClick={() => setReferralModalOpen(false)}
              >
                ×
              </button>
            </div>
            <p class="modal-body">
              Bagikan tautan referral di bawah ini dan dapatkan komisi setiap kali teman Anda membeli paket hosting.
            </p>
            <div class="referral-copy-box">
              <code>https://hostinger.co.id/?REFERRALCODE=SOLIDJS435</code>
              <button type="button" class="btn-outline-purple" onClick={handleCopyReferral}>
                {copiedReferral() ? 'Tersalin ✓' : 'Salin'}
              </button>
            </div>
          </div>
        </div>
      </Show>

      {/* Feedback Modal */}
      <Show when={feedbackModalOpen()}>
        <div class="modal-backdrop" onClick={() => setFeedbackModalOpen(false)}>
          <div class="modal-card" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h2 class="modal-title">Beri masukan</h2>
              <button
                type="button"
                class="modal-close"
                aria-label="Tutup modal masukan"
                onClick={() => setFeedbackModalOpen(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSubmitFeedback}>
              <p class="modal-body">
                Sampaikan saran atau pengalaman Anda menggunakan dashboard ini.
              </p>
              <textarea
                class="feedback-textarea"
                placeholder="Tulis masukan Anda di sini..."
                value={feedbackText()}
                onInput={(e) => setFeedbackText(e.currentTarget.value)}
              />
              <div style={{ display: 'flex', 'justify-content': 'flex-end', 'margin-top': '12px', gap: '8px' }}>
                <button
                  type="button"
                  class="subview-back-btn"
                  onClick={() => setFeedbackModalOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" class="btn-primary">
                  {feedbackSent() ? 'Terkirim ✓' : 'Kirim masukan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </Show>
    </div>
  );
}

export default App;
