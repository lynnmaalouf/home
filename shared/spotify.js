// Spotify connection for the Now playing card. No server: Spotify's "PKCE" sign-in, made for apps
// that run entirely in the browser. Only the public Client ID is here (no secret, nothing personal).
//
// Connect once: tap Connect, approve on Spotify's page, Spotify sends you back here with a one-time
// code, and this file swaps it for a token. The token is kept on this device AND in the signed-in
// account (home_state key 'home-spotify-v1', private to her), so every device shares one connection.
// Spotify hands out a new refresh token now and then; whichever device gets it writes it back.
// A connection lasts up to 180 days (the app's setting on Spotify), then Connect again.
(function () {
  const CLIENT_ID = '9a717de912334892aa48eb73ca42ccf2';
  const REDIRECT = 'https://lynnmaalouf.github.io/home/'; // must match the Spotify app's Redirect URI exactly
  const SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing';
  const LS = 'home-spotify', ROW = 'home-spotify-v1', VERIFIER = 'home-spotify-verifier';
  const listeners = new Set();
  let tok = null; // {access, refresh, exp}
  try { tok = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { tok = null; }

  const tell = () => listeners.forEach(f => { try { f(!!tok); } catch (e) {} });
  const real = () => window.homeDB && homeDB.isReal();

  function save(t, toAccount = true) {
    tok = t;
    if (t) localStorage.setItem(LS, JSON.stringify(t)); else localStorage.removeItem(LS);
    if (toAccount && real()) {
      homeDB.upsert('home_state', { user_id: homeDB.userId(), key: ROW, data: t || {}, updated_at: new Date().toISOString() }, 'user_id,key').catch(() => {});
    }
    tell();
  }
  async function fromAccount() {
    if (!real()) return null;
    try {
      const rows = await homeDB.get(`home_state?select=data&key=eq.${ROW}`);
      const d = rows && rows[0] && rows[0].data;
      return d && d.refresh ? d : null;
    } catch (e) { return null; }
  }

  // ----- PKCE helpers -----
  const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const randomString = n => b64url(crypto.getRandomValues(new Uint8Array(n)));

  async function connect() {
    const verifier = randomString(48), state = randomString(12);
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    localStorage.setItem(VERIFIER, JSON.stringify({ verifier, state }));
    const q = new URLSearchParams({ client_id: CLIENT_ID, response_type: 'code', redirect_uri: REDIRECT, scope: SCOPES,
      code_challenge_method: 'S256', code_challenge: challenge, state });
    location.assign('https://accounts.spotify.com/authorize?' + q); // same window, so the iPad app keeps its storage
  }

  async function tokenCall(body) {
    const r = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: CLIENT_ID, ...body }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error_description || j.error || 'Spotify said no'); e.dead = j.error === 'invalid_grant'; throw e; }
    return j;
  }
  const keepAnswer = (j, oldRefresh) => save({ access: j.access_token, refresh: j.refresh_token || oldRefresh, exp: Date.now() + (j.expires_in || 3600) * 1000 });

  // back from Spotify: ?code=…&state=… (or ?error=access_denied)
  const back = (async function finish() {
    const q = new URLSearchParams(location.search);
    if (!q.has('code') && !q.has('error')) return;
    const clean = () => history.replaceState(null, '', location.pathname + location.hash);
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(VERIFIER) || 'null'); } catch (e) {}
    localStorage.removeItem(VERIFIER);
    if (q.has('error') || !saved || saved.state !== q.get('state')) { clean(); return; }
    try {
      const j = await tokenCall({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: REDIRECT, code_verifier: saved.verifier });
      clean();
      // the account may still be loading its sign-in; wait a moment for it before saving there
      for (let i = 0; i < 20 && window.homeDB && !homeDB.isReal() && localStorage.getItem('home-auth'); i++) await new Promise(r => setTimeout(r, 150));
      keepAnswer(j);
    } catch (e) { clean(); console.warn('Spotify connect failed:', e.message); }
  })();

  // a working access token, renewing it when it runs out (and checking the account for a newer one first)
  let renewing = null;
  async function access() {
    await back;
    if (tok && Date.now() < tok.exp - 60000) return tok.access;
    if (!renewing) renewing = (async () => {
      const acc = await fromAccount();
      if (acc && (!tok || acc.exp > tok.exp)) { save(acc, false); if (Date.now() < acc.exp - 60000) return acc.access; }
      if (!tok) throw new Error('not connected');
      try {
        keepAnswer(await tokenCall({ grant_type: 'refresh_token', refresh_token: tok.refresh }), tok.refresh);
      } catch (e) {
        if (!e.dead) throw e;
        // another device may have just swapped the refresh token: take theirs, else the connection is gone
        const again = await fromAccount();
        if (again && again.refresh !== tok.refresh) { save(again, false); keepAnswer(await tokenCall({ grant_type: 'refresh_token', refresh_token: again.refresh }), again.refresh); }
        else { save(null); throw new Error('not connected'); }
      }
      return tok.access;
    })().finally(() => { renewing = null; });
    return renewing;
  }

  // call Spotify's Web API: api('me/player') etc. Returns parsed JSON, or null for "nothing" (204)
  async function api(path, opts = {}) {
    const go = async () => fetch('https://api.spotify.com/v1/' + path, {
      method: opts.method || 'GET', headers: { Authorization: 'Bearer ' + await access(), ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined });
    let r = await go();
    if (r.status === 401) { if (tok) tok.exp = 0; r = await go(); }
    if (r.status === 204 || r.status === 202) return null;
    const j = await r.json().catch(() => null);
    if (!r.ok) { const e = new Error((j && j.error && j.error.message) || 'Spotify error ' + r.status); e.status = r.status; throw e; }
    return j;
  }

  window.homeSpotify = {
    connect,
    connected: () => !!tok,
    disconnect: () => save(null),
    onChange: f => listeners.add(f),
    ready: back,
    api,
  };

  // a device that isn't connected yet picks up the account's connection once signed in
  async function adopt() { if (!tok) { const acc = await fromAccount(); if (acc) save(acc, false); } }
  if (window.homeDB) homeDB.onChange(on => { if (on) adopt(); });
  addEventListener('load', () => setTimeout(adopt, 500));
})();
