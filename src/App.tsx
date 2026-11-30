import { Show, createEffect, createSignal, onMount } from 'solid-js';
import './App.css';
import { TopBar } from './components/TopBar';
import {
  Sidebar,
  type NavSectionId,
  type PostsSubId,
} from './components/Sidebar';
import { AccountSettingsView, type AccountSubId } from './components/AccountSettingsView';
import { DashboardContent } from './components/DashboardContent';
import { GlobalTooltipHost } from './components/GlobalTooltipHost';
import { MenuIcon } from './components/Icons';
import { LoginPage } from './components/LoginPage';
import { SecurityModal } from './components/SecurityModal';
import { createDashboardStore } from './data/dashboardStore';
import { syncMediaLibrary } from './data/mediaLibrary';
import { createThemeController } from './data/themeStore';
import {
  fetchCurrentSession,
  logoutSession,
  type AuthSessionState,
} from './services/authClient';
import { setCmsCsrfToken } from './services/cmsClient';

function App() {
  const store = createDashboardStore();
  const { theme, setTheme } = createThemeController();

  // Session state kept strictly in memory (never in localStorage); cookie is HttpOnly
  const [session, setSession] = createSignal<AuthSessionState | null>(null);
  const [checkingSession, setCheckingSession] = createSignal(true);
  const [securityModalOpen, setSecurityModalOpen] = createSignal(false);

  const [activeNav, setActiveNav] = createSignal<NavSectionId>('dashboard');
  const [activePostsSub, setActivePostsSub] = createSignal<PostsSubId>('all');
  const [accountTab, setAccountTab] = createSignal<AccountSubId>('info');
  const [newPostTrigger, setNewPostTrigger] = createSignal(0);
  const [mobileMenuOpen, setMobileMenuOpen] = createSignal(false);

  createEffect(() => {
    const active = session();
    setCmsCsrfToken(active?.csrfToken ?? '');
    if (active) {
      void store.syncPostsFromServer();
      void syncMediaLibrary();
    }
  });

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
    setActiveNav('dashboard');
    setSession(newSession);
  };

  const handleLogout = async () => {
    const current = session();
    setSecurityModalOpen(false);
    setMobileMenuOpen(false);
    setActiveNav('dashboard');
    setSession(null);
    if (current?.csrfToken) {
      await logoutSession(current.csrfToken).catch(() => {});
    }
  };

  let beforeLeaveGuard: ((proceed: () => void) => boolean) | null = null;

  const guardNavigation = (proceed: () => void) => {
    if (beforeLeaveGuard && beforeLeaveGuard(proceed)) {
      return;
    }
    proceed();
  };

  const handleSelectNav = (nav: NavSectionId) => {
    guardNavigation(() => {
      setActiveNav(nav);
      if (nav === 'posts') {
        setActivePostsSub('all');
      }
      setMobileMenuOpen(false);
    });
  };

  const handleSelectPostsSub = (sub: PostsSubId) => {
    guardNavigation(() => {
      setActiveNav('posts');
      setActivePostsSub(sub);
      setMobileMenuOpen(false);
    });
  };

  const handleOpenAccountInfo = (tab: AccountSubId = 'info') => {
    guardNavigation(() => {
      setAccountTab(tab);
      setActiveNav('account');
      setMobileMenuOpen(false);
    });
  };

  const handleNewPostFromSidebar = () => {
    guardNavigation(() => {
      setActiveNav('posts');
      setMobileMenuOpen(false);
      setNewPostTrigger((n) => n + 1);
    });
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
              user={activeSession().user}
              theme={theme()}
              onChangeTheme={setTheme}
              onQuickPosts={() => handleSelectPostsSub('scheduled')}
              onNavigateHome={() => handleSelectNav('dashboard')}
              onOpenAccountInfo={() => handleOpenAccountInfo('info')}
              onOpenSecurity={() => handleOpenAccountInfo('security')}
              onLogout={handleLogout}
            />

            <div class="dashboard-frame">
              <Sidebar
                activeNav={activeNav()}
                activePostsSub={activePostsSub()}
                userRole={activeSession().user.role}
                minimized={activeNav() === 'account'}
                mobileOpen={mobileMenuOpen()}
                onSelectNav={handleSelectNav}
                onSelectPostsSub={handleSelectPostsSub}
                onNewPost={handleNewPostFromSidebar}
                onCloseMobile={() => setMobileMenuOpen(false)}
              />

              <main class="main-stage">
                <Show
                  when={activeNav() !== 'account'}
                  fallback={
                    <AccountSettingsView
                      user={activeSession().user}
                      csrfToken={activeSession().csrfToken}
                      activeTab={accountTab()}
                      onSelectTab={setAccountTab}
                      onOpenUsers={() => handleSelectNav('users')}
                      onOpenSecurityModal={() => setSecurityModalOpen(true)}
                      onLoggedOut={() => {
                        setSecurityModalOpen(false);
                        setActiveNav('dashboard');
                        setSession(null);
                      }}
                    />
                  }
                >
                  <DashboardContent
                    store={store}
                    currentUser={activeSession().user}
                    csrfToken={activeSession().csrfToken}
                    activeNav={activeNav()}
                    activePostsSub={activePostsSub()}
                    newPostTrigger={newPostTrigger()}
                    onSelectNav={handleSelectNav}
                    onSelectPostsSub={handleSelectPostsSub}
                    onRegisterLeaveGuard={(fn) => {
                      beforeLeaveGuard = fn;
                    }}
                    onCurrentUserUpdated={(updatedUser) =>
                      setSession((prev) =>
                        prev ? { ...prev, user: updatedUser } : prev,
                      )
                    }
                  />
                </Show>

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
