import { For, Show, createSignal, onMount, type Component } from 'solid-js';
import {
  disableTotpTwoFactor,
  enableTotpTwoFactor,
  fetchActiveSessions,
  logoutAllSessions,
  revokeSessionById,
  setupTotpTwoFactor,
  type ActiveSessionInfo,
  type AuthUser,
} from '../services/authClient';
import { ShieldLockIcon } from './Icons';

interface SecurityModalProps {
  user: AuthUser;
  csrfToken: string;
  onClose: () => void;
  onUserUpdated: (user: AuthUser) => void;
  onLoggedOut: () => void;
}

export const SecurityModal: Component<SecurityModalProps> = (props) => {
  const [sessions, setSessions] = createSignal<ActiveSessionInfo[]>([]);
  const [loadingSessions, setLoadingSessions] = createSignal(true);
  const [statusMsg, setStatusMsg] = createSignal<string | null>(null);
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);

  // 2FA setup state
  const [totpSetup, setTotpSetup] = createSignal<{
    secret: string;
    otpauthUrl: string;
    previewCode: string;
  } | null>(null);
  const [totpCode, setTotpCode] = createSignal('');
  const [disablePassword, setDisablePassword] = createSignal('');
  const [busy, setBusy] = createSignal(false);

  const loadSessions = async () => {
    setLoadingSessions(true);
    try {
      const res = await fetchActiveSessions();
      setSessions(res.sessions);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat sesi.');
    } finally {
      setLoadingSessions(false);
    }
  };

  onMount(loadSessions);

  const handleRevoke = async (id: string) => {
    setErrorMsg(null);
    try {
      const res = await revokeSessionById(id, props.csrfToken);
      if (res.revokedCurrent) {
        props.onLoggedOut();
        return;
      }
      await loadSessions();
      setStatusMsg('Sesi berhasil dicabut.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mencabut sesi.');
    }
  };

  const handleLogoutAll = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await logoutAllSessions(props.csrfToken);
      props.onLoggedOut();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal keluar dari semua sesi.');
    } finally {
      setBusy(false);
    }
  };

  const handleStart2fa = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const setup = await setupTotpTwoFactor(props.csrfToken);
      setTotpSetup(setup);
      setTotpCode('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memulai setup 2FA.');
    } finally {
      setBusy(false);
    }
  };

  const handleEnable2fa = async (e: Event) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await enableTotpTwoFactor(totpCode().trim(), props.csrfToken);
      props.onUserUpdated(res.user);
      setTotpSetup(null);
      setTotpCode('');
      setStatusMsg('Autentikasi 2 Faktor (TOTP) berhasil diaktifkan.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Kode 2FA tidak valid.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisable2fa = async (e: Event) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await disableTotpTwoFactor(disablePassword(), props.csrfToken);
      props.onUserUpdated(res.user);
      setDisablePassword('');
      setStatusMsg('Autentikasi 2 Faktor dinonaktifkan.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menonaktifkan 2FA.');
    } finally {
      setBusy(false);
    }
  };

  const formatTime = (ts: number) =>
    new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));

  return (
    <div class="modal-backdrop" onClick={props.onClose}>
      <div class="modal-card security-modal-card" onClick={(e) => e.stopPropagation()}>
        <div class="modal-header">
          <div style={{ display: 'flex', 'align-items': 'center', gap: '8px' }}>
            <ShieldLockIcon size={20} />
            <h2 class="modal-title">Keamanan &amp; Sesi Aktif</h2>
          </div>
          <button
            type="button"
            class="modal-close"
            aria-label="Tutup modal keamanan"
            onClick={props.onClose}
          >
            ×
          </button>
        </div>

        <Show when={errorMsg()}>
          {(err) => (
            <div class="login-error-banner" style={{ 'margin-bottom': '12px' }}>
              {err()}
            </div>
          )}
        </Show>

        <Show when={statusMsg()}>
          {(msg) => (
            <div class="security-success-banner" style={{ 'margin-bottom': '12px' }}>
              {msg()}
            </div>
          )}
        </Show>

        {/* Section: 2FA TOTP */}
        <div class="security-section">
          <div class="section-card-head" style={{ 'margin-bottom': '8px' }}>
            <span class="table-primary-text">Autentikasi 2 Faktor (TOTP)</span>
            <span
              class={`status-pill ${props.user.totpEnabled ? 'is-success' : 'is-neutral'}`}
            >
              {props.user.totpEnabled ? 'Aktif' : 'Nonaktif'}
            </span>
          </div>

          <Show
            when={props.user.totpEnabled}
            fallback={
              <Show
                when={totpSetup()}
                fallback={
                  <div class="security-inline-row">
                    <p class="table-sub-text" style={{ margin: 0, flex: 1 }}>
                      Tambahkan lapisan kode 6-digit TOTP (Google Authenticator / Authy) saat login.
                    </p>
                    <button
                      type="button"
                      class="btn-primary"
                      disabled={busy()}
                      onClick={handleStart2fa}
                    >
                      Aktifkan 2FA
                    </button>
                  </div>
                }
              >
                {(setup) => (
                  <form class="modal-form" onSubmit={handleEnable2fa}>
                    <div class="referral-copy-box" style={{ 'flex-direction': 'column', 'align-items': 'flex-start' }}>
                      <span class="table-sub-text">Kunci Secret Base32 (masukkan ke app autentikator):</span>
                      <code>{setup().secret}</code>
                      <span class="table-sub-text">
                        Kode uji aktif saat ini: <strong>{setup().previewCode}</strong>
                      </span>
                    </div>
                    <div class="domain-search-row" style={{ 'margin-bottom': 0 }}>
                      <input
                        type="text"
                        inputmode="numeric"
                        maxLength={6}
                        class="domain-input"
                        placeholder="Masukkan 6-digit kode"
                        value={totpCode()}
                        onInput={(e) => setTotpCode(e.currentTarget.value)}
                      />
                      <button type="submit" class="btn-primary" disabled={busy()}>
                        Verifikasi
                      </button>
                    </div>
                  </form>
                )}
              </Show>
            }
          >
            <form class="domain-search-row" style={{ 'margin-bottom': 0 }} onSubmit={handleDisable2fa}>
              <input
                type="password"
                class="domain-input"
                placeholder="Konfirmasi kata sandi untuk nonaktifkan 2FA"
                value={disablePassword()}
                onInput={(e) => setDisablePassword(e.currentTarget.value)}
              />
              <button type="submit" class="subview-back-btn" disabled={busy()}>
                Nonaktifkan
              </button>
            </form>
          </Show>
        </div>

        {/* Section: Active Sessions */}
        <div class="security-section" style={{ 'margin-top': '14px' }}>
          <div class="section-card-head" style={{ 'margin-bottom': '8px' }}>
            <span class="table-primary-text">Sesi Login Aktif (HttpOnly Cookie)</span>
            <button
              type="button"
              class="btn-link-inline"
              style={{ color: '#dc2626' }}
              disabled={busy()}
              onClick={handleLogoutAll}
            >
              Cabut Semua
            </button>
          </div>

          <Show
            when={!loadingSessions()}
            fallback={<p class="table-sub-text">Memuat daftar sesi...</p>}
          >
            <div class="compact-list" style={{ 'max-height': '200px', 'overflow-y': 'auto' }}>
              <For each={sessions()}>
                {(ses) => (
                  <div class="compact-list-row">
                    <div class="compact-list-main">
                      <div class="compact-list-title">
                        IP {ses.ip}{' '}
                        <Show when={ses.isCurrent}>
                          <span class="tag-pill">Sesi Saat Ini</span>
                        </Show>
                      </div>
                      <div class="compact-list-sub">
                        Aktif: {formatTime(ses.lastSeenAt)} · {ses.userAgent}
                      </div>
                    </div>
                    <button
                      type="button"
                      class="subview-back-btn"
                      style={{ height: '30px', padding: '0 10px', 'font-size': '12px' }}
                      onClick={() => handleRevoke(ses.id)}
                    >
                      {ses.isCurrent ? 'Keluar' : 'Cabut'}
                    </button>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>
      </div>
    </div>
  );
};
