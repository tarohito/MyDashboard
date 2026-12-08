import { Show, createEffect, createSignal, onCleanup, onMount } from 'solid-js';
import './App.css';
import { TopBar } from './components/TopBar';
import {
  Sidebar,
  type NavSectionId,
  type PostsSubId,
} from './components/Sidebar';
import { AccountSettingsView, type AccountSubId } from './components/AccountSettingsView';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { DashboardContent } from './components/DashboardContent';
import { ErrorToastHost } from './components/ErrorToastHost';
import { GlobalTooltipHost } from './components/GlobalTooltipHost';
import { MenuIcon } from './components/Icons';
import { LoginPage } from './components/LoginPage';
import { SecurityModal } from './components/SecurityModal';
import { createDashboardStore } from './data/dashboardStore';
import { notifyError, setNetworkOffline } from './data/errorStore';
import { syncMediaLibrary } from './data/mediaLibrary';
import { createThemeController } from './data/themeStore';
import { ApiError, setUnauthorizedHandler } from './services/apiError';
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
      void store.syncTagsFromServer();
      void store.syncServicesFromServer();
      if (active.user.role !== 'Author') {
        void store.syncOrdersFromServer();
      }
      void syncMediaLibrary();
    }
  });

  onMount(async () => {
    const handleWindowError = (event: ErrorEvent) => {
      // Ignore benign browser ResizeObserver loop notifications
      if (event.message && /ResizeObserver loop/i.test(event.message)) return;
      console.error('[window.error]', event.error ?? event.message);
      notifyError(event.error ?? event.message, {
        title: 'Kesalahan Aplikasi',
      });
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      console.error('[unhandledrejection]', event.reason);
      notifyError(event.reason, {
        title: 'Operasi Gagal',
      });
    };

    const handleOnline = () => setNetworkOffline(false);
    const handleOffline = () => setNetworkOffline(true);

    window.addEventListener('error', handleWindowError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    setUnauthorizedHandler((err) => {
      if (session()) {
        setSecurityModalOpen(false);
        setMobileMenuOpen(false);
        setActiveNav('dashboard');
        setSession(null);
        notifyError(err, { title: 'Sesi Berakhir' });
      }
    });

    onCleanup(() => {
      window.removeEventListener('error', handleWindowError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      setUnauthorizedHandler(null);
    });

    try {
      localStorage.removeItem('mydashboard_v1_auth_email');
    } catch {
      // ignore
    }
    try {
      const active = await fetchCurrentSession();
      setSession(active);
    } catch (err) {
      setSession(null);
      // 401 simply means the user is not logged in yet; notify for network/5xx failures
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Terhubung ke Server' });
      }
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
      await logoutSession(current.csrfToken).catch((err) => {
        // Session already cleared locally; log silently unless unexpected
        console.warn('[logout] gagal menghapus sesi di server:', err);
      });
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
    <>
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
                  userId={activeSession().user.id}
                  userRole={activeSession().user.role}
                  minimized={activeNav() === 'account'}
                  mobileOpen={mobileMenuOpen()}
                  onSelectNav={handleSelectNav}
                  onNewPost={handleNewPostFromSidebar}
                  onCloseMobile={() => setMobileMenuOpen(false)}
                />

                <main class="main-stage">
                  <Show
                    when={activeNav() !== 'account'}
                    fallback={
                      <AppErrorBoundary variant="section" contextLabel="Pengaturan Akun">
                        <AccountSettingsView
                          user={activeSession().user}
                          csrfToken={activeSession().csrfToken}
                          activeTab={accountTab()}
                          onSelectTab={setAccountTab}
                          onOpenUsers={() => handleSelectNav('users')}
                          onOpenSecurityModal={() => setSecurityModalOpen(true)}
                          onCurrentUserUpdated={(updatedUser) =>
                            setSession((prev) =>
                              prev ? { ...prev, user: updatedUser } : prev,
                            )
                          }
                          onLoggedOut={() => {
                            setSecurityModalOpen(false);
                            setActiveNav('dashboard');
                            setSession(null);
                          }}
                        />
                      </AppErrorBoundary>
                    }
                  >
                    <AppErrorBoundary variant="section" contextLabel="Konten Dasbor">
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
                    </AppErrorBoundary>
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

      <ErrorToastHost />
    </>
  );
}

export default App;
