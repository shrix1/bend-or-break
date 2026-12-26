/** What every answer carries, online (worker.ts) and on this Mac (tools/serve.mjs). Nothing in here may need Cloudflare or Node. */

// 'wasm-unsafe-eval' is for the body tracker, 'unsafe-inline' for the style attributes of the display.
// connect-src also keeps the tracker's usage statistics from leaving the computer.
const CSP = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; connect-src 'self' data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
// the game needs the camera, the full screen (F), sound, and a screen that stays awake while nobody touches a key; all else is off
const ON = ['camera', 'fullscreen', 'autoplay', 'screen-wake-lock'];
const OFF = ['accelerometer', 'bluetooth', 'clipboard-read', 'clipboard-write', 'display-capture', 'encrypted-media', 'gamepad', 'geolocation', 'gyroscope', 'hid', 'identity-credentials-get', 'idle-detection', 'local-fonts', 'magnetometer', 'microphone', 'midi', 'payment', 'picture-in-picture', 'publickey-credentials-create', 'publickey-credentials-get', 'serial', 'storage-access', 'usb', 'web-share', 'window-management', 'xr-spatial-tracking'];

export const SECURITY: Readonly<Record<string, string>> = {
  'Content-Security-Policy': CSP,
  'Permissions-Policy': [...ON.map((f) => `${f}=(self)`), ...OFF.map((f) => `${f}=()`)].join(', '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex',
  'Strict-Transport-Security': 'max-age=31536000',
};

/** `main-4XK2PQ7A.js`, `track-1.5.0-59929e1d/...`: name or folder carries a mark of the content, so the file behind a name never changes */
export const hashed = (path: string) => /-[A-Z0-9]{8}\.[a-z0-9]+$/.test(path) || /^\/track-[\w.]+-[0-9a-f]{8}\/[\w.]+$/.test(path);
/** how long a browser may keep a file; "private" because it was handed out for a password, "no-transform" so that Cloudflare does not put its analytics script into the page */
export const keep = (path: string) => (hashed(path) ? 'private, max-age=31536000, immutable' : path.endsWith('/') || path.endsWith('.html') ? 'private, no-cache, no-transform' : 'private, max-age=86400');

/** a small page with one message */
export const page = (title: string, text: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Bend or Break</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;text-align:center;background:#101113;color:#f2efe7;font:600 20px/1.5 system-ui,sans-serif}b{display:block;font-size:34px;color:#ffc400}</style><p><b>${title}</b>${text}</p></html>`;
