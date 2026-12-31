// The whole home app's connection to its database (Supabase), no libraries. Every tab uses it.
// Sign in ONCE per device: the sheet below opens by itself the first time the app runs on a
// device; after that the page keeps only the session tokens (never the password) and renews
// them on its own. Every table is locked to the signed-in owner, so the public key in
// config.js can only ever reach Lynn's own rows.
(function () {
  const cfg = window.FOOD_DB;
  if (!cfg) return;
  const KEY = 'home-auth';
  if (!localStorage.getItem(KEY) && localStorage.getItem('fd-auth')) localStorage.setItem(KEY, localStorage.getItem('fd-auth'));
  let auth = null;
  try { auth = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { auth = null; }
  const listeners = new Set();

  function keep(a) {
    auth = a ? { access: a.access_token, refresh: a.refresh_token, exp: Date.now() + (a.expires_in || 3600) * 1000, user: a.user && a.user.id } : null;
    if (auth) localStorage.setItem(KEY, JSON.stringify(auth)); else localStorage.removeItem(KEY);
    listeners.forEach(f => f(!!auth));
  }

  async function token(grant, body) {
    const r = await fetch(`${cfg.url}/auth/v1/token?grant_type=${grant}`, {
      method: 'POST', headers: { apikey: cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error_description || j.msg || j.message || 'Could not sign in'); e.auth = r.status >= 400 && r.status < 500; throw e; }
    return j;
  }

  let refreshing = null;
  async function fresh() {
    if (!auth) throw new Error('signed out');
    if (Date.now() < auth.exp - 60000) return auth.access;
    if (!refreshing) refreshing = token('refresh_token', { refresh_token: auth.refresh })
      // only a real "this session is no longer valid" answer signs out; a dropped connection doesn't
      .then(keep, e => { if (e.auth) keep(null); throw e; }).finally(() => { refreshing = null; });
    await refreshing;
    return auth.access;
  }

  async function rest(path, opts = {}) {
    // not signed in: sample data (shared/demo.js) answers instead, nothing is saved
    if (!auth && window.homeDemo) return homeDemo.handle(opts.method || 'GET', path, opts.body, opts.prefer);
    const t = await fresh();
    const r = await fetch(`${cfg.url}/rest/v1/${path}`, {
      method: opts.method || 'GET',
      headers: { apikey: cfg.key, Authorization: `Bearer ${t}`, 'Content-Type': 'application/json', ...(opts.prefer ? { Prefer: opts.prefer } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined });
    if (r.status === 401) { keep(null); throw new Error('signed out'); }
    const text = await r.text();
    const j = text ? JSON.parse(text) : null;
    if (!r.ok) throw new Error((j && (j.message || j.hint)) || `Request failed (${r.status})`);
    return j;
  }

  // ----- the one sign-in sheet (styles: .fd-sheet etc. in food/food.css, loaded app-wide) -----
  let scrim, sheet;
  function signInSheet(then) {
    if (!scrim) {
      scrim = document.createElement('div'); scrim.className = 'fd-scrim';
      sheet = document.createElement('div'); sheet.className = 'fd-sheet';
      document.body.append(scrim, sheet);
    }
    sheet.innerHTML = `<div class="fd-shead"><h3>Sign in</h3></div>
      <form style="display:flex;flex-direction:column;gap:10px">
        <input class="fd-in" type="email" name="email" placeholder="Email" autocomplete="username" required>
        <input class="fd-in" type="password" name="pw" placeholder="Password" autocomplete="current-password" required>
        <div class="fd-err"></div><button class="fd-go">Sign in</button>
        <button type="button" class="fd-forgot" style="height:36px;color:var(--cyan,#3fd0e8);font-size:14.5px;font-weight:600">Forgot password?</button>
        <button type="button" class="fd-later" style="height:36px;color:var(--ink-3);font-size:14.5px;font-weight:600">Later</button></form>`;
    const close = () => { sheet.classList.remove('open'); scrim.classList.remove('on'); };
    scrim.onclick = close;
    scrim.classList.add('on'); sheet.classList.add('open');
    const f = sheet.querySelector('form');
    f.querySelector('.fd-later').onclick = close;
    // Forgot password: Supabase emails a link back to this page, where the "New password" box opens
    f.querySelector('.fd-forgot').onclick = async () => {
      const err = f.querySelector('.fd-err'), email = f.email.value.trim();
      if (!email) { err.style.color = ''; err.textContent = 'Type your email first, then tap Forgot password.'; f.email.focus(); return; }
      err.style.color = 'rgba(245,245,247,.75)'; err.textContent = 'Sending…';
      try {
        const back = encodeURIComponent(location.origin + location.pathname);
        const r = await fetch(`${cfg.url}/auth/v1/recover?redirect_to=${back}`, { method: 'POST', headers: { apikey: cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
        if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.msg || j.error_description || j.message || 'Could not send it'); }
        err.textContent = 'Check your email and open the link. Choose a new password there, then sign in here with it.';
      } catch (x) { err.style.color = ''; err.textContent = x.message; }
    };
    f.addEventListener('submit', async e => {
      e.preventDefault(); const btn = f.querySelector('.fd-go'), err = f.querySelector('.fd-err');
      btn.disabled = true; err.textContent = '';
      try { keep(await token('password', { email: f.email.value.trim(), password: f.pw.value })); close(); if (then) then(); }
      catch (x) { err.textContent = x.message; btn.disabled = false; }
    });
    setTimeout(() => f.email.focus(), 250);
  }

  window.homeDB = {
    signInSheet,
    // signedIn() is also true on sample data, so every card works; isReal() says which it is
    signedIn: () => !!auth || !!window.homeDemo,
    isReal: () => !!auth,
    userId: () => auth ? auth.user : 'demo',
    onChange: f => listeners.add(f),
    signOut() { keep(null); },
    get: path => rest(path),
    upsert: (table, row, onConflict) => rest(`${table}?on_conflict=${onConflict}`, {
      method: 'POST', body: row, prefer: 'resolution=merge-duplicates,return=representation' }),
    del: path => rest(path, { method: 'DELETE' }),
    insert: (table, row) => rest(table, { method: 'POST', body: row, prefer: 'return=representation' }),
    patch: (path, body) => rest(path, { method: 'PATCH', body, prefer: 'return=minimal' }),
    rpc: (fn, args) => rest(`rpc/${fn}`, { method: 'POST', body: args }),
  };
  window.foodDB = window.homeDB;   // older name used by food.js

  // While the design is still being worked on, the sign-in does NOT pop up on its own; it opens
  // only from the Weight card. When the real data goes live, put the first-run pop-up back:
  // Password-reset link: Supabase sends her back here with a one-time sign-in in the address.
  // Keep it, clear it from the address bar, and ask for the new password.
  (function recovery() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('type') !== 'recovery' || !h.get('access_token')) {
      if (h.get('error_description')) addEventListener('load', () => alert(h.get('error_description').replace(/\+/g, ' ')));
      return;
    }
    keep({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: +h.get('expires_in') || 3600, user: null });
    history.replaceState(null, '', location.pathname + location.search);
    addEventListener('load', () => setTimeout(newPasswordSheet, 400));
  })();
  function newPasswordSheet() {
    if (!scrim) { scrim = document.createElement('div'); scrim.className = 'fd-scrim'; sheet = document.createElement('div'); sheet.className = 'fd-sheet'; document.body.append(scrim, sheet); }
    sheet.innerHTML = `<div class="fd-shead"><h3>New password</h3></div>
      <form style="display:flex;flex-direction:column;gap:10px">
        <input class="fd-in" type="password" name="pw" placeholder="New password" autocomplete="new-password" minlength="6" required>
        <div class="fd-err"></div><button class="fd-go">Save</button></form>`;
    scrim.classList.add('on'); sheet.classList.add('open');
    const f = sheet.querySelector('form');
    f.addEventListener('submit', async e => {
      e.preventDefault(); const btn = f.querySelector('.fd-go'), err = f.querySelector('.fd-err');
      btn.disabled = true; err.textContent = '';
      try {
        const r = await fetch(`${cfg.url}/auth/v1/user`, { method: 'PUT', headers: { apikey: cfg.key, Authorization: `Bearer ${auth.access}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: f.pw.value }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.msg || j.error_description || j.message || 'Couldn’t save it');
        if (j.id) { auth.user = j.id; localStorage.setItem(KEY, JSON.stringify(auth)); listeners.forEach(fn => fn(true)); }
        sheet.classList.remove('open'); scrim.classList.remove('on');
      } catch (x) { err.textContent = x.message; btn.disabled = false; }
    });
    setTimeout(() => f.pw.focus(), 250);
  }

  //   if (!auth) addEventListener('load', () => setTimeout(() => { if (!auth) signInSheet(); }, 600));
})();
