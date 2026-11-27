import { Match, Show, Switch, createSignal, type Component } from 'solid-js';
import {
  loginWithPassword,
  registerAccount,
  verifyTwoFactorLogin,
  type AuthSessionState,
} from '../services/authClient';
import { BrandLogoIcon, EyeIcon, EyeOffIcon, ShieldLockIcon } from './Icons';

interface LoginPageProps {
  onAuthenticated: (session: AuthSessionState) => void;
}

export const LoginPage: Component<LoginPageProps> = (props) => {
  const [mode, setMode] = createSignal<'login' | 'register' | '2fa'>('login');
  const [name, setName] = createSignal('');
  const [email, setEmail] = createSignal('admin@mydashboard.id');
  const [password, setPassword] = createSignal('Studio#2026!Secure');
  const [showPassword, setShowPassword] = createSignal(false);

  const [challengeToken, setChallengeToken] = createSignal('');
  const [totpCode, setTotpCode] = createSignal('');
  const [submitting, setSubmitting] = createSignal(false);
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);

  const handleLoginSubmit = async (e: Event) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedEmail = email().trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Masukkan alamat email yang valid.');
      return;
    }
    if (password().length < 8) {
      setErrorMsg('Kata sandi minimal 8 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await loginWithPassword(trimmedEmail, password());
      if ('requiresTwoFactor' in res && res.requiresTwoFactor) {
        setChallengeToken(res.challengeToken);
        setTotpCode('');
        setMode('2fa');
        return;
      }
      props.onAuthenticated(res as AuthSessionState);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk ke akun.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: Event) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedName = name().trim();
    const trimmedEmail = email().trim().toLowerCase();
    if (trimmedName.length < 2) {
      setErrorMsg('Nama minimal 2 karakter.');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Masukkan alamat email yang valid.');
      return;
    }
    if (password().length < 8) {
      setErrorMsg('Kata sandi minimal 8 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await registerAccount(trimmedName, trimmedEmail, password());
      props.onAuthenticated(session);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Pendaftaran gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTwoFactorSubmit = async (e: Event) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanCode = totpCode().trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMsg('Masukkan 6 digit kode autentikator.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await verifyTwoFactorLogin(challengeToken(), cleanCode);
      props.onAuthenticated(session);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Kode 2FA tidak valid.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await loginWithPassword(
        'admin@mydashboard.id',
        'Studio#2026!Secure',
      );
      if ('requiresTwoFactor' in res && res.requiresTwoFactor) {
        setChallengeToken(res.challengeToken);
        setTotpCode('');
        setMode('2fa');
        return;
      }
      props.onAuthenticated(res as AuthSessionState);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk dengan akun demo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div class="login-page">
      {/* Background Masonry Showcase (alternating slow vertical marquee) */}
      <div class="login-masonry" aria-hidden="true">
        <div class="masonry-col masonry-col-1">
          <div class="masonry-track track-down">
            {[0, 1].map(() => (
              <div class="masonry-group">
                <div class="masonry-tile tile-dark-quote">
                  <span class="tile-badge">ARTIKEL</span>
                  <p class="tile-quote">
                    “Membangun sistem konten dan portofolio yang ringan dengan SolidJS.”
                  </p>
                  <span class="tile-meta">STUDIO TAROHITO</span>
                </div>
                <div class="masonry-tile tile-warm-art">
                  <span class="tile-brand-word">MyDashboard</span>
                </div>
                <div class="masonry-tile tile-dark-quote">
                  <p class="tile-quote">
                    Semua artikel, proyek portofolio, dan pencatatan orderan jasa kini tersusun dalam satu ruang kerja.
                  </p>
                  <span class="tile-meta">RINGKASAN LIVE</span>
                </div>
                <div class="masonry-tile tile-brand-purple">
                  <span class="tile-badge">REALTIME</span>
                  <p class="tile-quote">Update instan tanpa reload halaman.</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div class="masonry-col masonry-col-2">
          <div class="masonry-track track-up">
            {[0, 1].map(() => (
              <div class="masonry-group">
                <div class="masonry-tile tile-cream">
                  <span class="tile-cream-title">Porto &amp; Klien</span>
                  <span class="tile-cream-sub">Showcase proyek unggulan</span>
                </div>
                <div class="masonry-tile tile-brand-purple">
                  <BrandLogoIcon size={40} />
                  <span class="tile-purple-label">SolidJS UI</span>
                </div>
                <div class="masonry-tile tile-dark-card">
                  <span class="tile-meta">ORDERAN JASA</span>
                  <p class="tile-quote">4 Proyek Aktif · Terpantau</p>
                </div>
                <div class="masonry-tile tile-teal-art">
                  <span class="tile-teal-pill">Dashboard</span>
                  <span class="tile-teal-pill">CMS</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div class="masonry-col masonry-col-3">
          <div class="masonry-track track-down-slow">
            {[0, 1].map(() => (
              <div class="masonry-group">
                <div class="masonry-tile tile-dark-card">
                  <span class="tile-badge">CMS</span>
                  <p class="tile-quote">Kelola Draft &amp; Publikasi Artikel dalam sekali klik.</p>
                </div>
                <div class="masonry-tile tile-stripe-accent">
                  <span class="tile-brand-word">Design System</span>
                </div>
                <div class="masonry-tile tile-dark-quote">
                  <span class="tile-badge">UI / UX</span>
                  <p class="tile-quote">Skala rounded dinamis &amp; konsisten di setiap halaman.</p>
                  <span class="tile-meta">CONSISTENT RADIUS</span>
                </div>
                <div class="masonry-tile tile-cream">
                  <span class="tile-cream-title">Artikel Live</span>
                  <span class="tile-cream-sub">Terbit &amp; draft terorganisir</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div class="masonry-col masonry-col-4">
          <div class="masonry-track track-up-slow">
            {[0, 1].map(() => (
              <div class="masonry-group">
                <div class="masonry-tile tile-dark-quote">
                  <p class="tile-quote">
                    Catatan orderan jasa, nominal, dan deadline klien tercatat rapi tanpa spreadsheet terpisah.
                  </p>
                  <span class="tile-meta">MANAJEMEN ORDER</span>
                </div>
                <div class="masonry-tile tile-teal-art">
                  <span class="tile-teal-pill">Web App</span>
                  <span class="tile-teal-pill">UI/UX</span>
                  <span class="tile-teal-pill">SEO</span>
                </div>
                <div class="masonry-tile tile-dark-card">
                  <span class="tile-badge">2026</span>
                  <p class="tile-quote">Studio Portofolio &amp; Layanan Jasa Digital</p>
                </div>
                <div class="masonry-tile tile-warm-art">
                  <span class="tile-brand-word">Porto Studio</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div class="login-vignette" aria-hidden="true" />

      {/* Centered Login Card */}
      <main class="login-card" aria-label="Halaman Login">
        <div class="login-card-brand">
          <span class="login-brand-chip">
            <BrandLogoIcon size={20} />
          </span>
          <span class="login-brand-name">MyDashboard</span>
          <span class="tag-pill" style={{ 'margin-left': 'auto' }}>
            HttpOnly · 2FA
          </span>
        </div>

        <Switch>
          <Match when={mode() === 'login'}>
            <h1 class="login-heading">Masuk ke Dasbor.</h1>

            <form class="login-form" onSubmit={handleLoginSubmit} novalidate>
              <label class="form-field">
                <span>Alamat email</span>
                <input
                  type="email"
                  class="domain-input login-input"
                  placeholder="admin@mydashboard.id"
                  autocomplete="email"
                  value={email()}
                  onInput={(e) => setEmail(e.currentTarget.value)}
                />
              </label>

              <label class="form-field">
                <span>Kata sandi</span>
                <div class="password-input-wrap">
                  <input
                    type={showPassword() ? 'text' : 'password'}
                    class="domain-input login-input password-input-inner"
                    placeholder="Masukkan kata sandi"
                    autocomplete="current-password"
                    value={password()}
                    onInput={(e) => setPassword(e.currentTarget.value)}
                  />
                  <button
                    type="button"
                    class="password-toggle-btn"
                    aria-label={showPassword() ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword() ? <EyeOffIcon size={17} /> : <EyeIcon size={17} />}
                  </button>
                </div>
                <span class="login-helper-text">
                  Dilindungi scrypt KDF, HttpOnly cookie &amp; proteksi brute-force.
                </span>
              </label>

              <Show when={errorMsg()}>
                {(err) => (
                  <div class="login-error-banner" role="alert">
                    {err()}
                  </div>
                )}
              </Show>

              <button
                type="submit"
                class="btn-primary login-submit-btn"
                disabled={submitting()}
              >
                <span>{submitting() ? 'Memverifikasi...' : 'Masuk'}</span>
                <span aria-hidden="true">→</span>
              </button>

              <button
                type="button"
                class="subview-back-btn login-demo-btn"
                disabled={submitting()}
                onClick={handleDemoLogin}
              >
                Masuk Cepat (Akun Demo)
              </button>
            </form>

            <p class="login-legal">
              Belum punya akun?{' '}
              <button
                type="button"
                class="login-legal-link"
                onClick={() => {
                  setErrorMsg(null);
                  setPassword('');
                  setMode('register');
                }}
              >
                Daftar akun baru
              </button>
            </p>
          </Match>

          <Match when={mode() === 'register'}>
            <h1 class="login-heading">Buat Akun Baru.</h1>

            <form class="login-form" onSubmit={handleRegisterSubmit} novalidate>
              <label class="form-field">
                <span>Nama lengkap / Studio</span>
                <input
                  type="text"
                  class="domain-input login-input"
                  placeholder="Contoh: Studio Tarohito"
                  autocomplete="name"
                  value={name()}
                  onInput={(e) => setName(e.currentTarget.value)}
                />
              </label>

              <label class="form-field">
                <span>Alamat email</span>
                <input
                  type="email"
                  class="domain-input login-input"
                  placeholder="nama@domain.id"
                  autocomplete="email"
                  value={email()}
                  onInput={(e) => setEmail(e.currentTarget.value)}
                />
              </label>

              <label class="form-field">
                <span>Kata sandi</span>
                <div class="password-input-wrap">
                  <input
                    type={showPassword() ? 'text' : 'password'}
                    class="domain-input login-input password-input-inner"
                    placeholder="Minimal 8 karakter"
                    autocomplete="new-password"
                    value={password()}
                    onInput={(e) => setPassword(e.currentTarget.value)}
                  />
                  <button
                    type="button"
                    class="password-toggle-btn"
                    aria-label={showPassword() ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword() ? <EyeOffIcon size={17} /> : <EyeIcon size={17} />}
                  </button>
                </div>
                <span class="login-helper-text">
                  Minimal 8 karakter, hindari kata sandi umum.
                </span>
              </label>

              <Show when={errorMsg()}>
                {(err) => (
                  <div class="login-error-banner" role="alert">
                    {err()}
                  </div>
                )}
              </Show>

              <button
                type="submit"
                class="btn-primary login-submit-btn"
                disabled={submitting()}
              >
                <span>{submitting() ? 'Mendaftarkan...' : 'Daftar & Masuk'}</span>
                <span aria-hidden="true">→</span>
              </button>
            </form>

            <p class="login-legal">
              Sudah punya akun?{' '}
              <button
                type="button"
                class="login-legal-link"
                onClick={() => {
                  setErrorMsg(null);
                  setMode('login');
                }}
              >
                Kembali ke Login
              </button>
            </p>
          </Match>

          <Match when={mode() === '2fa'}>
            <div style={{ display: 'flex', 'align-items': 'center', gap: '8px', 'margin-bottom': '8px' }}>
              <ShieldLockIcon size={22} />
              <h1 class="login-heading" style={{ margin: 0 }}>
                Verifikasi 2FA.
              </h1>
            </div>

            <form class="login-form" onSubmit={handleTwoFactorSubmit} novalidate>
              <p class="login-helper-text" style={{ margin: '0 0 4px', 'font-size': '13px' }}>
                Masukkan kode 6-digit dari aplikasi autentikator Anda untuk menyelesaikan login.
              </p>

              <label class="form-field">
                <span>Kode Autentikator (TOTP)</span>
                <input
                  type="text"
                  inputmode="numeric"
                  maxLength={6}
                  class="domain-input login-input"
                  placeholder="000000"
                  autocomplete="one-time-code"
                  value={totpCode()}
                  onInput={(e) => setTotpCode(e.currentTarget.value)}
                />
              </label>

              <Show when={errorMsg()}>
                {(err) => (
                  <div class="login-error-banner" role="alert">
                    {err()}
                  </div>
                )}
              </Show>

              <button
                type="submit"
                class="btn-primary login-submit-btn"
                disabled={submitting()}
              >
                <span>{submitting() ? 'Memverifikasi...' : 'Verifikasi & Masuk'}</span>
                <span aria-hidden="true">→</span>
              </button>

              <button
                type="button"
                class="subview-back-btn login-demo-btn"
                onClick={() => {
                  setErrorMsg(null);
                  setMode('login');
                }}
              >
                ← Kembali
              </button>
            </form>
          </Match>
        </Switch>
      </main>
    </div>
  );
};
