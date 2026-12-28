/* ReleaseReady · api.js
   Talking to the server: every request goes through api(), which adds the login token and renews it when it expires. */
'use strict';

// The session (from Supabase Auth, through our server) is kept in this browser, so a refresh keeps you logged in.
const SKEY = 'rr_session';
let SES = null; try { SES = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { SES = null; }
function saveSes(s) { SES = s; try { if (s) localStorage.setItem(SKEY, JSON.stringify(s)); else localStorage.removeItem(SKEY); } catch (e) { /* private mode: this tab only */ } }
let refreshing = null;
function refreshSes() {   // a new access token from the refresh token (one at a time)
  if (!SES || !SES.refresh_token) return Promise.resolve(false);
  if (!refreshing) refreshing = fetch('/api/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: SES.refresh_token }) })
    .then(async r => { if (!r.ok) return false; const j = await r.json(); saveSes({ ...j, user: j.user || (SES && SES.user) }); return true; })
    .catch(() => false).finally(() => { refreshing = null; });
  return refreshing;
}
async function api(path, body, opts = {}) {
  if (CFG.auth && SES && SES.expires_at && SES.expires_at - 60 < Date.now() / 1000) await refreshSes();
  const go = () => fetch(path, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(SES ? { Authorization: 'Bearer ' + SES.access_token } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: opts.signal });
  let res = await go();
  if (res.status === 401 && SES && !path.startsWith('/api/auth/') && await refreshSes()) res = await go();
  const j = await res.json().catch(() => ({}));
  if (res.status === 401 && CFG.auth && !path.startsWith('/api/auth/')) { loggedOut('Please log in again.'); }
  if (!res.ok) { const e = new Error(j.message || 'Request failed'); e.code = j.code || 'upstream_error'; e.status = res.status; throw e; }
  return j;
}
// The session ended (logged out, expired, or removed): back to the login screen
function loggedOut(msg) {
  if (S.boot === 'auth') return;
  clearTimeout(syncTimer); Object.values(S.pending || {}).forEach(p => clearTimeout(p.timer));
  saveSes(null); ME = null; CY = { list: [], cur: null, me: null, notes: [], openG: {} }; LAST = {};
  S = freshState(); S.boot = 'auth'; S.auth = { mode: 'login', msg: msg || '' }; render();
}
