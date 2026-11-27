import { Show, createMemo, createSignal, onMount } from 'solid-js';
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
import { SecurityModal } from './components/SecurityModal';
import { createDashboardStore } from './data/dashboardStore';
import {
  fetchCurrentSession,
  logoutSession,
  type AuthSessionState,
} from './services/authClient';

function App() {
  const store = createDashboardStore();

  // Session state kept strictly in memory (never in localStorage); cookie is HttpOnly
  const [session, setSession] = createSignal<AuthSessionState | null>(null);
  const [checkingSession, setCheckingSession] = createSignal(true);
  const [securityModalOpen, setSecurityModalOpen] = createSignal(false);

  const [activeNav, setActiveNav] = createSignal<NavSectionId>('beranda');
  const [activeArtikelSub, setActiveArtikelSub] = createSignal<ArtikelSubId>('semua');
  const [activeProyekSub, setActiveProyekSub] = createSignal<ProyekSubId>('semua');
  const [activeOrderanSub, setActiveOrderanSub] = createSignal<OrderanSubId>('semua');
  const [mobileMenuOpen, setMobileMenuOpen] = createSignal(false);

  const [feedbackModalOpen, setFeedbackModalOpen] = createSignal(false);
  const [feedbackText, setFeedbackText] = createSignal('');
  const [feedbackSent, setFeedbackSent] = createSignal(false);

  onMount(async () => {
    // Clean up any legacy client-side auth keys
    try {
      localStorage.removeItem('mydashboard_v1_auth_email');
    } catch {
      // ignore
    }
    try {
      const active = await fetchCurrentSession();
      setSession(active);
    } catch {
      setSession(null);
    } finally {
      setCheckingSession(false);
    }
  });

  const activeOrderCount = createMemo(
    () => store.orders().filter((o) => o.status !== 'Selesai').length,
  );

  const handleAuthenticated = (newSession: AuthSessionState) => {
    setSession(newSession);
  };

  const handleLogout = async () => {
    const current = session();
    setSecurityModalOpen(false);
    setMobileMenuOpen(false);
    setSession(null);
    if (current?.csrfToken) {
      await logoutSession(current.csrfToken).catch(() => {});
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
    <Show
      when={!checkingSession()}
      fallback={
        <div class="login-page">
          <div class="auth-checking-pill">Memeriksa sesi aman...</div>
        </div>
      }
    >
      <Show
        when={session()}
        fallback={<LoginPage onAuthenticated={handleAuthenticated} />}
      >
        {(activeSession) => (
          <div class="app-shell">
            <TopBar
              activeOrderCount={activeOrderCount()}
              user={activeSession().user}
              onQuickOrders={() => handleSelectNav('orderan')}
              onNavigateHome={() => handleSelectNav('beranda')}
              onOpenSecurity={() => setSecurityModalOpen(true)}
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

            {/* Security & Active Sessions Modal */}
            <Show when={securityModalOpen()}>
              <SecurityModal
                user={activeSession().user}
                csrfToken={activeSession().csrfToken}
                onClose={() => setSecurityModalOpen(false)}
                onUserUpdated={(updatedUser) =>
                  setSession((prev) =>
                    prev ? { ...prev, user: updatedUser } : prev,
                  )
                }
                onLoggedOut={() => {
                  setSecurityModalOpen(false);
                  setSession(null);
                }}
              />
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
    </Show>
  );
}

export default App;
