// Keeps the app's own saved data (Day, To-do: everything the page keeps in localStorage under
// 'home-panel-v1') the same on every device, through the home_state table. Food talks to its
// own tables directly, so it needs nothing here.
//
// How: the page keeps saving to localStorage exactly as before. This file notices a change and
// sends it up a moment later, and checks for newer data from other devices when the app opens,
// when it comes back to the front, and every 30 seconds. Newer data is put in place and the page
// reloads to show it, but only while nobody is touching the screen, so a tap is never interrupted.
// One device's latest save wins. A device syncing for the first time takes what's already online.
(function () {
  // 'home-config-v1' = her personal setup (routines, weather place): kept out of the public page, it only ever arrives from here
  const KEYS = ['home-panel-v1', 'home-config-v1', 'home-clean-v1']; // home-clean-v1 = what's been cleaned and when
  const META = 'home-sync-meta';
  let meta = {};
  try { meta = JSON.parse(localStorage.getItem(META) || '{}'); } catch (e) { meta = {}; }
  const keepMeta = () => localStorage.setItem(META, JSON.stringify(meta));
  let lastTouch = Date.now(), pendingReload = false, pushTimer = null, busy = false;
  ['pointerdown', 'keydown', 'wheel'].forEach(t => addEventListener(t, () => { lastTouch = Date.now(); }, { passive: true, capture: true }));
  const idle = () => Date.now() - lastTouch > 15000;

  function reloadWhenIdle() {
    pendingReload = true;
    if (document.hidden || idle()) location.reload();
  }
  setInterval(() => { if (pendingReload && idle()) location.reload(); }, 3000);

  async function pull() {
    if (!window.homeDB || !homeDB.isReal() || busy) return;
    busy = true;
    try {
      const rows = await homeDB.get(`home_state?select=key,data,updated_at&key=in.(${KEYS.map(k => `"${k}"`).join(',')})`);
      let changed = false;
      for (const k of KEYS) {
        const row = rows.find(r => r.key === k), m = meta[k] || (meta[k] = {});
        const local = localStorage.getItem(k);
        if (!row) { if (local !== null) await push(k); continue; }
        const remote = JSON.stringify(row.data), at = Date.parse(row.updated_at);
        if (remote === local) { m.at = at; m.sent = local; continue; }
        const firstTime = m.sent === undefined;
        const localEdited = !firstTime && local !== m.sent;
        if (firstTime || at > (m.at || 0) && (!localEdited || at > (m.changedAt || 0))) {
          localStorage.setItem(k, remote); m.at = at; m.sent = remote; delete m.changedAt; changed = true;
        } else if (localEdited) await push(k);
      }
      keepMeta();
      if (changed) reloadWhenIdle();
    } catch (e) { /* offline or signed out: try again next time */ }
    finally { busy = false; }
  }

  async function push(k) {
    const local = localStorage.getItem(k);
    if (local === null || !homeDB.isReal()) return;
    const at = new Date().toISOString();
    await homeDB.upsert('home_state', { user_id: homeDB.userId(), key: k, data: JSON.parse(local), updated_at: at }, 'user_id,key');
    const m = meta[k] || (meta[k] = {});
    m.sent = local; m.at = Date.parse(at); delete m.changedAt; keepMeta();
  }

  // watch for the page's own saves
  setInterval(() => {
    if (!window.homeDB || !homeDB.isReal()) return;
    for (const k of KEYS) {
      const m = meta[k]; if (!m || m.sent === undefined) continue;   // not synced yet: pull() decides first
      const local = localStorage.getItem(k);
      if (local !== null && local !== m.sent) {
        if (!m.changedAt) { m.changedAt = Date.now(); keepMeta(); }
        clearTimeout(pushTimer);
        pushTimer = setTimeout(() => push(k).catch(() => {}), 1500);
      }
    }
  }, 2000);

  addEventListener('load', () => setTimeout(pull, 300));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
  setInterval(pull, 30000);
  if (window.homeDB) homeDB.onChange(on => { if (on) pull(); });
})();
