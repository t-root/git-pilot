// Giải mã keys.enc.json (tạo bởi scripts/encrypt-keys.mjs) bằng mật khẩu — hoàn toàn trong trình duyệt (WebCrypto).
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// Khoá giải mã chỉ giữ trong bộ nhớ, không ghi vào localStorage
export const secrets = { ai: '' };

export async function loadVault(baseUrl) {
  try {
    const r = await fetch(`${baseUrl}keys.enc.json`, { cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json();
    return j?.v === 1 && j.data ? j : null;
  } catch { return null; }
}

export async function unlock(vault, password) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(vault.salt), iterations: vault.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  try {
    const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(vault.iv) }, key, unb64(vault.data));
    return JSON.parse(new TextDecoder().decode(buf));
  } catch { throw new Error('Sai mật khẩu'); }
}
