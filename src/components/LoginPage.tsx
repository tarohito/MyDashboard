import { Show, createSignal, type Component } from 'solid-js';
import { BrandLogoIcon, EyeIcon, EyeOffIcon } from './Icons';

interface LoginPageProps {
  onLogin: (email: string) => void;
}

export const LoginPage: Component<LoginPageProps> = (props) => {
  const [email, setEmail] = createSignal('admin@mydashboard.id');
  const [password, setPassword] = createSignal('password123');
  const [showPassword, setShowPassword] = createSignal(false);
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    const trimmedEmail = email().trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Masukkan alamat email yang valid.');
      return;
    }
    if (password().length < 8) {
      setErrorMsg('Kata sandi minimal 8 karakter.');
      return;
    }
    setErrorMsg(null);
    props.onLogin(trimmedEmail);
  };

  const handleDemoLogin = () => {
    setErrorMsg(null);
    props.onLogin('admin@mydashboard.id');
  };

  return (
    <div class="login-page">
      {/* Background Masonry Showcase */}
      <div class="login-masonry" aria-hidden="true">
        <div class="masonry-col masonry-col-1">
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
        </div>

        <div class="masonry-col masonry-col-2">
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
        </div>

        <div class="masonry-col masonry-col-3">
          <div class="masonry-tile tile-dark-card">
            <span class="tile-badge">CMS</span>
            <p class="tile-quote">Kelola Draft &amp; Publikasi Artikel dalam sekali klik.</p>
          </div>
          <div class="masonry-tile tile-stripe-accent">
            <span class="tile-brand-word">Design System</span>
          </div>
          <div class="masonry-tile tile-dark-quote">
            <span class="tile-meta">CONSISTENT RADIUS</span>
          </div>
        </div>

        <div class="masonry-col masonry-col-4">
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
        </div>

        <h1 class="login-heading">Masuk ke Dasbor.</h1>

        <form class="login-form" onSubmit={handleSubmit} novalidate>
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
              Minimal 8 karakter untuk keamanan akun Anda.
            </span>
          </label>

          <Show when={errorMsg()}>
            {(err) => (
              <div class="login-error-banner" role="alert">
                {err()}
              </div>
            )}
          </Show>

          <button type="submit" class="btn-primary login-submit-btn">
            <span>Masuk</span>
            <span aria-hidden="true">→</span>
          </button>

          <button
            type="button"
            class="btn-outline-purple login-demo-btn"
            onClick={handleDemoLogin}
          >
            Masuk Cepat (Akun Demo)
          </button>
        </form>

        <p class="login-legal">
          Dengan masuk, Anda menyetujui{' '}
          <button type="button" class="login-legal-link" onClick={handleDemoLogin}>
            Ketentuan Layanan
          </button>{' '}
          dan{' '}
          <button type="button" class="login-legal-link" onClick={handleDemoLogin}>
            Kebijakan Privasi
          </button>
          .
        </p>
      </main>
    </div>
  );
};
