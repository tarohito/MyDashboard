const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PAGE_PATH_PATTERN = /^\/?[a-z0-9]+(?:[-/][a-z0-9]+)*$/;
const SSH_KEY_PREFIXES = [
  'ssh-ed25519 ',
  'ssh-rsa ',
  'ecdsa-sha2-nistp256 ',
  'ecdsa-sha2-nistp384 ',
  'ecdsa-sha2-nistp521 ',
  'sk-ssh-ed25519@openssh.com ',
  'sk-ecdsa-sha2-nistp256@openssh.com ',
];

export function validateRequiredText(
  raw: string,
  label: string,
  options: { minLength?: number; maxLength?: number } = {},
): string | null {
  const value = raw.trim();
  if (!value) return `${label} wajib diisi.`;
  if (options.minLength && value.length < options.minLength) {
    return `${label} minimal ${options.minLength} karakter.`;
  }
  if (options.maxLength && value.length > options.maxLength) {
    return `${label} maksimal ${options.maxLength} karakter.`;
  }
  return null;
}

export function validateEmail(raw: string): string | null {
  const value = raw.trim().toLowerCase();
  if (!value) return 'Alamat email wajib diisi.';
  if (!EMAIL_PATTERN.test(value)) {
    return 'Format email tidak valid (contoh: nama@domain.com).';
  }
  return null;
}

export function validatePassword(
  raw: string,
  options: { required?: boolean; minLength?: number } = {},
): string | null {
  const { required = true, minLength = 8 } = options;
  if (!raw) {
    return required ? 'Kata sandi wajib diisi.' : null;
  }
  if (raw.length < minLength) {
    return `Kata sandi minimal ${minLength} karakter.`;
  }
  if (raw.length > 128) {
    return 'Kata sandi maksimal 128 karakter.';
  }
  return null;
}

export function validateSlug(
  raw: string,
  options: { allowLeadingSlash?: boolean; label?: string } = {},
): string | null {
  const value = raw.trim();
  if (!value) return null; // Optional: auto-generated if empty
  const label = options.label ?? 'Alamat URL';
  if (options.allowLeadingSlash) {
    if (value === '/') return null;
    if (!PAGE_PATH_PATTERN.test(value)) {
      return `${label} hanya boleh berisi huruf kecil, angka, tanda hubung (-), dan garis miring (/).`;
    }
    return null;
  }
  if (!SLUG_PATTERN.test(value)) {
    return `${label} hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).`;
  }
  return null;
}

export function validateHttpUrl(raw: string, label = 'URL'): string | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return `${label} harus diawali dengan http:// atau https://.`;
    }
    return null;
  } catch {
    return `Format ${label} tidak valid (contoh: https://domain.com/artikel).`;
  }
}

export function validateSixDigitCode(raw: string): string | null {
  const value = raw.trim();
  if (!value) return 'Kode verifikasi 6 digit wajib diisi.';
  if (!/^\d{6}$/.test(value)) {
    return 'Kode verifikasi harus berupa 6 digit angka.';
  }
  return null;
}

export function validateSshPublicKey(raw: string): string | null {
  const value = raw.trim();
  if (!value) return 'Kunci publik SSH wajib diisi.';
  const hasValidPrefix = SSH_KEY_PREFIXES.some((prefix) => value.startsWith(prefix));
  if (!hasValidPrefix) {
    return 'Format kunci SSH tidak valid (harus diawali ssh-ed25519, ssh-rsa, atau ecdsa-sha2).';
  }
  const parts = value.split(/\s+/);
  if (parts.length < 2 || parts[1].length < 20) {
    return 'Kunci publik SSH tampak tidak lengkap. Pastikan seluruh isi kunci disalin.';
  }
  return null;
}

/**
 * Moves keyboard focus to the first invalid form field after a failed submit.
 */
export function focusFirstInvalidField(
  fieldIdMap: [string, string | null | undefined][],
): boolean {
  for (const [elementId, error] of fieldIdMap) {
    if (error) {
      const target = document.getElementById(elementId);
      if (target && typeof target.focus === 'function') {
        target.focus();
      }
      return true;
    }
  }
  return false;
}
