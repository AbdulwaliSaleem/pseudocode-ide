/**
 * Share links in the website's format (js/app.js "share / files": `#p=` + "u" + base64url of the JSON
 * {c: code, i: input, n: name}). The website opens them as a new tab. The website compresses ("z" links) when
 * the browser can; the app writes the uncompressed "u" form, which the website also reads.
 */
export const SITE = 'https://pseudocodecompiler.vercel.app/';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** base64url without padding (own encoder, so it doesn't depend on btoa being present). */
export function b64url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += B64[n & 63];
  }
  return out;
}

export function shareUrl(p: { code: string; input: string; name: string }): string {
  const data = JSON.stringify({ c: p.code, i: p.input, n: p.name });
  return `${SITE}#p=u${b64url(new TextEncoder().encode(data))}`;
}
