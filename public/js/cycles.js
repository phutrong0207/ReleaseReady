/* ReleaseReady · cycles.js
   Test cycles: loading the list, opening and leaving one, the home screen notifications, and checking for changes every few seconds. */
'use strict';

async function loadCycles() { CY.list = ((await api('/api/cycles')).cycles || []); }
function saveCycle(c) { const i = CY.list.findIndex(x => x.id === c.id); if (i >= 0) CY.list[i] = { ...CY.list[i], ...c }; else CY.list.push(c); return api('/api/cycles/save', { cycle: CY.list.find(x => x.id === c.id) }).catch(e => { console.error(e); toast('Could not save the test cycle. Check the connection.'); }); }
function cycleStats() {
  const steps = S.script.reduce((a, x) => a + x.who.length, 0), done = S.script.reduce((a, x) => a + x.who.filter(t => isDone(t, x.step)).length, 0);
  return { testers: S.testers.length, steps, done, comments: comments().length, tickets: S.tickets.length, waiting: pendingTriage() };
}
function saveStats() { const c = curCycle(); if (!c) return; const st = cycleStats(), app = S.appName || '', people = testers(); if (JSON.stringify(c.stats) !== JSON.stringify(st) || c.app !== app || JSON.stringify(c.people || []) !== JSON.stringify(people)) saveCycle({ id: c.id, stats: st, app, people }); }
// Notifications for the person on the home screen, from every test cycle.
const homeWho = () => S.role === 'manager' ? 'manager' : (S.me || CY.me);
async function loadNotes() {
  if (REAL()) { CY.notes = (await api('/api/notes?view=all')).notes || []; return; }
  if (CFG.auth) { CY.notes = (await api('/api/notes?view=' + S.role + (S.role === 'tester' && CY.me ? '&as=' + encodeURIComponent(CY.me) : ''))).notes || []; return; }
  const to = homeWho(); CY.notes = to ? ((await api('/api/notes?to=' + encodeURIComponent(to))).notes || []) : [];
}
// With login (not the demo), one home for every test cycle, each with your role in it. No interface switch.
const REAL = () => CFG.auth && !!ME && !ME.demo;
const roleTag = c => REAL() && c && c.role ? `<span class="roletag">(${c.role === 'tester' ? 'Tester' : 'Manager'})</span>` : '';
// With login, each test cycle says your role in it. A UAT manager can also preview the tester interface as one of their testers (CY.me).
const mgrCycles = () => CFG.auth ? CY.list.filter(c => c.role === 'manager') : CY.list;
const testCycles = () => CFG.auth ? CY.list.filter(c => c.role === 'tester') : [];
const isMgr = () => !CFG.auth || CY.list.some(c => c.role === 'manager') || !testCycles().length;
const allTesters = () => [...new Set(mgrCycles().flatMap(c => c.people || []))];
const myCycles = () => CFG.auth && !CY.me ? testCycles() : mgrCycles().filter(c => (c.people || []).includes(CY.me));
const myName = () => CY.me || ((testCycles()[0] || {}).me) || '';
async function openCycle(id) {
  if (!(await flushCycle())) { toast('Could not save your last changes. Check the connection, then try again.'); return; }
  const c = CY.list.find(x => x.id === id); if (!c) return;
  const role = REAL() ? (c.role === 'tester' ? 'tester' : 'manager') : CFG.auth && c.role === 'tester' ? 'tester' : S.role;
  S = freshState(); S.role = role; S.boot = 'loading'; CY.cur = id; LAST = {}; render();
  try {
    const { tables } = await api('/api/data?cycle=' + encodeURIComponent(id));
    hydrate(tables); LAST = stringified(snapshot());
    S.ended = c.status === 'completed' ? (S.ended || c.ended || stamp()) : null;   // the cycle list decides whether it is completed
    S.boot = 'ready'; S.sec = !S.script.length ? 1 : 2; if (S.role === 'tester') S.me = (CFG.auth && c.role === 'tester' ? c.me : null) || CY.me;
  } catch (e) { S.boot = 'error'; S.bootErr = e.message; }
  render();
}
const stripCycle = n => { const { cycle, ...r } = n; void cycle; return r; };
// Open a notification from the first screen: mark it read, open its test cycle, go to the comment or chat it is about.
async function openHomeNote(cy, id) {
  if (S.boot === 'ready' && cy === CY.cur) { S.updOpen = false; A.openNote({ dataset: { v: id } }); render(); return; }
  const n = CY.notes.find(x => x.cycle === cy && x.id === id); if (!n) return;
  if (!n.is_read) { n.is_read = true; try { await api('/api/notes/read', { items: [{ cycle: cy, id, row: stripCycle(n) }] }); } catch (e) { /* still open it */ } }
  await openCycle(cy); if (S.boot !== 'ready') return;
  const sn = S.notes.find(x => x.id === id); if (sn) { sn.read = true; LAST = stringified(snapshot()); A.openNote({ dataset: { v: id } }); }
  render();
}
async function goHome() {
  if (!(await flushCycle())) { toast('Could not save your last changes. Check the connection, then try again.'); render(); return; }
  Object.values(S.pending).forEach(p => clearTimeout(p.timer));
  const role = S.role; S = freshState(); S.role = role; S.boot = 'home'; CY.cur = null; LAST = {};
  try { await Promise.all([loadCycles(), loadNotes()]); } catch (e) { /* keep the list we have */ }
  render();
}
// After logging in (or on opening the app with a session): your test cycles, and the interface for your role
async function afterLogin() {
  S.boot = 'loading'; render();
  try {
    if (CFG.auth) { ME = (await api('/api/me')).user; if (SES) saveSes({ ...SES, user: ME }); }
    if (REAL()) { await Promise.all([loadCycles(), loadNotes()]); }   // both at once: they do not depend on each other
    else { await loadCycles(); S.role = isMgr() ? 'manager' : 'tester'; CY.me = null; await loadNotes(); }
    S.htab = null; S.boot = 'home';
  } catch (e) { if (S.boot === 'auth') return; S.boot = 'error'; S.bootErr = e.message; }
  render();
}
// Pick up changes made in other browsers (e.g. a tester on another computer)
setInterval(async () => {
  if (S.boot === 'home' && !document.hidden && !typing()) { const before = JSON.stringify([CY.list, CY.notes]); try { await Promise.all([loadCycles(), loadNotes()]); } catch (e) { return; } if (S.boot === 'home' && JSON.stringify([CY.list, CY.notes]) !== before) render(); return; }
  if (S.boot !== 'ready' || document.hidden || syncing || typing() || Object.keys(S.pending).length) return;
  if (diff().any) return;
  const edits = EDITS;
  try {
    const cy = CY.cur, { tables } = await api('/api/data?cycle=' + encodeURIComponent(cy));
    try { await loadCycles(); } catch (e) { /* keep the list we have */ }
    if (cy !== CY.cur || S.boot !== 'ready' || EDITS !== edits || syncing || diff().any || Object.keys(S.pending).length) return;   // something changed while loading: keep it
    const keep = S; const before = JSON.stringify(LAST);
    hydrate(tables); { const c = curCycle(); if (c) S.ended = c.status === 'completed' ? (S.ended || c.ended || stamp()) : null; } const snap = snapshot(); const after = stringified(snap);
    if (!curCycle()) { goHome(); return; }   // the test cycle was deleted elsewhere
    const c = curCycle(); S.ended = c.status === 'completed' ? (S.ended || c.ended || stamp()) : null;
    if (JSON.stringify(after) !== before) { LAST = after; render(); }
    void keep;
  } catch (e) { /* offline: try again next time */ }
}, 8000);
