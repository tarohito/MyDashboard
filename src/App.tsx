import { Show, createMemo, createSignal } from 'solid-js';
import './App.css';
import { TopBar } from './components/TopBar';
import {
  Sidebar,
  type ArtikelSubId,
  type NavSectionId,
  type OrderanSubId,
  type ProyekSubId,
} from './components/Sidebar';
import { DashboardContent } from './components/DashboardContent';
import { FloatingPrompt } from './components/FloatingPrompt';
import { LoginPage } from './components/LoginPage';
import { createDashboardStore } from './data/dashboardStore';

const AUTH_STORAGE_KEY = 'mydashboard_v1_auth_email';

function loadAuthEmail(): string | null {
  try {
    return localStorage.getItem(AUTH_STORAGE_KEY);
  } catch {
    return null;
  }
}

function App() {
  const store = createDashboardStore();

  const [authEmail, setAuthEmail] = createSignal<string | null>(loadAuthEmail());
  const [activeNav, setActiveNav] = createSignal<NavSectionId>('beranda');
  const [activeArtikelSub, setActiveArtikelSub] = createSignal<ArtikelSubId>('semua');
  const [activeProyekSub, setActiveProyekSub] = createSignal<ProyekSubId>('semua');
  const [activeOrderanSub, setActiveOrderanSub] = createSignal<OrderanSubId>('semua');
  const [mobileMenuOpen, setMobileMenuOpen] = createSignal(false);

  const [feedbackModalOpen, setFeedbackModalOpen] = createSignal(false);
  const [feedbackText, setFeedbackText] = createSignal('');
  const [feedbackSent, setFeedbackSent] = createSignal(false);

  const activeOrderCount = createMemo(
    () => store.orders().filter((o) => o.status !== 'Selesai').length,
  );

  const handleLogin = (email: string) => {
    setAuthEmail(email);
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, email);
    } catch {
      // ignore storage errors
    }
  };

  const handleLogout = () => {
    setAuthEmail(null);
    setMobileMenuOpen(false);
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  };

  const handleSelectNav = (nav: NavSectionId) => {
    setActiveNav(nav);
    setMobileMenuOpen(false);
  };

  const handleSelectArtikelSub = (sub: ArtikelSubId) => {
    setActiveNav('artikel');
    setActiveArtikelSub(sub);
    setMobileMenuOpen(false);
  };

  const handleSelectProyekSub = (sub: ProyekSubId) => {
    setActiveNav('proyek');
    setActiveProyekSub(sub);
    setMobileMenuOpen(false);
  };

  const handleSelectOrderanSub = (sub: OrderanSubId) => {
    setActiveNav('orderan');
    setActiveOrderanSub(sub);
    setMobileMenuOpen(false);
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
    <Show when={authEmail()} fallback={<LoginPage onLogin={handleLogin} />}>
      {(email) => (
        <div class="app-shell">
          <TopBar
            activeOrderCount={activeOrderCount()}
            userEmail={email()}
            onQuickOrders={() => handleSelectNav('orderan')}
            onNavigateHome={() => handleSelectNav('beranda')}
            onLogout={handleLogout}
          />

          <div class="dashboard-frame">
            <Sidebar
              activeNav={activeNav()}
              activeArtikelSub={activeArtikelSub()}
              activeProyekSub={activeProyekSub()}
              activeOrderanSub={activeOrderanSub()}
              mobileOpen={mobileMenuOpen()}
              onSelectNav={handleSelectNav}
              onSelectArtikelSub={handleSelectArtikelSub}
              onSelectProyekSub={handleSelectProyekSub}
              onSelectOrderanSub={handleSelectOrderanSub}
              onOpenFeedback={() => {
                setMobileMenuOpen(false);
                setFeedbackModalOpen(true);
              }}
              onCloseMobile={() => setMobileMenuOpen(false)}
            />

            <main class="main-stage">
              <DashboardContent
                store={store}
                activeNav={activeNav()}
                activeArtikelSub={activeArtikelSub()}
                activeProyekSub={activeProyekSub()}
                activeOrderanSub={activeOrderanSub()}
                onSelectNav={handleSelectNav}
                onSelectArtikelSub={handleSelectArtikelSub}
                onSelectProyekSub={handleSelectProyekSub}
                onSelectOrderanSub={handleSelectOrderanSub}
              />

              <FloatingPrompt
                store={store}
                onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)}
                onNavigate={(nav) => handleSelectNav(nav)}
              />
            </main>
          </div>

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
                  <div class="modal-actions">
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
      )}
    </Show>
  );
}

export default App;
