// A small fake of Supabase Auth (GoTrue) for the tests. Nothing leaves the computer.
const http = require('http'), crypto = require('crypto');
const users = new Map(), tokens = new Map(), refresh = new Map(); const log = [];
const tok = () => crypto.randomBytes(16).toString('hex');
const pub = u => ({ id: u.id, email: u.email, email_confirmed_at: u.confirmed ? '2026-01-01' : null, user_metadata: u.meta || {} });
function session(u) { const a = tok(), r = tok(); tokens.set(a, u.id); refresh.set(r, u.id); return { access_token: a, refresh_token: r, expires_in: 3600, user: pub(u) }; }
http.createServer((req, res) => {
  let b = ''; req.on('data', c => b += c); req.on('end', () => {
    const url = new URL(req.url, 'http://x'), body = b ? JSON.parse(b) : {}, key = req.headers.apikey;
    const out = (s, j) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
    log.push(req.method + ' ' + url.pathname + url.search);
    if (url.pathname === '/mock/log') return out(200, log);
    if (url.pathname === '/mock/confirm') { const u = [...users.values()].find(x => x.email === url.searchParams.get('email')); if (u) u.confirmed = true; return out(200, { ok: !!u }); }
    if (url.pathname === '/mock/link') { const u = [...users.values()].find(x => x.email === url.searchParams.get('email')); return out(200, u ? session(u) : {}); }
    if (!key) return out(401, { message: 'No API key found in request' });
    const p = url.pathname.replace('/auth/v1', ''), bearer = (req.headers.authorization || '').replace('Bearer ', '');
    const me = () => users.get(tokens.get(bearer));
    if (p === '/signup') { if ([...users.values()].some(u => u.email === body.email)) return out(422, { error_code: 'user_already_exists', msg: 'User already registered' }); const u = { id: crypto.randomUUID(), email: body.email, password: body.password, confirmed: process.env.AUTOCONFIRM === '1' }; users.set(u.id, u); return out(200, u.confirmed ? session(u) : pub(u)); }
    if (p === '/token' && url.searchParams.get('grant_type') === 'password') { const u = [...users.values()].find(x => x.email === body.email && x.password === body.password); if (!u) return out(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }); if (!u.confirmed) return out(400, { error_code: 'email_not_confirmed', msg: 'Email not confirmed' }); return out(200, session(u)); }
    if (p === '/token') { const id = refresh.get(body.refresh_token); if (!id) return out(400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }); refresh.delete(body.refresh_token); return out(200, session(users.get(id))); }
    if (p === '/user' && req.method === 'GET') { const u = me(); return u ? out(200, pub(u)) : out(401, { msg: 'invalid JWT' }); }
    if (p === '/user' && req.method === 'PUT') { const u = me(); if (!u) return out(401, {}); u.password = body.password; u.confirmed = true; return out(200, pub(u)); }
    if (p === '/logout') { tokens.delete(bearer); return res.writeHead(204) && res.end(); }
    if (p === '/recover') return out(200, {});
    if (key !== 'service') return out(403, { msg: 'admin only' });
    if (p === '/invite') { if ([...users.values()].some(u => u.email === body.email)) return out(422, { error_code: 'email_exists', msg: 'A user with this email address has already been registered' }); const u = { id: crypto.randomUUID(), email: body.email, password: tok(), confirmed: true }; users.set(u.id, u); return out(200, pub(u)); }
    if (p === '/admin/users' && req.method === 'POST') { const u = { id: crypto.randomUUID(), email: body.email, password: body.password, confirmed: !!body.email_confirm, meta: body.user_metadata }; users.set(u.id, u); return out(200, pub(u)); }
    if (p.startsWith('/admin/users/') && req.method === 'DELETE') { users.delete(p.split('/').pop()); return out(200, {}); }
    out(404, { msg: 'nope ' + p });
  });
}).listen(Number(process.env.PORT) || 9999);
