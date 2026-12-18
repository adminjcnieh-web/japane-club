// Logout otomatis kalau aplikasi lama tidak disentuh (melindungi HP yang dipinjam/hilang).
// Aktivitas = sentuhan, ketukan, ketikan, gulir, atau permintaan ke server (layar QR yang
// terus memeriksa daftar hadir juga dihitung, jadi layar QR tidak ikut ter-logout).
export const IDLE_LIMIT_MS = 30 * 60 * 1000; // 30 menit
export const IDLE_MESSAGE = 'Kamu keluar otomatis karena lama tidak dipakai. Silakan masuk lagi.';

/** Inti logika (tanpa browser) supaya bisa diuji. */
export function createIdleWatcher({ limitMs = IDLE_LIMIT_MS, now = Date.now, onIdle }) {
  let last = now();
  let fired = false;
  return {
    touch() {
      if (!fired) last = now();
    },
    check() {
      if (!fired && now() - last >= limitMs) {
        fired = true;
        onIdle();
      }
      return fired;
    },
    reset() {
      last = now();
      fired = false;
    },
  };
}

/** Pasang di browser. `isLoggedIn` dicek tiap kali; `onIdle` dipanggil sekali lalu pengawas di-reset. */
export function startIdleLogout({ isLoggedIn, onIdle, limitMs = IDLE_LIMIT_MS }) {
  const w = createIdleWatcher({
    limitMs,
    onIdle: () => {
      if (isLoggedIn()) onIdle(IDLE_MESSAGE);
      w.reset();
    },
  });
  const touch = () => w.touch();
  for (const ev of ['pointerdown', 'keydown', 'touchstart', 'scroll', 'jcms:activity']) {
    window.addEventListener(ev, touch, { passive: true, capture: true });
  }
  const check = () => {
    if (isLoggedIn()) w.check();
    else w.reset();
  };
  setInterval(check, 30000);
  // HP yang tidur menghentikan timer, jadi cek juga saat layar dibuka lagi.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
  return w;
}
