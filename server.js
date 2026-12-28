// ReleaseReady server: serves the app, keeps the AI key secret, and stores data.
// No npm packages needed: Node.js 18 or newer.
const http = require('http');
const fs = require('fs');
const path = require('path');

// Load .env (KEY=value lines) before anything reads process.env
(function loadEnv() {
  const file = path.join(__dirname, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
})();

const { createStore, CYCLE_FIELDS, okCycle, TABLES } = require('./server/db');
const { authClient } = require('./server/auth');
const { testerSync, testerView } = require('./server/access');
const { jiraClient, issueFields, okProject } = require('./server/jira');
const ai = require('./server/ai');
const { checkPrompt, draftPrompt, dupPrompt } = require('./server/prompts');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');
const store = createStore();
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
function readBody(req, limit = 20 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('Request too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
const aiStatus = e => ({ ai_off: 503, ai_auth: 503, rate_limited: 429, invalid_json: 502, refused: 422, empty_completion: 502, busy: 503, timeout: 504 }[e.code] || 502);

const bad = (res, code, message, status = 400) => send(res, status, { code, message });

const jira = jiraClient();   // null: Jira is not set up (no JIRA_URL, JIRA_EMAIL, JIRA_API_TOKEN)
const JIRA_PROJECT = (process.env.JIRA_PROJECT || '').trim().toUpperCase();

/* ---------- Login ---------- */
const auth = authClient();   // null: login is off (no SUPABASE_SERVICE_ROLE_KEY), and the app is open as before
const OWNER = (process.env.OWNER_EMAIL || '').trim().toLowerCase();
// ALLOWED_DOMAINS (e.g. "pfizer.com,pfizer.co.uk"): only these emails can sign up and add test cycles.
// People invited from other emails can still join the test cycles they are invited to. Empty: anyone can.
const DOMAINS = (process.env.ALLOWED_DOMAINS || '').split(',').map(d => d.trim().toLowerCase().replace(/^@/, '')).filter(Boolean);
const domainOk = email => !DOMAINS.length || DOMAINS.includes(String(email).split('@').pop());
const canCreate = user => !!user && (user.demo || user.email === OWNER || domainOk(user.email));
const domainList = () => DOMAINS.map(d => '@' + d).join(' or ');
const DEMO_SEED = JSON.parse(fs.readFileSync(path.join(__dirname, 'server', 'demo-seed.json'), 'utf8'));
const DEMO_DAYS = 7;
const okEmail = e => typeof e === 'string' && e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const siteUrl = req => (process.env.PUBLIC_URL || `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}`).replace(/\/$/, '') + '/';
const ipOf = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const tokenOf = req => { const h = req.headers.authorization || ''; return h.startsWith('Bearer ') ? h.slice(7) : ''; };
const authErr = e => ({
  invalid_credentials: 'That email and password do not match. Try again, or reset your password.',
  email_not_confirmed: 'Please confirm your email first: open the link we sent you.',
  user_already_exists: 'There is already an account with this email. Log in instead.',
  weak_password: 'Please choose a longer password (at least 8 characters).',
  over_email_send_rate_limit: 'Too many emails were sent just now. Please wait a few minutes and try again.',
  over_request_rate_limit: 'Too many tries. Please wait a minute and try again.'
}[e.code] || e.message);

// Simple limit per IP address: n tries per window
const hits = new Map();
function limited(key, n, ms) {
  const now = Date.now(), h = (hits.get(key) || []).filter(t => now - t < ms);
  h.push(now); hits.set(key, h);
  if (hits.size > 10000) hits.clear();
  return h.length > n;
}

// Each trip to the database takes a few hundred milliseconds from Render, so who is in which test cycle
// is remembered for 15 seconds. Any change to memberships (invite claimed, person removed, test cycle
// deleted) forgets everything at once, so a removed person is locked out straight away.
const memCache = new Map();
['putMember', 'dropMember', 'deleteCycle'].forEach(k => { const f = store[k]; store[k] = async (...a) => { try { return await f(...a); } finally { memCache.clear(); } }; });
async function memberships(userId) {
  const hit = memCache.get(userId);
  if (hit && hit.until > Date.now()) return hit.mem;
  const mem = new Map((await store.membersOf(userId)).map(m => [m.cycle, m]));
  memCache.set(userId, { mem, until: Date.now() + 15 * 1000 });
  if (memCache.size > 2000) memCache.delete(memCache.keys().next().value);
  return mem;
}
// The person making this request and their test cycles. Throws 401 if not logged in.
async function who(req) {
  if (!auth) return { open: true, user: null, mem: new Map() };
  const user = await auth.user(tokenOf(req));
  if (!user) { const e = new Error('Please log in.'); e.status = 401; e.code = 'login_needed'; throw e; }
  return { user, mem: await memberships(user.id) };
}
const roleIn = (me, cycle) => me.open ? 'manager' : ((me.mem.get(cycle) || {}).role || null);
function need(me, cycle, roles = ['manager', 'tester']) {
  const r = roleIn(me, cycle);
  if (!roles.includes(r)) { const e = new Error(r ? 'Only the UAT manager of this test cycle can do that.' : 'You are not part of this test cycle.'); e.status = 403; e.code = 'not_allowed'; throw e; }
  return r;
}
// Waiting invitations become memberships when someone logs in with that (confirmed) email.
// The owner (OWNER_EMAIL) becomes UAT manager of the test cycles made before login existed.
const lastClaim = new Map();
const ownerDone = new Set();   // the owner's old test cycles only need claiming once per server start
async function claim(user) {
  if (!user.confirmed || !user.email) return;
  for (const i of await store.invitesFor(user.email)) {
    await store.putMember({ cycle: i.cycle, user_id: user.id, email: user.email, role: i.role, tester: i.tester || null });
    await store.dropInvite(i.cycle, i.email);
  }
  if (OWNER && user.email === OWNER && !ownerDone.has(user.id)) {
    ownerDone.add(user.id);
    const taken = new Set(await store.memberCycles());
    for (const id of await store.allCycleIds()) if (!taken.has(id)) await store.putMember({ cycle: id, user_id: user.id, email: user.email, role: 'manager', tester: null });
  }
}

/* ---------- Demo copies ---------- */
const demoId = () => 'demo-' + Date.now().toString(36) + '-' + require('crypto').randomBytes(3).toString('hex');
let lastSweep = 0;
async function sweepDemos() {   // demo copies older than DEMO_DAYS days are deleted, with their demo accounts
  if (Date.now() - lastSweep < 60 * 60 * 1000) return; lastSweep = Date.now();
  const old = (await store.membersLike('demo-')).filter(m => { const t = parseInt(m.cycle.split('-')[1], 36); return t && Date.now() - t > DEMO_DAYS * 864e5; });
  const users = [...new Set(old.map(m => m.user_id))], cycles = new Set(old.map(m => m.cycle));
  for (const u of users) (await store.membersOf(u)).forEach(m => { if (m.role === 'manager') cycles.add(m.cycle); });   // and test cycles the demo account added
  for (const c of cycles) await store.deleteCycle(c);
  for (const u of users) { try { await auth.deleteUser(u); } catch (e) { console.error('demo user', e.message); } }
  if (cycles.size) console.log(`Deleted ${cycles.size} old demo test cycles.`);
}
async function startDemo(req) {
  const key = demoId(), email = `rr-${key}@example.com`, password = require('crypto').randomBytes(18).toString('base64url');
  const user = await auth.createUser(email, password, { rr_demo: true });
  const s = await auth.login(email, password);
  for (const [n, c] of DEMO_SEED.cycles.entries()) {
    const id = `${key}-${n + 1}`, { people, ...cy } = c; void people;
    await store.saveCycle({ ...cy, id, created: new Date().toISOString() });
    const t = DEMO_SEED.tables[c.id] || {}, upsert = {};
    Object.keys(TABLES).forEach(k => { if ((t[k] || []).length) upsert[k] = t[k]; });
    await store.sync(id, { upsert, del: {} });
    await store.putMember({ cycle: id, user_id: user.id, email, role: 'manager', tester: null });
  }
  sweepDemos().catch(e => console.error('demo sweep', e.message));
  void req; return s;
}

async function api(req, res, url) {
  const route = req.method + ' ' + url.pathname;
  try {
    if (route === 'GET /api/config') {
      return send(res, 200, { ai: ai.hasKey() ? 'gemini' : 'none', db: store.kind, auth: !!auth, domains: auth ? DOMAINS : [], jira: jira ? { site: jira.site, project: JIRA_PROJECT } : null });
    }

    /* ----- login (only when login is on) ----- */
    if (url.pathname.startsWith('/api/auth/') || route === 'POST /api/demo/start') {
      if (!auth) return bad(res, 'auth_off', 'Login is not set up on this server.', 404);
      const b = req.method === 'POST' ? await readBody(req, 10 * 1024) : {};
      const ip = ipOf(req);
      try {
        if (route === 'POST /api/auth/login') {
          if (limited('login:' + ip, 20, 10 * 60 * 1000)) return bad(res, 'over_request_rate_limit', authErr({ code: 'over_request_rate_limit' }), 429);
          if (!okEmail(b.email) || typeof b.password !== 'string') return bad(res, 'bad_request', 'Enter your email and password.');
          return send(res, 200, await auth.login(b.email.trim().toLowerCase(), b.password));
        }
        if (route === 'POST /api/auth/signup') {
          if (limited('signup:' + ip, 5, 60 * 60 * 1000)) return bad(res, 'over_request_rate_limit', authErr({ code: 'over_request_rate_limit' }), 429);
          if (!okEmail(b.email)) return bad(res, 'bad_request', 'Enter a valid email address.');
          if (typeof b.password !== 'string' || b.password.length < 8) return bad(res, 'weak_password', authErr({ code: 'weak_password' }));
          const em = b.email.trim().toLowerCase();
          if (!domainOk(em) && em !== OWNER && !(await store.invitesFor(em)).length) return bad(res, 'domain', `Sign-up is only for ${domainList()} email addresses. If a UAT manager invited you, use the link in your invite email.`, 403);
          return send(res, 200, await auth.signUp(b.email.trim().toLowerCase(), b.password, siteUrl(req)));
        }
        if (route === 'POST /api/auth/refresh') {
          if (typeof b.refresh_token !== 'string') return bad(res, 'bad_request', 'No session.');
          return send(res, 200, await auth.refresh(b.refresh_token));
        }
        if (route === 'POST /api/auth/recover') {
          if (limited('recover:' + ip, 5, 60 * 60 * 1000)) return bad(res, 'over_request_rate_limit', authErr({ code: 'over_request_rate_limit' }), 429);
          if (!okEmail(b.email)) return bad(res, 'bad_request', 'Enter a valid email address.');
          try { await auth.recover(b.email.trim().toLowerCase(), siteUrl(req)); } catch (e) { if (e.code === 'over_email_send_rate_limit') throw e; }   // same answer whether or not the account exists
          return send(res, 200, { ok: true });
        }
        if (route === 'POST /api/auth/password') {
          const t = tokenOf(req); if (!t || !(await auth.user(t))) return bad(res, 'login_needed', 'The link has expired. Ask for a new one.', 401);
          if (typeof b.password !== 'string' || b.password.length < 8) return bad(res, 'weak_password', authErr({ code: 'weak_password' }));
          await auth.setPassword(t, b.password);
          return send(res, 200, { ok: true });
        }
        if (route === 'POST /api/auth/logout') { await auth.logout(tokenOf(req)); return send(res, 200, { ok: true }); }
        if (route === 'POST /api/demo/start') {
          if (limited('demo:' + ip, 5, 60 * 60 * 1000) || limited('demo:all', 200, 60 * 60 * 1000)) return bad(res, 'over_request_rate_limit', 'Too many demo copies were made from here just now. Please try again in an hour.', 429);
          return send(res, 200, await startDemo(req));
        }
      } catch (e) {
        if (e.status && e.status < 500) return bad(res, e.code || 'auth_error', authErr(e), e.status === 422 ? 400 : e.status);
        throw e;
      }
      return bad(res, 'not_found', 'Not found', 404);
    }

    const me = await who(req);   // every route below needs a logged-in person when login is on

    if (route === 'GET /api/me') {
      if (me.open) return send(res, 200, { user: null });
      lastClaim.set(me.user.id, Date.now()); await claim(me.user);
      return send(res, 200, { user: { id: me.user.id, email: me.user.email, demo: me.user.demo, canCreate: canCreate(me.user) } });
    }
    if (route === 'GET /api/cycles') {
      if (me.open) return send(res, 200, { cycles: await store.listCycles() });
      // New invites are picked up at most once a minute here (and always in /api/me, which the app calls after logging in)
      if (Date.now() - (lastClaim.get(me.user.id) || 0) > 60 * 1000) { lastClaim.set(me.user.id, Date.now()); await claim(me.user); me.mem = await memberships(me.user.id); }
      const mem = me.mem;
      const cycles = (await store.listCycles([...mem.keys()])).map(c => ({ ...c, role: mem.get(c.id).role, me: mem.get(c.id).tester || null }));
      return send(res, 200, { cycles });
    }
    if (route === 'POST /api/cycles/save') {
      const b = await readBody(req, 100 * 1024), c = {};
      if (!b.cycle || !okCycle(b.cycle.id)) return bad(res, 'bad_cycle', 'A test cycle needs a valid id.');
      CYCLE_FIELDS.forEach(k => { if (k in b.cycle) c[k] = b.cycle[k]; });
      if (!me.open) {
        const r = roleIn(me, c.id);
        if (!r) {   // a new test cycle: whoever makes it is its UAT manager
          if (await store.getCycle(c.id)) return bad(res, 'not_allowed', 'You are not part of this test cycle.', 403);
          if (!canCreate(me.user)) return bad(res, 'domain', `Only ${domainList()} accounts can add test cycles.`, 403);
          await store.saveCycle(c);
          await store.putMember({ cycle: c.id, user_id: me.user.id, email: me.user.email, role: 'manager', tester: null });
          return send(res, 200, { ok: true });
        }
        if (r === 'tester') { await store.saveCycle({ id: c.id, ...(c.stats ? { stats: c.stats } : {}) }); return send(res, 200, { ok: true }); }   // testers only refresh the numbers
      }
      await store.saveCycle(c);
      return send(res, 200, { ok: true });
    }
    if (route === 'GET /api/notes') {
      if (me.open) {
        const to = url.searchParams.get('to'); if (!to) return bad(res, 'bad_request', 'Whose notifications?');
        return send(res, 200, { notes: await store.notes(to) });
      }
      // view=all: everything for me, in each test cycle as my role there.
      // view=manager: notes for the UAT manager in the test cycles I manage.
      // view=tester: notes for me in the test cycles I test, plus (as=name) a preview of one tester in the cycles I manage.
      const view = url.searchParams.get('view'), as = url.searchParams.get('as'), pairs = [];
      me.mem.forEach(m => {
        if ((view === 'manager' || view === 'all') && m.role === 'manager') pairs.push({ cycle: m.cycle, to: 'manager' });
        if ((view === 'tester' || view === 'all') && m.role === 'tester' && m.tester) pairs.push({ cycle: m.cycle, to: m.tester });
        if (view === 'tester' && m.role === 'manager' && as) pairs.push({ cycle: m.cycle, to: as });
      });
      return send(res, 200, { notes: pairs.length ? await store.notesFor(pairs) : [] });
    }
    if (route === 'POST /api/notes/read') {
      const b = await readBody(req, 200 * 1024);
      let items = (b.items || []).filter(i => i && okCycle(i.cycle) && typeof i.id === 'string');
      if (!me.open) {
        const ok = [];
        for (const c of [...new Set(items.map(i => i.cycle))]) {
          const r = roleIn(me, c); if (!r) continue;
          if (r === 'manager') { ok.push(...items.filter(i => i.cycle === c)); continue; }
          const mine = new Set((await store.rows(c, 'notifications')).filter(n => n.recipient === me.mem.get(c).tester).map(n => n.id));
          ok.push(...items.filter(i => i.cycle === c && mine.has(i.id)));
        }
        items = ok;
      }
      if (items.length) await store.markRead(items);
      return send(res, 200, { ok: true });
    }
    if (route === 'GET /api/data') {
      const cycle = url.searchParams.get('cycle');
      if (!okCycle(cycle)) return bad(res, 'bad_cycle', 'Which test cycle?');
      const r = need(me, cycle), tables = await store.loadAll(cycle);
      return send(res, 200, { tables: r === 'tester' ? testerView(tables, me.mem.get(cycle).tester) : tables });
    }
    if (route === 'POST /api/data/sync') {
      const b = await readBody(req);
      if (!okCycle(b.cycle)) return bad(res, 'bad_cycle', 'Which test cycle?');
      const r = need(me, b.cycle);
      if (r === 'tester') {
        const t = await testerSync(me.mem.get(b.cycle).tester, b.upsert || {}, b.delete || {}, table => store.rows(b.cycle, table));
        await store.sync(b.cycle, { upsert: t.upsert, del: t.del });
        return send(res, 200, { ok: true, dropped: t.dropped });
      }
      await store.sync(b.cycle, { upsert: b.upsert || {}, del: b.delete || {} });
      return send(res, 200, { ok: true });
    }
    if (route === 'POST /api/data/reset') {
      if (me.open) { await store.reset(); return send(res, 200, { ok: true }); }
      const mine = [...me.mem.values()].filter(m => m.role === 'manager').map(m => m.cycle);   // only the test cycles you manage
      for (const c of mine) await store.deleteCycle(c);
      if (me.user.demo) { try { await auth.deleteUser(me.user.id); } catch (e) { console.error('demo user', e.message); } }   // the demo starts again with a new account
      return send(res, 200, { ok: true, deleted: mine.length });
    }

    /* ----- who can open a test cycle (UAT manager only) ----- */
    if (route === 'GET /api/access') {
      const cycle = url.searchParams.get('cycle'); if (!okCycle(cycle)) return bad(res, 'bad_cycle', 'Which test cycle?');
      if (me.open) return send(res, 200, { members: [], invites: [], auth: false });
      need(me, cycle, ['manager']);
      const [members, invites] = await Promise.all([store.cycleMembers(cycle), store.cycleInvites(cycle)]);
      return send(res, 200, { members: members.map(m => ({ user_id: m.user_id, email: m.email, role: m.role, tester: m.tester, you: m.user_id === me.user.id })), invites: invites.map(i => ({ email: i.email, role: i.role, tester: i.tester })) });
    }
    if (route === 'POST /api/access/invite') {
      const b = await readBody(req, 10 * 1024), email = String(b.email || '').trim().toLowerCase();
      if (me.open) return bad(res, 'auth_off', 'Login is not set up on this server.', 404);
      if (!okCycle(b.cycle)) return bad(res, 'bad_cycle', 'Which test cycle?');
      need(me, b.cycle, ['manager']);
      if (me.user.demo) return bad(res, 'demo', 'Invites are switched off in the demo. Use "View as" to see the tester side.', 403);
      if (!okEmail(email)) return bad(res, 'bad_request', 'Enter a valid email address.');
      if (!['manager', 'tester'].includes(b.role)) return bad(res, 'bad_request', 'Pick a role.');
      // A tester is invited with the name they will have in this test cycle. A new name is added to the test script.
      let tester = b.role === 'tester' ? String(b.tester || '').trim().replace(/\s+/g, ' ') : null;
      if (b.role === 'tester') {
        if (!tester || tester.length > 40 || tester.includes('|') || tester.toLowerCase() === 'manager') return bad(res, 'bad_request', 'Enter a name for the tester (up to 40 characters, no | sign).');
        const rows = await store.rows(b.cycle, 'testers'), same = rows.find(t => t.name.toLowerCase() === tester.toLowerCase());
        if (same) tester = same.name;   // an existing tester in the script, written the way the script has it
        const [ms, is] = await Promise.all([store.cycleMembers(b.cycle), store.cycleInvites(b.cycle)]);
        if (ms.some(m => m.tester === tester && m.email !== email) || is.some(i => i.tester === tester && i.email !== email)) return bad(res, 'taken', `Someone else is already ${tester} in this test cycle. Pick another name, or remove them first.`);
        if (!same) await store.sync(b.cycle, { upsert: { testers: [{ id: tester, name: tester, position: rows.length }] }, del: {} });
      }
      const already = (await store.cycleMembers(b.cycle)).find(m => m.email === email);
      if (already) {
        if (already.user_id === me.user.id) return bad(res, 'bad_request', 'That is you.');
        await store.putMember({ ...already, role: b.role, tester });
        return send(res, 200, { ok: true, joined: true, tester });
      }
      if (limited('invite:' + me.user.id, 30, 60 * 60 * 1000)) return bad(res, 'over_email_send_rate_limit', 'You have sent a lot of invites this hour. Please try again later.', 429);
      await store.putInvite({ cycle: b.cycle, email, role: b.role, tester });
      let emailed = true;
      try { await auth.invite(email, siteUrl(req)); }
      catch (e) { if (e.status === 422 || e.code === 'email_exists' || e.code === 'user_already_exists') emailed = false; else if (e.code === 'over_email_send_rate_limit') emailed = 'later'; else throw e; }
      return send(res, 200, { ok: true, emailed, tester });
    }
    if (route === 'POST /api/access/remove') {
      const b = await readBody(req, 10 * 1024);
      if (me.open) return bad(res, 'auth_off', 'Login is not set up on this server.', 404);
      if (!okCycle(b.cycle)) return bad(res, 'bad_cycle', 'Which test cycle?');
      need(me, b.cycle, ['manager']);
      if (b.email) await store.dropInvite(b.cycle, String(b.email).toLowerCase());
      if (b.user_id) {
        const ms = await store.cycleMembers(b.cycle), m = ms.find(x => x.user_id === b.user_id);
        if (m && m.role === 'manager' && ms.filter(x => x.role === 'manager').length < 2) return bad(res, 'last_manager', 'A test cycle needs at least one UAT manager.');
        if (m) await store.dropMember(b.cycle, b.user_id);
      }
      return send(res, 200, { ok: true });
    }

    /* ----- Jira (UAT manager only) ----- */
    if (route === 'POST /api/jira/push' || route === 'POST /api/jira/refresh' || route === 'POST /api/jira/sync') {
      const b = await readBody(req, 20 * 1024);
      if (!jira) return bad(res, 'jira_off', 'Jira is not set up on this server. See "Connect Jira" in the README.', 404);
      if (!okCycle(b.cycle)) return bad(res, 'bad_cycle', 'Which test cycle?');
      need(me, b.cycle, ['manager']);
      if (!me.open && me.user.demo) return bad(res, 'demo', 'Sending to Jira is switched off in the demo.', 403);
      try { return await jiraRoute(route, b, me, res); }
      catch (e) { if (!e.status) throw e; return bad(res, 'jira_error', 'Jira: ' + e.message, 502); }   // never pass Jira's 401 on: the app would think you were logged out
    }
    async function jiraRoute(route, b, me, res) {
      const [tickets, settings] = await Promise.all([store.rows(b.cycle, 'tickets'), store.rows(b.cycle, 'settings')]);
      const project = String(b.project || (settings.find(x => x.key === 'jiraProject') || {}).value || JIRA_PROJECT).trim().toUpperCase();

      if (route === 'POST /api/jira/sync') {   // the space's issues for the duplicate check, and the status of every linked ticket
        if (!okProject(project)) return bad(res, 'bad_project', 'Enter the Jira project key, for example UAT (capital letters, as shown in Jira).');
        if (!me.open && limited('jirasync:' + me.user.id, 120, 60 * 60 * 1000)) return bad(res, 'rate_limited', 'Jira was checked a lot this hour. Please wait a little.', 429);
        await jira.project(project);
        const issues = await jira.search(project, !!b.includeDone, 200), seen = new Set(issues.map(i => i.key));
        const keyOf = t => t.details && t.details.jira ? t.details.jira.key : t.source === 'Jira' ? t.key : null;
        const other = tickets.filter(t => keyOf(t) && !seen.has(keyOf(t))), st = other.length ? await jira.statuses(other.map(keyOf)) : {};
        const statuses = {}; other.forEach(t => { const j = st[keyOf(t)]; if (j) statuses[t.key] = j; });
        return send(res, 200, { issues, statuses, project, at: new Date().toISOString() });
      }
      if (route === 'POST /api/jira/refresh') {   // statuses from Jira, for tickets sent from here and tickets imported from Jira
        const keyOf = t => t.details && t.details.jira ? t.details.jira.key : t.source === 'Jira' ? t.key : null;
        const ours = tickets.filter(keyOf), st = ours.length ? await jira.statuses(ours.map(keyOf)) : {};
        const out = {}; ours.forEach(t => { const j = st[keyOf(t)]; if (j) out[t.key] = j; });
        return send(res, 200, { statuses: out, checked: ours.length });
      }

      if (!okProject(project)) return bad(res, 'bad_project', 'Enter the Jira project key, for example UAT or EXP (capital letters, as shown in Jira).');
      if (!Array.isArray(b.keys) || !b.keys.length || b.keys.length > 50) return bad(res, 'bad_request', 'Pick the tickets to send (up to 50 at a time).');
      if (!me.open && limited('jira:' + me.user.id, 200, 60 * 60 * 1000)) return bad(res, 'rate_limited', 'A lot of tickets were sent this hour. Please wait a little.', 429);
      await jira.project(project);
      const types = await jira.issueTypes(project);
      const cycleName = ((await store.getCycle(b.cycle)) || {}).name || '';
      // Screenshots: from the results the reports came from (feedback row -> result row)
      const [feedback, results] = await Promise.all([store.rows(b.cycle, 'feedback'), store.rows(b.cycle, 'results')]);
      const fb = new Map(feedback.map(f => [f.id, f])), rs = new Map(results.map(r => [r.id, r]));
      const pushed = [], failed = [];
      for (const key of b.keys) {
        const t = tickets.find(x => x.key === key);
        if (!t || t.source === 'Jira') { failed.push({ key, message: 'Not a ticket made in ReleaseReady.' }); continue; }
        if (t.details && t.details.jira) { pushed.push({ key, jira: t.details.jira, already: true }); continue; }
        try {
          const type = jira.pickType(types, t.type);
          if (!type) throw new Error(`The Jira project ${project} has no issue type ReleaseReady can use.`);
          const made = await jira.create(issueFields(t, { project, typeId: type.id, cycleName }));
          const info = { key: made.key, url: jira.browse(made.key), type: type.name, at: new Date().toISOString() };
          let shots = 0;
          const seen = new Set();
          for (const e of (t.evidence || [])) {
            const r = rs.get((fb.get(e.id) || {}).result_id);
            if (!r || !r.screenshot_data || seen.has(r.id) || shots >= 5 || r.screenshot_data.length > 7e6) continue;
            seen.add(r.id);
            try { if (await jira.attach(made.key, `screenshot-${String(e.tester).replace(/[^\w-]+/g, '')}-step-${String(e.step).replace(/[^\w.-]+/g, '')}.${(/^data:image\/(\w+)/.exec(r.screenshot_data) || [, 'png'])[1]}`, r.screenshot_data)) shots++; }
            catch (err) { console.error('jira attach', err.message); }
          }
          info.shots = shots;
          await store.sync(b.cycle, { upsert: { tickets: [{ ...t, details: { ...(t.details || {}), jira: info } }] }, del: {} });   // remember it, so it is never sent twice
          pushed.push({ key, jira: info });
        } catch (e) {
          failed.push({ key, message: e.message });
          if (e.status === 401 || e.status === 403) break;   // the same for every ticket: stop here
        }
      }
      return send(res, 200, { pushed, failed, project });
    }

    /* ----- AI (any logged-in person) ----- */
    if (route === 'POST /api/check-comment' || route === 'POST /api/dup-check' || route === 'POST /api/draft-ticket') {
      if (!me.open && limited('ai:' + me.user.id, 120, 60 * 60 * 1000)) return bad(res, 'rate_limited', 'Too many AI requests this hour. Please wait a little.', 429);
      const kind = { '/api/check-comment': ['check', checkPrompt, 200], '/api/dup-check': ['draft', dupPrompt, 300], '/api/draft-ticket': ['draft', draftPrompt, 500] }[url.pathname];
      const b = await readBody(req, kind[2] * 1024);
      const ctl = new AbortController();
      res.on('close', () => { if (!res.writableEnded) ctl.abort(); });   // the browser left: stop asking Gemini (not req 'close', which fires as soon as the body is read)
      try { return send(res, 200, await ai.askJSON(kind[1](b), kind[0], ctl.signal)); }
      catch (e) { return send(res, aiStatus(e), { code: e.name === 'AbortError' ? 'cancelled' : (e.code || 'upstream_error'), message: e.message }); }
    }
    send(res, 404, { code: 'not_found' });
  } catch (e) {
    if (e.status === 401 || e.status === 403) return send(res, e.status, { code: e.code, message: e.message });
    console.error(e);
    send(res, 500, { code: 'server_error', message: e.message });
  }
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) return api(req, res, url);
  const file = path.normalize(path.join(PUBLIC, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname)));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(PORT, async () => {
  console.log(`ReleaseReady is running at http://localhost:${PORT}`);
  console.log(`Database: ${store.kind === 'supabase' ? 'Supabase' : 'local file (data/local-db.json)'}`);
  console.log(jira ? `Jira: on (${jira.site}${JIRA_PROJECT ? ', project ' + JIRA_PROJECT : ''})` : 'Jira: off (no JIRA_URL, JIRA_EMAIL, JIRA_API_TOKEN). Tickets can still be exported as CSV.');
  console.log(auth ? `Login: on (Supabase Auth)${OWNER ? ', owner ' + OWNER : ''}${DOMAINS.length ? ', sign-up for ' + domainList() : ''}` : 'Login: off (no SUPABASE_SERVICE_ROLE_KEY). Anyone who opens the app can use it.');
  if (ai.hasKey()) {
    const m = await ai.models();
    console.log(`AI: Gemini (comment check: ${m.check}, ticket drafts: ${m.draft})`);
  } else console.log('AI: off (no GEMINI_API_KEY). The basic rule check is used instead.');
});
