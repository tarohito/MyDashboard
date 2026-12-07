import { For, Show, createSignal, onMount, type Component } from 'solid-js';
import { getErrorMessage } from '../services/apiError';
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
import {
  focusFirstInvalidField,
  validatePassword,
  validateSixDigitCode,
} from '../utils/formValidation';
import { FieldError } from './FieldError';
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
  } | null>(null);
  const [totpCode, setTotpCode] = createSignal('');
  const [totpCodeError, setTotpCodeError] = createSignal<string | null>(null);
  const [disablePassword, setDisablePassword] = createSignal('');
  const [disablePassError, setDisablePassError] = createSignal<string | null>(null);
  const [busy, setBusy] = createSignal(false);

  const loadSessions = async () => {
    setLoadingSessions(true);
    try {
      const res = await fetchActiveSessions();
      setSessions(res.sessions);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Gagal memuat sesi.'));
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
      setErrorMsg(getErrorMessage(err, 'Gagal mencabut sesi.'));
    }
  };

  const handleLogoutAll = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await logoutAllSessions(props.csrfToken);
      props.onLoggedOut();
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Gagal keluar dari semua perangkat.'));
    } finally {
      setBusy(false);
    }
  };

  const handleStart2fa = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setTotpCodeError(null);
    setBusy(true);
    try {
      const setup = await setupTotpTwoFactor(props.csrfToken);
      setTotpSetup(setup);
      setTotpCode('');
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Gagal memulai pengaturan.'));
    } finally {
      setBusy(false);
    }
  };

  const handleEnable2fa = async (e: Event) => {
    e.preventDefault();
    setErrorMsg(null);
    const codeErr = validateSixDigitCode(totpCode());
    setTotpCodeError(codeErr);
    if (focusFirstInvalidField([['security-totp-code', codeErr]])) {
      return;
    }

    setBusy(true);
    try {
      const res = await enableTotpTwoFactor(totpCode().trim(), props.csrfToken);
      props.onUserUpdated(res.user);
      setTotpSetup(null);
      setTotpCode('');
      setTotpCodeError(null);
      setStatusMsg('Verifikasi dua langkah berhasil diaktifkan.');
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Kode verifikasi tidak valid.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDisable2fa = async (e: Event) => {
    e.preventDefault();
    setErrorMsg(null);
    const passErr = validatePassword(disablePassword(), { required: true, minLength: 1 });
    setDisablePassError(passErr);
    if (focusFirstInvalidField([['security-disable-password', passErr]])) {
      return;
    }

    setBusy(true);
    try {
      const res = await disableTotpTwoFactor(disablePassword(), props.csrfToken);
      props.onUserUpdated(res.user);
      setDisablePassword('');
      setDisablePassError(null);
      setStatusMsg('Verifikasi dua langkah dinonaktifkan.');
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Gagal menonaktifkan verifikasi.'));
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
      <div
        class="modal-card security-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Keamanan dan Sesi"
        onClick={(e) => e.stopPropagation()}
      >
        <div class="modal-header">
          <div style={{ display: 'flex', 'align-items': 'center', gap: '8px' }}>
            <ShieldLockIcon size={20} />
            <h2 class="modal-title">Keamanan &amp; Sesi</h2>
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
            <div class="login-error-banner" role="alert" style={{ 'margin-bottom': '12px' }}>
              {err()}
            </div>
          )}
        </Show>

        <Show when={statusMsg()}>
          {(msg) => (
            <div class="security-success-banner" role="status" style={{ 'margin-bottom': '12px' }}>
              {msg()}
            </div>
          )}
        </Show>

        {/* Section: Verifikasi Dua Langkah */}
        <div class="security-section">
          <div class="section-card-head" style={{ 'margin-bottom': '8px' }}>
            <span class="table-primary-text">Verifikasi Dua Langkah</span>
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
                      Tambahkan kode 6-digit dari aplikasi autentikator saat masuk ke akun.
                    </p>
                    <button
                      type="button"
                      class="btn-primary"
                      disabled={busy()}
                      onClick={handleStart2fa}
                    >
                      Aktifkan
                    </button>
                  </div>
                }
              >
                {(setup) => (
                  <form class="modal-form" onSubmit={handleEnable2fa} novalidate>
                    <div class="referral-copy-box" style={{ 'flex-direction': 'column', 'align-items': 'flex-start' }}>
                      <span class="table-sub-text">Kunci Pengaturan (masukkan ke aplikasi autentikator):</span>
                      <code>{setup().secret}</code>
                    </div>
                    <div>
                      <label for="security-totp-code" class="visually-hidden">
                        Kode verifikasi 6 digit
                      </label>
                      <div class="domain-search-row" style={{ 'margin-bottom': 0 }}>
                        <input
                          id="security-totp-code"
                          name="totpCode"
                          type="text"
                          inputmode="numeric"
                          autocomplete="one-time-code"
                          maxLength={6}
                          class="domain-input"
                          placeholder="Masukkan 6-digit kode"
                          value={totpCode()}
                          aria-invalid={totpCodeError() ? 'true' : 'false'}
                          aria-describedby={totpCodeError() ? 'security-totp-error' : undefined}
                          onInput={(e) => {
                            setTotpCode(e.currentTarget.value);
                            if (totpCodeError()) setTotpCodeError(null);
                          }}
                          onBlur={() => {
                            if (totpCode().trim()) {
                              setTotpCodeError(validateSixDigitCode(totpCode()));
                            }
                          }}
                        />
                        <button type="submit" class="btn-primary" disabled={busy()}>
                          Verifikasi
                        </button>
                      </div>
                      <FieldError id="security-totp-error" message={totpCodeError()} />
                    </div>
                  </form>
                )}
              </Show>
            }
          >
            <form onSubmit={handleDisable2fa} novalidate>
              <label for="security-disable-password" class="visually-hidden">
                Konfirmasi kata sandi Anda
              </label>
              <div class="domain-search-row" style={{ 'margin-bottom': 0 }}>
                <input
                  id="security-disable-password"
                  name="disablePassword"
                  type="password"
                  autocomplete="current-password"
                  class="domain-input"
                  placeholder="Konfirmasi kata sandi Anda"
                  value={disablePassword()}
                  aria-invalid={disablePassError() ? 'true' : 'false'}
                  aria-describedby={disablePassError() ? 'security-disable-pass-error' : undefined}
                  onInput={(e) => {
                    setDisablePassword(e.currentTarget.value);
                    if (disablePassError()) setDisablePassError(null);
                  }}
                />
                <button type="submit" class="subview-back-btn" disabled={busy()}>
                  Nonaktifkan
                </button>
              </div>
              <FieldError id="security-disable-pass-error" message={disablePassError()} />
            </form>
          </Show>
        </div>

        {/* Section: Active Sessions */}
        <div class="security-section" style={{ 'margin-top': '14px' }}>
          <div class="section-card-head" style={{ 'margin-bottom': '8px' }}>
            <span class="table-primary-text">Perangkat &amp; Sesi Aktif</span>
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
