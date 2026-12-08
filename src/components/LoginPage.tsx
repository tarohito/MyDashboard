import { Match, Show, Switch, createSignal, onMount, type Component } from 'solid-js';
import { getErrorMessage } from '../services/apiError';
import {
  fetchAuthConfig,
  loginWithDemoAccount,
  loginWithPassword,
  registerAccount,
  verifyTwoFactorLogin,
  type AuthSessionState,
} from '../services/authClient';
import {
  focusFirstInvalidField,
  validateEmail,
  validatePassword,
  validateRequiredText,
  validateSixDigitCode,
} from '../utils/formValidation';
import rolabLogo from '../assets/logo.svg';
import { FieldError } from './FieldError';
import { BrandLogoIcon, EyeIcon, EyeOffIcon, ShieldLockIcon } from './Icons';

interface LoginPageProps {
  onAuthenticated: (session: AuthSessionState) => void;
}

export const LoginPage: Component<LoginPageProps> = (props) => {
  const [mode, setMode] = createSignal<'login' | 'register' | '2fa'>('login');
  const [demoLoginEnabled, setDemoLoginEnabled] = createSignal(false);
  const [publicRegisterEnabled, setPublicRegisterEnabled] = createSignal(false);
  const [name, setName] = createSignal('');
  const [email, setEmail] = createSignal('');
  const [password, setPassword] = createSignal('');
  const [showPassword, setShowPassword] = createSignal(false);

  const [challengeToken, setChallengeToken] = createSignal('');
  const [totpCode, setTotpCode] = createSignal('');
  const [submitting, setSubmitting] = createSignal(false);
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);

  const [nameError, setNameError] = createSignal<string | null>(null);
  const [emailError, setEmailError] = createSignal<string | null>(null);
  const [passwordError, setPasswordError] = createSignal<string | null>(null);
  const [totpError, setTotpError] = createSignal<string | null>(null);

  onMount(() => {
    void fetchAuthConfig()
      .then((cfg) => {
        setDemoLoginEnabled(Boolean(cfg.demoLoginEnabled));
        setPublicRegisterEnabled(Boolean(cfg.publicRegisterEnabled));
      })
      .catch(() => {
        // Fail closed: keep demo login and public registration hidden if config cannot be fetched
        setDemoLoginEnabled(false);
        setPublicRegisterEnabled(false);
      });
  });

  const clearAllErrors = () => {
    setErrorMsg(null);
    setNameError(null);
    setEmailError(null);
    setPasswordError(null);
    setTotpError(null);
  };

  const handleLoginSubmit = async (e: Event) => {
    e.preventDefault();
    setErrorMsg(null);
    const eErr = validateEmail(email());
    const pErr = validatePassword(password(), { required: true, minLength: 8 });
    setEmailError(eErr);
    setPasswordError(pErr);

    if (
      focusFirstInvalidField([
        ['login-email', eErr],
        ['login-password', pErr],
      ])
    ) {
      return;
    }

    const trimmedEmail = email().trim().toLowerCase();
    setSubmitting(true);
    try {
      const res = await loginWithPassword(trimmedEmail, password());
      if ('requiresTwoFactor' in res && res.requiresTwoFactor) {
        setChallengeToken(res.challengeToken);
        setTotpCode('');
        clearAllErrors();
        setMode('2fa');
        return;
      }
      props.onAuthenticated(res as AuthSessionState);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Gagal masuk ke akun.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: Event) => {
    e.preventDefault();
    setErrorMsg(null);
    const nErr = validateRequiredText(name(), 'Nama lengkap', { minLength: 2, maxLength: 80 });
    const eErr = validateEmail(email());
    const pErr = validatePassword(password(), { required: true, minLength: 8 });
    setNameError(nErr);
    setEmailError(eErr);
    setPasswordError(pErr);

    if (
      focusFirstInvalidField([
        ['register-name', nErr],
        ['register-email', eErr],
        ['register-password', pErr],
      ])
    ) {
      return;
    }

    const trimmedName = name().trim();
    const trimmedEmail = email().trim().toLowerCase();
    setSubmitting(true);
    try {
      const session = await registerAccount(trimmedName, trimmedEmail, password());
      props.onAuthenticated(session);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Pendaftaran gagal.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTwoFactorSubmit = async (e: Event) => {
    e.preventDefault();
    setErrorMsg(null);
    const cErr = validateSixDigitCode(totpCode());
    setTotpError(cErr);
    if (focusFirstInvalidField([['login-totp', cErr]])) {
      return;
    }

    setSubmitting(true);
    try {
      const session = await verifyTwoFactorLogin(challengeToken(), totpCode().trim());
      props.onAuthenticated(session);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Kode 2FA tidak valid.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    clearAllErrors();
    setSubmitting(true);
    try {
      const res = await loginWithDemoAccount();
      if ('requiresTwoFactor' in res && res.requiresTwoFactor) {
        setChallengeToken(res.challengeToken);
        setTotpCode('');
        setMode('2fa');
        return;
      }
      props.onAuthenticated(res as AuthSessionState);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Gagal masuk dengan akun demo.'));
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
                    “Kelola konten, portofolio, dan pesanan klien secara cepat dalam satu ruang kerja.”
                  </p>
                  <span class="tile-meta">STUDIO TAROHITO</span>
                </div>
                <div class="masonry-tile tile-warm-art">
                  <span class="tile-brand-word">MyDashboard</span>
                </div>
                <div class="masonry-tile tile-dark-quote">
                  <p class="tile-quote">
                    Semua artikel, proyek portofolio, dan pencatatan pesanan produk / jasa kini tersusun dalam satu ruang kerja.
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
                  <span class="tile-purple-label">Rolab Workspace</span>
                </div>
                <div class="masonry-tile tile-dark-card">
                  <span class="tile-meta">PRODUK / JASA</span>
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
                    Catatan pesanan produk / jasa, nominal, dan deadline klien tercatat rapi tanpa spreadsheet terpisah.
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
                  <p class="tile-quote">Studio Portofolio &amp; Katalog Produk / Jasa</p>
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
          <img
            src={rolabLogo}
            alt="Rolab"
            width="28"
            height="28"
            class="login-brand-logo"
          />
          <span class="login-brand-name">MyDashboard</span>
        </div>

        <Switch>
          <Match when={mode() === 'login'}>
            <h1 class="login-heading">Masuk ke akun Anda</h1>

            <form class="login-form" onSubmit={handleLoginSubmit} novalidate>
              <div class="form-field">
                <label for="login-email">Email</label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  class="domain-input login-input"
                  placeholder="nama@email.com"
                  autocomplete="email"
                  autocapitalize="none"
                  autocorrect="off"
                  spellcheck={false}
                  required
                  value={email()}
                  aria-invalid={emailError() ? 'true' : 'false'}
                  aria-describedby={emailError() ? 'login-email-error' : undefined}
                  onInput={(e) => {
                    setEmail(e.currentTarget.value);
                    if (emailError()) setEmailError(null);
                  }}
                  onBlur={() => {
                    if (email().trim()) setEmailError(validateEmail(email()));
                  }}
                />
                <FieldError id="login-email-error" message={emailError()} />
              </div>

              <div class="form-field">
                <label for="login-password">Kata sandi</label>
                <div class="password-input-wrap">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword() ? 'text' : 'password'}
                    class="domain-input login-input password-input-inner"
                    placeholder="Masukkan kata sandi"
                    autocomplete="current-password"
                    required
                    value={password()}
                    aria-invalid={passwordError() ? 'true' : 'false'}
                    aria-describedby={passwordError() ? 'login-password-error' : undefined}
                    onInput={(e) => {
                      setPassword(e.currentTarget.value);
                      if (passwordError()) setPasswordError(null);
                    }}
                    onBlur={() => {
                      if (password()) {
                        setPasswordError(validatePassword(password(), { required: true, minLength: 8 }));
                      }
                    }}
                  />
                  <button
                    type="button"
                    class="password-toggle-btn"
                    aria-pressed={showPassword()}
                    aria-label={showPassword() ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword() ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />}
                  </button>
                </div>
                <FieldError id="login-password-error" message={passwordError()} />
              </div>

              <Show when={errorMsg()}>
                {(err) => (
                  <div class="login-error-banner" role="alert">
                    {err()}
                  </div>
                )}
              </Show>

              <div class="login-actions">
                <button
                  type="submit"
                  class="btn-primary login-submit-btn"
                  disabled={submitting()}
                >
                  <span>{submitting() ? 'Memproses...' : 'Masuk'}</span>
                </button>

                <Show when={demoLoginEnabled()}>
                  <button
                    type="button"
                    class="subview-back-btn login-demo-btn"
                    disabled={submitting()}
                    onClick={handleDemoLogin}
                  >
                    Masuk dengan Akun Demo
                  </button>
                </Show>
              </div>
            </form>

            <Show when={publicRegisterEnabled()}>
              <p class="login-legal">
                Belum punya akun?{' '}
                <button
                  type="button"
                  class="login-legal-link"
                  onClick={() => {
                    clearAllErrors();
                    setPassword('');
                    setMode('register');
                  }}
                >
                  Daftar
                </button>
              </p>
            </Show>
          </Match>

          <Match when={mode() === 'register'}>
            <h1 class="login-heading">Buat akun baru</h1>

            <form class="login-form" onSubmit={handleRegisterSubmit} novalidate>
              <div class="form-field">
                <label for="register-name">Nama lengkap</label>
                <input
                  id="register-name"
                  name="name"
                  type="text"
                  class="domain-input login-input"
                  placeholder="Masukkan nama lengkap"
                  autocomplete="name"
                  required
                  value={name()}
                  aria-invalid={nameError() ? 'true' : 'false'}
                  aria-describedby={nameError() ? 'register-name-error' : undefined}
                  onInput={(e) => {
                    setName(e.currentTarget.value);
                    if (nameError()) setNameError(null);
                  }}
                  onBlur={() => {
                    if (name().trim()) {
                      setNameError(validateRequiredText(name(), 'Nama lengkap', { minLength: 2, maxLength: 80 }));
                    }
                  }}
                />
                <FieldError id="register-name-error" message={nameError()} />
              </div>

              <div class="form-field">
                <label for="register-email">Email</label>
                <input
                  id="register-email"
                  name="email"
                  type="email"
                  class="domain-input login-input"
                  placeholder="nama@email.com"
                  autocomplete="email"
                  autocapitalize="none"
                  autocorrect="off"
                  spellcheck={false}
                  required
                  value={email()}
                  aria-invalid={emailError() ? 'true' : 'false'}
                  aria-describedby={emailError() ? 'register-email-error' : undefined}
                  onInput={(e) => {
                    setEmail(e.currentTarget.value);
                    if (emailError()) setEmailError(null);
                  }}
                  onBlur={() => {
                    if (email().trim()) setEmailError(validateEmail(email()));
                  }}
                />
                <FieldError id="register-email-error" message={emailError()} />
              </div>

              <div class="form-field">
                <label for="register-password">Kata sandi</label>
                <div class="password-input-wrap">
                  <input
                    id="register-password"
                    name="password"
                    type={showPassword() ? 'text' : 'password'}
                    class="domain-input login-input password-input-inner"
                    placeholder="Minimal 8 karakter"
                    autocomplete="new-password"
                    required
                    value={password()}
                    aria-invalid={passwordError() ? 'true' : 'false'}
                    aria-describedby={
                      passwordError()
                        ? 'register-password-hint register-password-error'
                        : 'register-password-hint'
                    }
                    onInput={(e) => {
                      setPassword(e.currentTarget.value);
                      if (passwordError()) setPasswordError(null);
                    }}
                    onBlur={() => {
                      if (password()) {
                        setPasswordError(validatePassword(password(), { required: true, minLength: 8 }));
                      }
                    }}
                  />
                  <button
                    type="button"
                    class="password-toggle-btn"
                    aria-pressed={showPassword()}
                    aria-label={showPassword() ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword() ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />}
                  </button>
                </div>
                <span id="register-password-hint" class="login-helper-text">
                  Minimal 8 karakter.
                </span>
                <FieldError id="register-password-error" message={passwordError()} />
              </div>

              <Show when={errorMsg()}>
                {(err) => (
                  <div class="login-error-banner" role="alert">
                    {err()}
                  </div>
                )}
              </Show>

              <div class="login-actions">
                <button
                  type="submit"
                  class="btn-primary login-submit-btn"
                  disabled={submitting()}
                >
                  <span>{submitting() ? 'Memproses...' : 'Daftar'}</span>
                </button>
              </div>
            </form>

            <p class="login-legal">
              Sudah punya akun?{' '}
              <button
                type="button"
                class="login-legal-link"
                onClick={() => {
                  clearAllErrors();
                  setMode('login');
                }}
              >
                Masuk
              </button>
            </p>
          </Match>

          <Match when={mode() === '2fa'}>
            <div style={{ display: 'flex', 'align-items': 'center', gap: '8px', 'margin-bottom': '8px' }}>
              <ShieldLockIcon size={20} />
              <h1 class="login-heading" style={{ margin: 0 }}>
                Verifikasi dua langkah
              </h1>
            </div>

            <form class="login-form" onSubmit={handleTwoFactorSubmit} novalidate>
              <p id="login-totp-hint" class="login-helper-text" style={{ margin: '0 0 4px', 'font-size': '13px' }}>
                Masukkan 6 digit kode verifikasi dari aplikasi autentikator Anda.
              </p>

              <div class="form-field">
                <label for="login-totp">Kode verifikasi</label>
                <input
                  id="login-totp"
                  name="totpCode"
                  type="text"
                  inputmode="numeric"
                  maxLength={6}
                  class="domain-input login-input"
                  placeholder="000000"
                  autocomplete="one-time-code"
                  autocapitalize="none"
                  autocorrect="off"
                  spellcheck={false}
                  required
                  value={totpCode()}
                  aria-invalid={totpError() ? 'true' : 'false'}
                  aria-describedby={
                    totpError() ? 'login-totp-hint login-totp-error' : 'login-totp-hint'
                  }
                  onInput={(e) => {
                    setTotpCode(e.currentTarget.value);
                    if (totpError()) setTotpError(null);
                  }}
                  onBlur={() => {
                    if (totpCode().trim()) setTotpError(validateSixDigitCode(totpCode()));
                  }}
                />
                <FieldError id="login-totp-error" message={totpError()} />
              </div>

              <Show when={errorMsg()}>
                {(err) => (
                  <div class="login-error-banner" role="alert">
                    {err()}
                  </div>
                )}
              </Show>

              <div class="login-actions">
                <button
                  type="submit"
                  class="btn-primary login-submit-btn"
                  disabled={submitting()}
                >
                  <span>{submitting() ? 'Memproses...' : 'Konfirmasi'}</span>
                </button>

                <button
                  type="button"
                  class="subview-back-btn login-demo-btn"
                  onClick={() => {
                    clearAllErrors();
                    setMode('login');
                  }}
                >
                  Kembali
                </button>
              </div>
            </form>
          </Match>
        </Switch>
      </main>
    </div>
  );
};
