// Log in with Supabase Auth (email + password), through its REST API. No npm packages.
// The browser never talks to Supabase: it calls this server, and this server calls Supabase Auth.
// Login is on when SUPABASE_URL (or AUTH_URL) and SUPABASE_SERVICE_ROLE_KEY are set.
const crypto = require('crypto');

function authClient() {
  const url = process.env.AUTH_URL || process.env.SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const pub = process.env.SUPABASE_KEY || service;   // the public (publishable / anon) key, for user calls
  if (!url || !service) return null;
  const base = url.replace(/\/$/, '') + '/auth/v1';

  // New keys (sb_publishable_, sb_secret_) go in the apikey header only. Old keys are JWTs and also go in Authorization.
  const headers = (key, bearer) => {
    const h = { apikey: key, 'Content-Type': 'application/json' };
    if (bearer) h.Authorization = 'Bearer ' + bearer;
    else if (key.startsWith('eyJ')) h.Authorization = 'Bearer ' + key;
    return h;
  };
  async function call(method, p, body, key, bearer) {
    const res = await fetch(base + p, { method, headers: headers(key, bearer), body: body ? JSON.stringify(body) : undefined });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      const e = new Error(j.msg || j.error_description || j.message || `Login service error ${res.status}`);
      e.status = res.status; e.code = j.error_code || j.code || j.error || 'auth_error';
      throw e;
    }
    return j;
  }
  const q = redirect => redirect ? '?redirect_to=' + encodeURIComponent(redirect) : '';
  const session = j => ({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600), user: pick(j.user) });
  const pick = u => u ? { id: u.id, email: (u.email || '').toLowerCase(), confirmed: !!(u.email_confirmed_at || u.confirmed_at), demo: !!(u.user_metadata && u.user_metadata.rr_demo) } : null;

  // Checking a token costs one call to Supabase, so a good answer is remembered for a minute.
  const cache = new Map();
  const hash = t => crypto.createHash('sha256').update(t).digest('hex');

  return {
    async login(email, password) { return session(await call('POST', '/token?grant_type=password', { email, password }, pub)); },
    async refresh(refresh_token) { return session(await call('POST', '/token?grant_type=refresh_token', { refresh_token }, pub)); },
    // Returns a session if the project does not ask for email confirmation, otherwise { confirm: true }
    async signUp(email, password, redirect) { const j = await call('POST', '/signup' + q(redirect), { email, password }, pub); return j.access_token ? session(j) : { confirm: true }; },
    async recover(email, redirect) { await call('POST', '/recover' + q(redirect), { email }, pub); },
    async setPassword(token, password) { await call('PUT', '/user', { password }, pub, token); cache.delete(hash(token)); },
    async logout(token) { cache.delete(hash(token)); try { await call('POST', '/logout', {}, pub, token); } catch { /* already gone */ } },
    // Who is this token? null if it is not valid (expired, logged out, made up).
    async user(token) {
      if (!token) return null;
      const h = hash(token), hit = cache.get(h);
      if (hit && hit.until > Date.now()) return hit.user;
      try {
        const u = pick(await call('GET', '/user', null, pub, token));
        cache.set(h, { user: u, until: Date.now() + 60 * 1000 });
        if (cache.size > 5000) cache.delete(cache.keys().next().value);
        return u;
      } catch (e) { if (e.status === 401 || e.status === 403) return null; throw e; }
    },
    // Server-only (secret key): invite emails and demo accounts
    async invite(email, redirect) { await call('POST', '/invite' + q(redirect), { email }, service); },
    async createUser(email, password, meta) { return pick(await call('POST', '/admin/users', { email, password, email_confirm: true, user_metadata: meta || {} }, service)); },
    async deleteUser(id) { await call('DELETE', '/admin/users/' + encodeURIComponent(id), null, service); }
  };
}

module.exports = { authClient };
