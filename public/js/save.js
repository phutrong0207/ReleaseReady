/* ReleaseReady · save.js
   Saving: the state is turned into database rows (snapshot), and only the rows that changed are sent to the server (diff, persist). */
'use strict';

const TABLES = ['testers', 'steps', 'results', 'feedback', 'messages', 'notifications', 'decisions', 'group_decisions', 'tickets', 'drafts', 'settings', 'chat_messages'];
let LAST = {}, syncTimer = null, syncing = false;
function snapshot() {
  const o = {}; TABLES.forEach(t => o[t] = {});
  S.testers.forEach((t, i) => o.testers[t.name] = { id: t.name, name: t.name, position: i });
  S.script.forEach((s, i) => o.steps[s.step] = { id: s.step, scenario: s.scen, screen: s.screen || '', action: s.act, expected: s.exp, position: i, assigned: s.who.slice() });
  Object.entries(S.res).forEach(([k, r]) => {
    if (!r.saved) return;
    const [tester, st] = k.split('|');
    o.results[k] = { id: k, tester, step: st, result: r.r, screenshot: !!r.shot, env: r.env || '', screenshot_data: r.shot || null };
    r.items.forEach(i => {
      o.feedback[i.id] = { id: i.id, result_id: k, tester, step: st, category: i.cat, body: i.text, is_primary: !!i.primary, seq: i.seq || 0, needs_detail: !!i.thin, edited_at: i.edited || null };
      i.thread.forEach((m, n) => o.messages[m.id] = { id: m.id, feedback_id: i.id, sender: m.from, body: m.text, sent_at: m.at, position: n, image: m.img || null });
    });
  });
  S.notes.forEach(n => o.notifications[n.id] = { id: n.id, recipient: n.to, kind: n.kind, body: n.text, ref: n.ref || {}, sent_at: n.at, is_read: !!n.read, position: n.pos || 0 });
  const ids = new Set([...Object.keys(S.sel), ...Object.keys(S.mem), ...Object.keys(S.known), ...Object.keys(S.idea), ...Object.keys(S.checked), ...Object.keys(S.sent), ...Object.keys(S.fix), ...Object.keys(S.appr)]);
  ids.forEach(id => o.decisions[id] = { feedback_id: id, member: S.mem[id] || null, known: S.known[id] || null, known_ticket: S.knownT[id] || null, idea: S.idea[id] || null, selected: S.sel[id] === undefined ? null : !!S.sel[id], checked: !!S.checked[id], sent_text: S.sent[id] || null, needs_correction: !!S.fix[id], approved: S.appr[id] || null });
  Object.entries(S.chats).forEach(([pid, list]) => list.forEach((m, n) => o.chat_messages[m.id] = { id: m.id, problem_id: pid, sender: m.from, body: m.text, sent_at: m.at, position: n, image: m.img || null }));
  Object.entries(S.groups).forEach(([a, m]) => { if (m === true || m === false) o.group_decisions[a] = { anchor_id: a, merged: m }; });
  const pidOf = {}; Object.entries(S.ptk).forEach(([pid, key]) => pidOf[key] = pid);
  S.tickets.forEach(t => o.tickets[t.key] = { key: t.key, summary: t.summary, type: t.type, priority: t.priority, epic: t.epic, status: t.status, source: t.src, links: t.links || 0, reopened: !!t.reopened, problem_id: pidOf[t.key] || null, details: t.d || null, evidence: t.ev || null, position: t.seq || 0 });
  Object.entries(S.drafts).forEach(([pid, f]) => o.drafts[pid] = { problem_id: pid, fields: f });
  const set = { memG: S.memG || {}, gkNo: S.gkNo || {}, aiDup: S.aiDup && S.aiDup.at ? { sig: S.aiDup.sig, pairs: S.aiDup.pairs, known: S.aiDup.known, ids: S.aiDup.ids || [], at: S.aiDup.at } : null, appName: S.appName, completed: S.completed, nextKey: S.nextKey, seq: S.seq, npos: S.npos, sumSent: S.sumSent, ended: S.ended, jiraProject: S.jiraProject || '', jiraDone: !!S.jiraDone, jiraNo: S.jiraNo || {}, jiraAt: S.jiraAt || null };
  Object.entries(set).forEach(([k, v]) => o.settings[k] = { key: k, value: v });
  return o;
}
function hydrate(tb) {
  const by = (rows, f) => (rows || []).slice().sort((a, b) => (a[f] || 0) - (b[f] || 0));
  const st = {}; (tb.settings || []).forEach(r => st[r.key] = r.value);
  S.memG = st.memG || {}; S.gkNo = st.gkNo || {}; S.aiDup = st.aiDup && st.aiDup.sig ? Object.assign({ status: 'done' }, st.aiDup) : null; S.appName = st.appName || ''; S.completed = st.completed || {}; S.nextKey = st.nextKey || 1; S.seq = st.seq || 0; S.npos = st.npos || 0; S.sumSent = st.sumSent || {}; S.ended = st.ended || null; S.jiraProject = st.jiraProject || ''; S.jiraDone = !!st.jiraDone; S.jiraNo = st.jiraNo || {}; S.jiraAt = st.jiraAt || null;
  S.testers = by(tb.testers, 'position').map(r => ({ name: r.name }));
  S.script = by(tb.steps, 'position').map(r => ({ step: r.id, scen: r.scenario, screen: r.screen || '', act: r.action, exp: r.expected, who: r.assigned || [] }));
  const msgs = {}; by(tb.messages, 'position').forEach(m => (msgs[m.feedback_id] = msgs[m.feedback_id] || []).push({ id: m.id, from: m.sender, text: m.body, at: m.sent_at, img: m.image || '' }));
  const items = {}; by(tb.feedback, 'seq').forEach(f => (items[f.result_id] = items[f.result_id] || []).push({ id: f.id, cat: f.category, text: f.body, primary: f.is_primary, seq: f.seq, thin: !!f.needs_detail, edited: f.edited_at || null, thread: msgs[f.id] || [] }));
  S.res = {}; (tb.results || []).forEach(r => S.res[r.id] = { r: r.result, shot: r.screenshot_data || '', env: r.env || '', saved: true, items: (items[r.id] || []).sort((a, b) => (b.primary ? 1 : 0) - (a.primary ? 1 : 0) || a.seq - b.seq) });
  S.notes = (tb.notifications || []).map(n => ({ id: n.id, to: n.recipient, kind: n.kind, text: n.body, ref: n.ref || {}, at: n.sent_at, read: n.is_read, pos: n.position })).sort((a, b) => b.pos - a.pos);
  S.sel = {}; S.mem = {}; S.known = {}; S.knownT = {}; S.idea = {}; S.checked = {}; S.sent = {}; S.fix = {}; S.appr = {};
  (tb.decisions || []).forEach(d => {
    const id = d.feedback_id;
    if (d.selected !== null && d.selected !== undefined) S.sel[id] = d.selected;
    if (d.member) S.mem[id] = d.member; if (d.known) S.known[id] = d.known; if (d.known_ticket) S.knownT[id] = d.known_ticket;
    if (d.idea) S.idea[id] = d.idea; if (d.checked) S.checked[id] = true; if (d.sent_text) S.sent[id] = d.sent_text; if (d.needs_correction) S.fix[id] = true; if (d.approved) S.appr[id] = d.approved;
  });
  S.groups = {}; (tb.group_decisions || []).forEach(g => { if (g.merged === true || g.merged === false) S.groups[g.anchor_id] = g.merged; });
  S.ptk = {}; S.tickets = by(tb.tickets, 'position').reverse().sort((a, b) => (b.position || 0) - (a.position || 0) || keyCmp(b.key, a.key)).map(t => { if (t.problem_id) S.ptk[t.problem_id] = t.key; return { key: t.key, summary: t.summary, type: t.type, priority: t.priority, epic: t.epic, status: t.status, src: t.source, links: t.links, reopened: t.reopened, d: t.details || null, ev: t.evidence || null, seq: t.position || 0 }; });
  S.drafts = {}; (tb.drafts || []).forEach(d => S.drafts[d.problem_id] = d.fields);
  S.chats = {}; by(tb.chat_messages, 'position').forEach(m => (S.chats[m.problem_id] = S.chats[m.problem_id] || []).push({ id: m.id, from: m.sender, text: m.body, at: m.sent_at, img: m.image || '' }));
  Object.keys(S.chats).forEach(pid => { if (!/^[ci]:/.test(pid)) return; const it = itemById(pid.slice(2)); if (!it) return;
    S.chats[pid].forEach(m => it.thread.push({ id: m.id, from: m.from === 'manager' ? 'manager' : 'tester', text: m.text, at: m.at, img: m.img })); delete S.chats[pid]; });
}
let EDITS = 0;   // counts local changes, so a slow background load never overwrites something done meanwhile
function schedulePersist() { if (S.boot !== 'ready') return; EDITS++; clearTimeout(syncTimer); syncTimer = setTimeout(persist, 250); }
function diff() {
  const snap = snapshot(), up = {}, del = {}; let any = false;
  TABLES.forEach(t => {
    const cur = snap[t], prev = LAST[t] || {};
    Object.keys(cur).forEach(id => { if (JSON.stringify(cur[id]) !== prev[id]) { (up[t] = up[t] || []).push(cur[id]); any = true; } });
    Object.keys(prev).forEach(id => { if (!(id in cur)) { (del[t] = del[t] || []).push(id); any = true; } });
  });
  return { snap, up, del, any };
}
const stringified = snap => { const o = {}; TABLES.forEach(t => { o[t] = {}; Object.entries(snap[t]).forEach(([id, r]) => o[t][id] = JSON.stringify(r)); }); return o; };
async function persist() {
  if (S.boot !== 'ready' || !CY.cur) return;   // nothing open: nothing to save (and never leave "saving" stuck on)
  if (syncing) { syncTimer = setTimeout(persist, 300); return; }
  if (CY.creating) { try { await CY.creating; } catch (e) { /* the save below reports it */ } }   // a new test cycle must exist before its data
  const { snap, up, del, any } = diff();
  if (!any) return setSave('saved');
  syncing = true; setSave('saving');
  try { await api('/api/data/sync', { cycle: CY.cur, upsert: up, delete: del }); LAST = stringified(snap); setSave('saved'); saveStats(); }
  catch (e) { console.error(e); setSave('error'); syncTimer = setTimeout(persist, 3000); }
  finally { syncing = false; }
}
// Save everything before leaving a test cycle: messages still waiting to send go now, and the last changes are written.
async function flushCycle() {
  if (S.boot !== 'ready' || !CY.cur) return true;
  clearTimeout(syncTimer);
  Object.keys(S.pending).forEach(cid => deliver(cid));
  for (let i = 0; i < 100 && syncing; i++) await new Promise(r => setTimeout(r, 100));   // let a save that is running finish
  for (let i = 0; i < 3; i++) { await persist(); if (!diff().any) return true; await new Promise(r => setTimeout(r, 500)); }
  return !diff().any;
}
function setSave(s) { S.saveState = s; const el = document.getElementById('savestate'); if (el) { el.textContent = { saved: 'All changes saved', saving: 'Saving…', error: 'Could not save. Retrying…' }[s]; el.className = 'savestate ' + s; } }
const typing = () => { const a = document.activeElement; return !!(a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT')); };
