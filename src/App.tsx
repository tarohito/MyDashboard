import { Show, createSignal, onMount } from 'solid-js';
import './App.css';
import { TopBar } from './components/TopBar';
import {
  Sidebar,
  type NavSectionId,
  type PostsSubId,
} from './components/Sidebar';
import { DashboardContent } from './components/DashboardContent';
import { GlobalTooltipHost } from './components/GlobalTooltipHost';
import { MenuIcon } from './components/Icons';
import { LoginPage } from './components/LoginPage';
import { SecurityModal } from './components/SecurityModal';
import { createDashboardStore } from './data/dashboardStore';
import { createThemeController } from './data/themeStore';
import {
  fetchCurrentSession,
  logoutSession,
  type AuthSessionState,
} from './services/authClient';

function App() {
  const store = createDashboardStore();
  const { theme, setTheme } = createThemeController();

  // Session state kept strictly in memory (never in localStorage); cookie is HttpOnly
  const [session, setSession] = createSignal<AuthSessionState | null>(null);
  const [checkingSession, setCheckingSession] = createSignal(true);
  const [securityModalOpen, setSecurityModalOpen] = createSignal(false);

  const [activeNav, setActiveNav] = createSignal<NavSectionId>('dashboard');
  const [activePostsSub, setActivePostsSub] = createSignal<PostsSubId>('all');
  const [newPostTrigger, setNewPostTrigger] = createSignal(0);
  const [mobileMenuOpen, setMobileMenuOpen] = createSignal(false);

  onMount(async () => {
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
    if (nav === 'posts') {
      setActivePostsSub('all');
    }
    setMobileMenuOpen(false);
  };

  const handleSelectPostsSub = (sub: PostsSubId) => {
    setActiveNav('posts');
    setActivePostsSub(sub);
    setMobileMenuOpen(false);
  };

  const handleNewPostFromSidebar = () => {
    setActiveNav('posts');
    setMobileMenuOpen(false);
    setNewPostTrigger((n) => n + 1);
  };

  return (
    <Show
      when={!checkingSession()}
      fallback={
        <div class="login-page">
          <div class="auth-checking-pill">Memuat...</div>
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
              memberCount={store.totalMemberCount()}
              user={activeSession().user}
              theme={theme()}
              onChangeTheme={setTheme}
              onQuickMembers={() => handleSelectNav('members')}
              onQuickPosts={() => handleSelectPostsSub('scheduled')}
              onNavigateHome={() => handleSelectNav('dashboard')}
              onOpenSecurity={() => setSecurityModalOpen(true)}
              onLogout={handleLogout}
            />

            <div class="dashboard-frame">
              <Sidebar
                activeNav={activeNav()}
                activePostsSub={activePostsSub()}
                memberCount={store.totalMemberCount()}
                mobileOpen={mobileMenuOpen()}
                onSelectNav={handleSelectNav}
                onSelectPostsSub={handleSelectPostsSub}
                onNewPost={handleNewPostFromSidebar}
                onCloseMobile={() => setMobileMenuOpen(false)}
              />

              <main class="main-stage">
                <DashboardContent
                  store={store}
                  activeNav={activeNav()}
                  activePostsSub={activePostsSub()}
                  newPostTrigger={newPostTrigger()}
                  onSelectNav={handleSelectNav}
                  onSelectPostsSub={handleSelectPostsSub}
                />

                <button
                  type="button"
                  class="mobile-fab-menu-btn"
                  aria-label="Buka menu navigasi"
                  onClick={() => setMobileMenuOpen((v) => !v)}
                >
                  <MenuIcon size={20} />
                </button>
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

            <GlobalTooltipHost />
          </div>
        )}
      </Show>
    </Show>
  );
}

export default App;
