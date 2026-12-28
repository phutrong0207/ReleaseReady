// Storage for ReleaseReady.
// With SUPABASE_URL and a key set (SUPABASE_SERVICE_ROLE_KEY, or SUPABASE_KEY before login was added), data lives in Supabase (Postgres) through its REST API.
// Without them, data lives in data/local-db.json, so the app also runs with no database account.
// Every row belongs to one test cycle (the "cycle" column). The "cycles" table lists the test cycles.
const fs = require('fs');
const path = require('path');

// table name -> primary key column (the real key is cycle + this column)
const TABLES = {
  testers: 'id', steps: 'id', results: 'id', feedback: 'id', messages: 'id',
  notifications: 'id', decisions: 'feedback_id', group_decisions: 'anchor_id',
  tickets: 'key', drafts: 'problem_id', settings: 'key', chat_messages: 'id'
};
const CYCLE_FIELDS = ['id', 'name', 'app', 'status', 'created', 'ended', 'stats', 'position', 'people'];
const okCycle = c => typeof c === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(c);

function supabaseStore(url, key) {
  const base = url.replace(/\/$/, '') + '/rest/v1/';
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key; // legacy anon key is a JWT
  const call = async (method, pathAndQuery, body, extra = {}) => {
    const res = await fetch(base + pathAndQuery, { method, headers: { ...headers, ...extra }, body: body ? JSON.stringify(body) : undefined });
    if (!res.ok) throw new Error(`Supabase ${method} ${pathAndQuery.split('?')[0]} failed: ${res.status} ${await res.text()}`);
    return res.status === 204 ? null : res.json().catch(() => null);
  };
  // PostgREST "in" list: values in double quotes, with " and \ escaped
  const inList = ids => '(' + ids.map(v => '"' + String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"').join(',') + ')';
  const strip = rows => (rows || []).map(r => { const { cycle, created_at, updated_at, ...rest } = r; void cycle; void created_at; void updated_at; return rest; });
  const enc = encodeURIComponent, idsQ = ids => enc(inList(ids));
  return {
    kind: 'supabase',
    // Test cycles, with who is testing each one. With ids: only those test cycles.
    async listCycles(ids) {
      if (ids && !ids.length) return [];
      const only = ids ? `&id=in.${idsQ(ids)}` : '', onlyT = ids ? `&cycle=in.${idsQ(ids)}` : '';
      const [cs, ts] = await Promise.all([call('GET', 'cycles?select=*&order=position.asc' + only), call('GET', 'testers?select=name,cycle,position&order=position.asc' + onlyT)]);
      return (cs || []).map(c => ({ ...c, people: (ts || []).filter(t => t.cycle === c.id).map(t => t.name) }));
    },
    async getCycle(id) { return ((await call('GET', `cycles?select=*&id=eq.${enc(id)}`)) || [])[0] || null; },
    async allCycleIds() { return ((await call('GET', 'cycles?select=id')) || []).map(c => c.id); },
    async rows(cycle, table) { if (!TABLES[table]) return []; return strip(await call('GET', `${table}?select=*&cycle=eq.${enc(cycle)}`)); },
    // Notifications for several (test cycle, recipient) pairs at once
    async notesFor(pairs) {
      const by = {}; pairs.forEach(p => (by[p.to] = by[p.to] || []).push(p.cycle));
      const out = [];
      for (const [to, cs] of Object.entries(by)) out.push(...((await call('GET', `notifications?select=*&recipient=eq.${enc(to)}&cycle=in.${idsQ(cs)}&order=position.desc`)) || []));
      return out.sort((a, b) => (b.position || 0) - (a.position || 0));
    },
    async deleteCycle(cycle) {
      for (const t of [...Object.keys(TABLES), 'members', 'invites']) await call('DELETE', `${t}?cycle=eq.${enc(cycle)}`, null, { Prefer: 'return=minimal' });
      await call('DELETE', `cycles?id=eq.${enc(cycle)}`, null, { Prefer: 'return=minimal' });
    },
    // Who may open each test cycle: one row per person and test cycle (role is manager or tester)
    async membersOf(userId) { return (await call('GET', `members?select=*&user_id=eq.${enc(userId)}`)) || []; },
    async cycleMembers(cycle) { return (await call('GET', `members?select=*&cycle=eq.${enc(cycle)}&order=created_at.asc`)) || []; },
    async membersLike(prefix) { return (await call('GET', `members?select=*&cycle=like.${enc(prefix)}*`)) || []; },
    async memberCycles() { return [...new Set(((await call('GET', 'members?select=cycle')) || []).map(m => m.cycle))]; },
    async putMember(m) { await call('POST', 'members?on_conflict=cycle,user_id', [m], { Prefer: 'resolution=merge-duplicates,return=minimal' }); },
    async dropMember(cycle, userId) { await call('DELETE', `members?cycle=eq.${enc(cycle)}&user_id=eq.${enc(userId)}`, null, { Prefer: 'return=minimal' }); },
    // Invitations waiting for someone to log in with that email
    async invitesFor(email) { return (await call('GET', `invites?select=*&email=eq.${enc(email)}`)) || []; },
    async cycleInvites(cycle) { return (await call('GET', `invites?select=*&cycle=eq.${enc(cycle)}&order=created_at.asc`)) || []; },
    async putInvite(i) { await call('POST', 'invites?on_conflict=cycle,email', [i], { Prefer: 'resolution=merge-duplicates,return=minimal' }); },
    async dropInvite(cycle, email) { await call('DELETE', `invites?cycle=eq.${enc(cycle)}&email=eq.${enc(email)}`, null, { Prefer: 'return=minimal' }); },
    // Notifications for one person (the UAT manager or a tester) across every test cycle
    async notes(to) { return (await call('GET', `notifications?select=*&recipient=eq.${encodeURIComponent(to)}&order=position.desc`)) || []; },
    async markRead(items) {
      const by = {}; items.forEach(i => (by[i.cycle] = by[i.cycle] || []).push(i.id));
      for (const [c, ids] of Object.entries(by)) await call('PATCH', `notifications?cycle=eq.${encodeURIComponent(c)}&id=in.${encodeURIComponent(inList(ids))}`, { is_read: true }, { Prefer: 'return=minimal' });
    },
    async saveCycle(c) { await call('POST', 'cycles?on_conflict=id', [c], { Prefer: 'resolution=merge-duplicates,return=minimal' }); },
    async loadAll(cycle) {
      const out = {};
      await Promise.all(Object.keys(TABLES).map(async t => { out[t] = strip(await call('GET', `${t}?select=*&cycle=eq.${encodeURIComponent(cycle)}`)); }));   // all tables at once
      return out;
    },
    async sync(cycle, { upsert = {}, del = {} }) {
      for (const [t, rows] of Object.entries(upsert)) {
        if (!TABLES[t] || !rows.length) continue;
        await call('POST', `${t}?on_conflict=cycle,${TABLES[t]}`, rows.map(r => ({ ...r, cycle })), { Prefer: 'resolution=merge-duplicates,return=minimal' });
      }
      for (const [t, ids] of Object.entries(del)) {
        if (!TABLES[t] || !ids.length) continue;
        for (let i = 0; i < ids.length; i += 100) {
          await call('DELETE', `${t}?cycle=eq.${encodeURIComponent(cycle)}&${TABLES[t]}=in.${encodeURIComponent(inList(ids.slice(i, i + 100)))}`, null, { Prefer: 'return=minimal' });
        }
      }
    },
    async reset() {
      for (const [t, pk] of Object.entries(TABLES)) await call('DELETE', `${t}?${pk}=not.is.null`, null, { Prefer: 'return=minimal' });
      await call('DELETE', 'cycles?id=not.is.null', null, { Prefer: 'return=minimal' });
    }
  };
}

function localStore(file) {
  const read = () => {
    let d; try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { d = {}; }
    if (d.cycles && !d.members) { d.members = []; d.invites = []; }
    if (!d.cycles) {   // a file from before test cycles: its data becomes the first test cycle
      const old = {}; let any = false;
      for (const t of Object.keys(TABLES)) { old[t] = d[t] || {}; if (Object.keys(old[t]).length) any = true; }
      d = { cycles: {}, data: {}, members: [], invites: [] };
      if (any) { const app = ((old.settings || {}).appName || {}).value || ''; d.cycles.c1 = { id: 'c1', name: 'Test cycle 1', app, status: ((old.settings || {}).ended || {}).value ? 'completed' : 'active', created: '', ended: null, stats: null, position: 1 }; d.data.c1 = old; }
    }
    return d;
  };
  const write = data => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(data)); };
  return {
    kind: 'local',
    async listCycles(ids) { const d = read(); return Object.values(d.cycles).filter(c => !ids || ids.includes(c.id)).sort((a, b) => (a.position || 0) - (b.position || 0)).map(c => ({ ...c, people: Object.values(((d.data[c.id] || {}).testers) || {}).sort((a, b) => a.position - b.position).map(t => t.name) })); },
    async notes(to) { const d = read(), out = []; Object.entries(d.data).forEach(([cy, cd]) => Object.values(cd.notifications || {}).forEach(n => { if (n.recipient === to) out.push({ ...n, cycle: cy }); })); return out.sort((a, b) => (b.position || 0) - (a.position || 0)); },
    async getCycle(id) { return read().cycles[id] || null; },
    async allCycleIds() { return Object.keys(read().cycles); },
    async rows(cycle, table) { return Object.values(((read().data[cycle] || {})[table]) || {}); },
    async notesFor(pairs) { const d = read(), out = []; pairs.forEach(p => Object.values(((d.data[p.cycle] || {}).notifications) || {}).forEach(n => { if (n.recipient === p.to) out.push({ ...n, cycle: p.cycle }); })); return out.sort((a, b) => (b.position || 0) - (a.position || 0)); },
    async deleteCycle(cycle) { const d = read(); delete d.cycles[cycle]; delete d.data[cycle]; d.members = d.members.filter(m => m.cycle !== cycle); d.invites = d.invites.filter(i => i.cycle !== cycle); write(d); },
    async membersOf(userId) { return read().members.filter(m => m.user_id === userId); },
    async cycleMembers(cycle) { return read().members.filter(m => m.cycle === cycle); },
    async membersLike(prefix) { return read().members.filter(m => m.cycle.startsWith(prefix)); },
    async memberCycles() { return [...new Set(read().members.map(m => m.cycle))]; },
    async putMember(m) { const d = read(), i = d.members.findIndex(x => x.cycle === m.cycle && x.user_id === m.user_id); if (i >= 0) d.members[i] = { ...d.members[i], ...m }; else d.members.push({ created_at: new Date().toISOString(), ...m }); write(d); },
    async dropMember(cycle, userId) { const d = read(); d.members = d.members.filter(m => !(m.cycle === cycle && m.user_id === userId)); write(d); },
    async invitesFor(email) { return read().invites.filter(i => i.email === email); },
    async cycleInvites(cycle) { return read().invites.filter(i => i.cycle === cycle); },
    async putInvite(v) { const d = read(), i = d.invites.findIndex(x => x.cycle === v.cycle && x.email === v.email); if (i >= 0) d.invites[i] = { ...d.invites[i], ...v }; else d.invites.push({ created_at: new Date().toISOString(), ...v }); write(d); },
    async dropInvite(cycle, email) { const d = read(); d.invites = d.invites.filter(i => !(i.cycle === cycle && i.email === email)); write(d); },
    async markRead(items) { const d = read(); items.forEach(i => { const n = ((d.data[i.cycle] || {}).notifications || {})[i.id]; if (n) n.is_read = true; }); write(d); },
    async saveCycle(c) { const d = read(); d.cycles[c.id] = { ...(d.cycles[c.id] || {}), ...c }; write(d); },
    async loadAll(cycle) {
      const d = read(), cd = d.data[cycle] || {}, out = {};
      for (const t of Object.keys(TABLES)) out[t] = Object.values(cd[t] || {});
      return out;
    },
    async sync(cycle, { upsert = {}, del = {} }) {
      const d = read(), cd = d.data[cycle] = d.data[cycle] || {};
      for (const [t, rows] of Object.entries(upsert)) {
        if (!TABLES[t]) continue;
        cd[t] = cd[t] || {};
        for (const r of rows) cd[t][r[TABLES[t]]] = { ...(cd[t][r[TABLES[t]]] || {}), ...r };
      }
      for (const [t, ids] of Object.entries(del)) {
        if (!TABLES[t] || !cd[t]) continue;
        for (const id of ids) delete cd[t][id];
      }
      write(d);
    },
    async reset() { write({ cycles: {}, data: {}, members: [], invites: [] }); }
  };
}

function createStore() {
  // The server key (service role / secret) is used when it is set: then the database can be closed to the public key.
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;
  if (url && key && process.env.DB !== 'local') return supabaseStore(url, key);
  return localStore(process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'local-db.json'));   // DATA_FILE: used by the tests
}

module.exports = { createStore, TABLES, CYCLE_FIELDS, okCycle };
