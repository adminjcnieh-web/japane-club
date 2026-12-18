// Notifikasi push (khusus admin, khusus aplikasi APK). Memakai plugin Capacitor "PushNotifications" lewat jembatan native.
// Setiap langkah dicatat di "diag" supaya terlihat di Pengaturan klub langkah mana yang macet.
import * as api from './api.js';
import { isApp } from './utils.js';
import { toast } from './ui.js';

const KEY = 'jc.pushToken';
const DIAG = 'jc.pushDiag';
let listening = false;
let running = null;

const cap = () => window.Capacitor || null;

function save(diag) { try { localStorage.setItem(DIAG, JSON.stringify(diag)); } catch { /* abaikan */ } }
export function getDiag() { try { return JSON.parse(localStorage.getItem(DIAG) || 'null'); } catch { return null; } }
export const pushSupported = () => isApp() && !!cap()?.nativePromise;

function plugin(c) { return c.Plugins?.PushNotifications || null; }

function listen(c, event, cb) {
  const errors = [];
  const P = plugin(c);
  if (P && typeof P.addListener === 'function') { try { return P.addListener(event, cb); } catch (e) { errors.push(e.message); } }
  if (typeof c.addListener === 'function') { try { return c.addListener('PushNotifications', event, cb); } catch (e) { errors.push(e.message); } }
  throw new Error('pendengar peristiwa tidak tersedia' + (errors.length ? ` (${errors.join('; ')})` : ''));
}

const call = (c, method, args = {}) => {
  const P = plugin(c);
  if (P && typeof P[method] === 'function') return P[method](args);
  return c.nativePromise('PushNotifications', method, args);
};

/** Mendaftarkan HP ini. Mengembalikan { steps:[{s, ok, d}], ok }. Tidak pernah melempar galat. */
export function initPush(user) {
  if (running) return running;
  running = (async () => {
    const diag = { at: Date.now(), steps: [], ok: false };
    const step = (s, ok, d = '') => { diag.steps.push({ s, ok, d }); save(diag); return ok; };
    try {
      if (!user || user.role !== 'admin') return diag;
      if (!step('Dibuka di aplikasi APK', isApp(), isApp() ? '' : 'Buka lewat aplikasi APK, bukan Chrome.')) return diag;
      const c = cap();
      if (!step('Jembatan aplikasi tersedia', !!(c && typeof c.nativePromise === 'function'), 'window.Capacitor tidak ada')) return diag;
      const avail = typeof c.isPluginAvailable === 'function' ? c.isPluginAvailable('PushNotifications') : true;
      if (!step('Plugin notifikasi ada di APK', avail, 'APK ini dibuat tanpa notifikasi. Build ulang setelah mengisi GOOGLE_SERVICES_JSON.')) return diag;

      let token = null; let regError = null; let wake;
      const got = new Promise((r) => { wake = r; });
      if (!listening) {
        try {
          listen(c, 'registration', (t) => { token = t?.value || null; wake(); });
          listen(c, 'registrationError', (e) => { regError = e?.error || JSON.stringify(e); wake(); });
          listen(c, 'pushNotificationReceived', (n) => toast(`Notifikasi masuk: ${n?.title || ''}`));
          listening = true;
        } catch (e) { step('Pendengar peristiwa dipasang', false, e.message); return diag; }
      }
      step('Pendengar peristiwa dipasang', true);

      let p = await call(c, 'checkPermissions');
      if (p?.receive === 'prompt' || p?.receive === 'prompt-with-rationale') p = await call(c, 'requestPermissions');
      if (!step('Izin notifikasi', p?.receive === 'granted', p?.receive === 'denied' ? 'Izin ditolak. Buka Setelan Android → Aplikasi → Japanese Club → Notifikasi → izinkan.' : `status: ${p?.receive}`)) return diag;

      await call(c, 'register');
      step('Meminta token ke Firebase', true);
      await Promise.race([got, new Promise((r) => setTimeout(r, 20000))]);
      if (!step('Token diterima', !!token, regError ? `Firebase menolak: ${regError}` : 'Tidak ada token dalam 20 detik. Cek internet, atau google-services.json salah.')) return diag;

      try { localStorage.setItem(KEY, token); } catch { /* abaikan */ }
      try { await api.put('/api/push/token', { token }); step('Token terkirim ke server', true); diag.ok = true; }
      catch (e) { step('Token terkirim ke server', false, e.message); }
      save(diag);
      return diag;
    } catch (e) {
      step('Galat tak terduga', false, e?.message || String(e));
      return diag;
    }
  })().finally(() => { running = null; });
  return running;
}

/** Dipanggil sebelum keluar akun supaya HP ini tidak lagi menerima notifikasi admin. */
export async function stopPush() {
  let token = null;
  try { token = localStorage.getItem(KEY); localStorage.removeItem(KEY); localStorage.removeItem(DIAG); } catch { /* abaikan */ }
  if (!token) return;
  try { await api.api('DELETE', '/api/push/token', { token }); } catch { /* abaikan */ }
}
