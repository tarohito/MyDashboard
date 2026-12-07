/**
 * Zero-dependency Cloudinary signing & destroy helper.
 * Uses Web Crypto API (crypto.subtle) so it runs identically on Node.js 22+
 * and Cloudflare Workers without Node-only crypto polyfills.
 */

export function getCloudinaryConfig(env = process.env) {
  const cloudName = String(env?.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = String(env?.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = String(env?.CLOUDINARY_API_SECRET || '').trim();
  const folder = String(env?.CLOUDINARY_FOLDER || 'mydashboard').trim() || 'mydashboard';

  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }

  return { cloudName, apiKey, apiSecret, folder };
}

async function sha1Hex(input) {
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-1', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function signCloudinaryParams(params, apiSecret) {
  const sorted = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && String(value) !== '')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('&');

  return sha1Hex(`${sorted}${apiSecret}`);
}

export async function createCloudinaryUploadSignature(config, options = {}) {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = String(options.folder || config.folder || 'mydashboard').trim();
  const paramsToSign = { folder, timestamp };
  const signature = await signCloudinaryParams(paramsToSign, config.apiSecret);

  return {
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    folder,
    timestamp,
    signature,
    uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/image/upload`,
  };
}

export async function destroyCloudinaryAsset(publicId, env = process.env) {
  const config = getCloudinaryConfig(env);
  if (!config || !publicId) {
    return { skipped: true };
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const signature = await signCloudinaryParams(
    { public_id: publicId, timestamp },
    config.apiSecret,
  );

  const form = new URLSearchParams({
    public_id: publicId,
    api_key: config.apiKey,
    timestamp: String(timestamp),
    signature,
  });

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/image/destroy`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    },
  );

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Cloudinary destroy gagal (${res.status}): ${text.slice(0, 140)}`);
  }

  return res.json();
}
