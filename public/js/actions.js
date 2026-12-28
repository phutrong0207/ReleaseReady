/* ReleaseReady · actions.js
   Everything a click can do: the A map of actions, picked by the data-a attribute of the clicked element. */
'use strict';

const val = id => (document.getElementById(id) || {}).value || '';
async function resizeImage(file, max = 1000, q = 0.72) {
  const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const scale = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', q);
}
const A = {
  jiraExport: async () => { const x = jiraCSV(); if (!x.n) { toast('No tickets to export yet.'); return; } const r = await offerFile(`releaseready-jira-${(appName() || 'uat').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, x.text); toast(r === 'saved' ? `${x.n} ticket${x.n !== 1 ? 's' : ''} exported for Jira` : r === 'declined' ? 'Export cancelled' : 'The file could not be saved here.'); return 'keep'; },
  role: e => { S.panel = null; const v = e.dataset.v; if (v === S.role) return; CY.openG = {};
    if (v === 'tester') { CY.me = null; S.role = 'tester'; S.me = null; goHome(); return 'keep'; }   // testers always start by saying who they are
    S.role = 'manager'; S.me = null; if (S.boot === 'home') { S.htab = null; loadNotes().then(render); } window.scrollTo({ top: 0 }); },
  login: e => { CY.me = e.dataset.v; CY.openG = {}; S.htab = 'prog'; loadNotes().then(render); },
  openStep: e => { S.openStep = e.dataset.k; },
  hideGuide: e => { S.hideGuide[e.dataset.v] = true; },
  showGuide: e => { delete S.hideGuide[e.dataset.v]; },
  logout: () => { CY.me = null; CY.notes = []; goHome(); return 'keep'; },
  previewPick: () => { S.previewPick = true; },
  authMode: e => { S.auth = { mode: e.dataset.v, email: (S.auth || {}).email || '' }; },
  authDemo: async () => {
    S.auth.busy = true; S.auth.err = ''; render();
    try { saveSes(await api('/api/demo/start', {})); await afterLogin(); toast('Your demo copy is ready'); }
    catch (e) { S.auth.busy = false; S.auth.err = e.message; render(); }
    return 'keep';
  },
  signOut: async () => {
    if (S.boot === 'ready' && !(await flushCycle())) { toast('Could not save your last changes. Check the connection, then try again.'); return 'keep'; }
    const t = SES; try { if (t) await api('/api/auth/logout', {}); } catch (e) { /* the session ends here anyway */ }
    loggedOut(ME && ME.demo ? 'You left the demo. Your copy is kept for 7 days on this browser.' : 'You have logged out.'); return 'keep';
  },
  accessOpen: () => { S.access = { loading: true }; render(); loadAccess(); return 'keep'; },
  accessClose: () => { S.access = null; },
  accessInvite: async () => {
    const a = S.access, email = ((document.getElementById('ac-email') || {}).value || '').trim(), rv = (document.getElementById('ac-role') || {}).value || 'tester';
    const nm = ((document.getElementById('ac-name') || {}).value || '').trim().replace(/\s+/g, ' ');
    a.email = email; a.name = nm; a.msg = '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { a.msg = 'Enter their email address.'; render(); return 'keep'; }
    if (rv === 'tester' && !nm) { a.msg = 'Enter the tester\'s name, as it should appear in the test script.'; render(); return 'keep'; }
    if (rv === 'tester' && (nm.includes('|') || nm.toLowerCase() === 'manager')) { a.msg = 'That name cannot be used. Try another.'; render(); return 'keep'; }
    const body = { cycle: CY.cur, email, role: rv === 'manager' ? 'manager' : 'tester', tester: rv === 'tester' ? nm : null };
    a.busy = true; render();
    try {
      const j = await api('/api/access/invite', body);
      const who = body.role === 'manager' ? 'a UAT manager' : 'tester ' + body.tester;
      S.access.email = ''; S.access.name = '';
      if (j.tester && !testers().includes(j.tester)) S.testers.push({ name: j.tester });   // the server added them to the test script; show it here too
      await loadAccess(j.joined ? `${email} is now ${who}.` : j.emailed === true ? `Invite sent to ${email} as ${who}.` : j.emailed === 'later' ? `Saved, but the email could not be sent right now (too many emails this hour). ${email} can use "Forgot your password?" later, or log in if they have an account.` : `${email} already has an account. The test cycle appears for them the next time they log in.`);
    } catch (e) { S.access.busy = false; S.access.msg = e.message; render(); }
    return 'keep';
  },
  accessRemove: async e => {
    const d = e.dataset;
    try { await api('/api/access/remove', { cycle: CY.cur, ...(d.u ? { user_id: d.u } : { email: d.e }) }); await loadAccess(d.u ? 'Removed. They can no longer open this test cycle.' : 'Invite cancelled.'); }
    catch (err) { S.access.msg = err.message; render(); }
    return 'keep';
  },
  homeNote: e => { openHomeNote(e.dataset.c, e.dataset.v); return 'keep'; },
  togUpd: () => { S.updOpen = !S.updOpen; if (S.updOpen) { if (CY.cur) CY.openG[CY.cur] = true; loadNotes().then(render).catch(() => {}); } },
  togG: e => { const v = e.dataset.v; if (CY.openG[v]) delete CY.openG[v]; else CY.openG[v] = true; },
  togInbox: () => { S.inboxOpen = !S.inboxOpen; },
  togMChats: () => { S.mchatsOpen = !S.mchatsOpen; },
  homeReadAll: () => { if (S.boot === 'ready' && CY.cur) S.notes.filter(n => n.to === homeWho()).forEach(n => { n.read = true; });
    const items = CY.notes.filter(n => !n.is_read && !(S.boot === 'ready' && n.cycle === CY.cur)).map(n => ({ cycle: n.cycle, id: n.id, row: stripCycle(n) })); CY.notes.forEach(n => { n.is_read = true; }); api('/api/notes/read', { items }).catch(() => {}); },
  ttab: e => { S.ttab = e.dataset.v; },
  sec: e => { S.sec = +e.dataset.v; window.scrollTo({ top: 0 }); setTimeout(autoJira, 0); },
  trendGo: e => { S.sec = 2; S.mtester = e.dataset.t; S.focus = null; window.scrollTo({ top: 0 }); },
  askReset: () => { S.confirmReset = true; },
  cancelReset: () => { S.confirmReset = false; },
  doReset: async () => {
    Object.values(S.pending).forEach(p => clearTimeout(p.timer)); clearTimeout(syncTimer);
    if (CFG.auth) {   // the demo: delete this copy and start a fresh one
      try { await api('/api/data/reset', {}); saveSes(await api('/api/demo/start', {})); } catch (e) { toast(e.message || 'Could not start again. Try again in a moment.'); return; }
      LAST = {}; S = freshState(); CY = { list: [], cur: null, me: null, notes: [], openG: {} }; await afterLogin(); toast('Fresh demo copy ready'); return 'keep';
    }
    try { await api('/api/data/reset', {}); } catch (e) { toast('Could not delete the data. Check the server.'); return; }
    const role = S.role; S = freshState(); S.role = role; LAST = {}; CY = { list: [], cur: null, me: null, notes: [], openG: {} }; S.boot = 'home'; S.htab = 'new'; render(); toast('All test cycles deleted. Add a new test cycle to start again.');
  },
  goHome: () => { goHome(); return 'keep'; },
  openCycle: e => { openCycle(e.dataset.v); return 'keep'; },
  htab: e => { S.htab = e.dataset.v; },
  reopenFromHome: e => { const c = CY.list.find(x => x.id === e.dataset.v); if (!c) return; saveCycle({ id: c.id, status: 'active', ended: null }); S.htab = 'prog'; toast(`"${c.name}" is back in Test cycles in progress.`); },
  retryBoot: () => { boot(); },
  suStart: () => {
    const names = CFG.auth ? [] : S.setup.names.map(n => n.trim());   // with login, testers join through invites
    if (names.some(n => !n)) { S.setup.err = 'Please enter a name for every tester.'; return; }
    if (new Set(names.map(n => n.toLowerCase())).size !== names.length) { S.setup.err = 'Each tester needs a different name.'; return; }
    if (names.some(n => n.includes('|'))) { S.setup.err = 'Names cannot contain the | character.'; return; }
    const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), n = CY.list.length + 1;
    const name = (S.setup.cname || '').trim() || 'Test cycle ' + n, pos = Math.max(0, ...CY.list.map(c => c.position || 0)) + 1;
    const app = S.setup.app.trim(), role = 'manager';
    S = freshState(); S.role = role; CY.cur = id; LAST = {};
    S.testers = names.map(name => ({ name })); S.appName = app; S.boot = 'ready'; S.sec = 1;
    CY.creating = saveCycle({ id, name, app, status: 'active', created: stamp(), ended: null, stats: null, position: pos, role: 'manager' }).finally(() => { CY.creating = null; });
    toast(`"${name}" is set up. Now add the test steps.`);
  },
  addTester: () => { const n = val('nt-name').trim(); if (!n || n.includes('|') || testers().some(t => t.toLowerCase() === n.toLowerCase())) { toast(n ? 'That name is already used or not allowed.' : 'Type a name first.'); return; } S.testers.push({ name: n }); toast(n + ' added'); },
  assign: e => { const s = S.script[+e.dataset.i], t = e.dataset.t, adding = !s.who.includes(t); s.who = adding ? [...s.who, t] : s.who.filter(x => x !== t); stepNote(s, t, adding); },
  delStep: e => { S.script.splice(+e.dataset.i, 1); },
  addStep: () => {
    const sc = val('ns-scen').trim(), screen = val('ns-screen').trim(), act = val('ns-act').trim(), ex = val('ns-exp').trim();
    if (!sc || !act || !ex) { const el = document.getElementById('ns-err'); if (el) el.textContent = 'Scenario, action and expected result are needed.'; return 'keep'; }
    const scens = [...new Set(S.script.map(s => s.scen))], exist = scens.find(s => s.toLowerCase() === sc.toLowerCase()), scen = exist || sc;
    const idx = (exist ? scens.indexOf(exist) : scens.length) + 1, same = S.script.filter(s => s.scen === scen);
    let n = same.length + 1, id = idx + '.' + n; while (S.script.some(s => s.step === id)) id = idx + '.' + (++n);
    const at = same.length ? S.script.indexOf(same[same.length - 1]) + 1 : S.script.length;
    S.script.splice(at, 0, { step: id, scen, screen, act, exp: ex, who: [] });
    toast('Step ' + id + ' added. Click names to assign testers.');
  },
  mtester: e => { S.mtester = e.dataset.v; },
  askEnd: () => { S.confirmEnd = true; },
  cancelEnd: () => { S.confirmEnd = false; },
  endCycle: () => { S.confirmEnd = false; if (S.ended) return; const who = testers().filter(t => assigned(t).length); who.forEach(t => { const m = summaryFor(t); S.sumSent[t] = m; notify(t, 'update', m, {}); }); S.ended = stamp(); saveCycle({ id: CY.cur, status: 'completed', ended: S.ended }); toast('Test cycle ended and moved to Completed test cycles. Thank-you summaries sent to ' + (who.join(', ') || 'no one') + '.'); },
  reopenCycle: () => { S.ended = null; saveCycle({ id: CY.cur, status: 'active', ended: null }); toast('Test cycle reopened. End it again when testing is over to send updated thank-yous.'); },
  setR: e => { S.ui[e.dataset.k].r = e.dataset.v; },
  saveAnyway: e => { const kind = e.dataset.f, k = e.dataset.k; if (!(kind === 'p' ? S.ui[k] : kind === 'e' ? S.ue[k] : S.ux[k])) return; commit(kind, k, thinFor(kind, k)); },
  keepSave: e => { const kind = e.dataset.f, k = e.dataset.k; if (!(kind === 'p' ? S.ui[k] : kind === 'e' ? S.ue[k] : S.ux[k])) return; commit(kind, k, thinFor(kind, k)); },
  aiDupRetry: () => { runAiDup(true); return 'keep'; },
  askDelC: e => { S.delAsk = e.dataset.k; },
  cancelDelC: () => { S.delAsk = null; },
  delC: e => { const ok = deleteItem(e.dataset.k); S.delAsk = null; toast(ok ? 'Comment deleted. The UAT manager has been told.' : 'This comment cannot be deleted.'); },
  editC: e => { const it = itemById(e.dataset.k); if (!it) return; S.ue[e.dataset.k] = { text: it.text, cat: it.cat, primary: !!it.primary, orig: it.text }; S.focusInput = 'e-' + e.dataset.k; },
  cancelE: e => { delete S.ue[e.dataset.k]; delete S.ai['e:' + e.dataset.k]; },
  saveE: e => { const k = e.dataset.k; if (!S.ue[k]) return 'keep'; if ((S.ue[k].text || '').trim() === S.ue[k].orig) { delete S.ue[k]; toast('No changes to save.'); return; } if (canSave('e', k)) trySave('e', k); return 'keep'; },
  toPass: e => { const u = S.ui[e.dataset.k]; u.r = 'pass'; u.text = ''; },
  toFail: e => { const k = e.dataset.k, thin = thinFor('x', k); S.res[k].r = 'fail'; S.ux[k].primary = true; S.ux[k].cat = 'bug'; commit('x', k, thin); },
  basicCheck: e => { useBasic(e.dataset.f, e.dataset.k); },
  shotClear: e => { S.ui[e.dataset.k].shot = ''; },
  saveStep: e => { const k = e.dataset.k; if (canSave('p', k)) trySave('p', k); return 'keep'; },
  openX: e => { S.ux[e.dataset.k] = { open: true, cat: 'bug', text: '' }; },
  closeX: e => { delete S.ux[e.dataset.k]; },
  xcat: e => { S.ux[e.dataset.k].cat = e.dataset.v; },
  saveX: e => { const k = e.dataset.k; if (canSave('x', k)) trySave('x', k); return 'keep'; },
  openNote: e => { const n = S.notes.find(x => x.id === e.dataset.v); if (!n) return; n.read = true;
    if (n.ref.room) { if (n.to === 'manager') S.sec = 4; S.panel = { t: 'room', k: n.ref.room }; return; }   // older group-chat notifications
    if (n.ref.cid && (n.kind === 'question' || n.kind === 'reply')) S.panel = { t: 'thread', k: n.ref.cid };
    if (n.to === 'manager') { if (n.ref.tester) { S.sec = 2; S.mtester = n.ref.tester; S.focus = n.ref.cid || null; } }
    else { S.ttab = 'script'; S.focus = n.ref.cid || null; if (n.ref.cid) { const [t, s] = n.ref.cid.split('|'); S.openStep = t + '|' + s; } else if (n.ref.step && S.script.some(x => x.step === n.ref.step && x.who.includes(n.to))) S.openStep = n.to + '|' + n.ref.step; } },
  readAll: e => { S.notes.filter(n => n.to === e.dataset.v).forEach(n => n.read = true); },
  merge: e => { const g = triage().groups.find(x => x.anchor === e.dataset.g); if (!g) return; S.groups[g.anchor] = true; S.memG = S.memG || {}; g.members.forEach(c => { S.memG[c.id] = g.anchor; }); g.members.forEach(c => S.mem[c.id] = S.sel[c.id] ? 'in' : 'out'); const ins = g.members.filter(c => S.mem[c.id] === 'in'); g.members.forEach(c => tell(c.id, S.mem[c.id] === 'in' ? withCredit(MSG.merged(c, ins.length), c, ins) : withCredit(MSG.separate(c), c))); toast('Merged into one comment. Approve it when you are ready. Unticked comments are now separate comments.'); },
  noMerge: e => { const g = triage().groups.find(x => x.anchor === e.dataset.g); if (!g) return; S.groups[g.anchor] = false; g.members.forEach(c => tell(c.id, withCredit(MSG.separate(c), c))); toast('Kept separate. Messages send in 10 s (Undo to stop)'); },
  undoMerge: e => { const g0 = triage().groups.find(x => x.anchor === e.dataset.g); if (!g0) return; const mg = S.memG || {}, g = { anchor: g0.anchor, members: g0.members.concat(comments().filter(c => mg[c.id] === g0.anchor && !g0.members.includes(c))) }; const quiet = g.members.map(c => revoke(c.id)).every(Boolean); delete S.groups[g.anchor]; delete S.appr['g:' + g.anchor]; g.members.forEach(c => { delete S.mem[c.id]; delete S.appr[c.id]; if (S.memG) delete S.memG[c.id]; }); delete S.drafts['g:' + g.anchor]; toast(quiet ? 'Undone. No message was sent.' : 'Decision reopened. A correction is sent when you decide again.'); },
  memIn: e => { const T = triage(), g = T.groups.find(x => x.anchor === e.dataset.g), c = g && g.members.find(x => x.id === e.dataset.k); if (!c) return; S.mem[c.id] = 'in'; S.memG = S.memG || {}; g.members.forEach(m => { if (S.mem[m.id] && !S.memG[m.id]) S.memG[m.id] = g.anchor; }); S.memG[c.id] = g.anchor; const n = g.members.filter(x => S.mem[x.id] === 'in').length, k = S.ptk['g:' + g.anchor];
    if (k) { const t = S.tickets.find(t => t.key === k); if (t) { t.links++; t.ev = [...(t.ev || []), { id: c.id, tester: c.tester, step: c.step, text: c.text }]; } tell(c.id, withCredit(MSG.merged(c, n) + ' It is part of ticket ' + k + '.', c), true); } else tell(c.id, withCredit(MSG.merged(c, n), c), true); toast(c.tester + ' told'); },
  memOut: e => { const g = triage().groups.find(x => x.anchor === e.dataset.g), c = g && g.members.find(x => x.id === e.dataset.k); if (!c) return; S.mem[c.id] = 'out'; S.memG = S.memG || {}; g.members.forEach(m => { if (S.mem[m.id] && !S.memG[m.id]) S.memG[m.id] = g.anchor; }); S.memG[c.id] = g.anchor; tell(c.id, withCredit(MSG.separate(c), c), true); toast(c.tester + ' told'); },
  gKnownUndo: e => { const a = e.dataset.g, key = e.dataset.t; const ids = Object.keys(S.memG || {}).filter(id => S.memG[id] === a && S.known[id] && S.knownT[id] === key);
    ids.forEach(id => A.known({ dataset: { k: id, v: '', t: key } })); toast('Link undone. The merged comment is back in Bugs and comments.'); },
  gKnown: e => { const g = triage().groups.find(x => x.anchor === e.dataset.g), key = e.dataset.t; if (!g) return;
    if (e.dataset.v === 'new') { S.gkNo = Object.assign({}, S.gkNo, { [g.anchor]: key }); toast('Kept as a new problem. You can merge and approve it as usual.'); return; }
    const ms = S.groups[g.anchor] === true ? g.members.filter(c => S.mem[c.id] === 'in') : g.members;
    S.groups[g.anchor] = true; S.memG = S.memG || {}; ms.forEach(c => { S.mem[c.id] = 'in'; S.memG[c.id] = g.anchor; });   // one merged comment, linked as a whole
    ms.forEach(c => { if (!S.known[c.id]) A.known({ dataset: { k: c.id, v: 'link', t: key } }); });
    toast(`Linked ${ms.length} comment${ms.length > 1 ? 's' : ''} to ${key}. Messages send in 10 s (click Undo to stop them).`); },
  known: e => { const k = e.dataset.k, v = e.dataset.v, key = e.dataset.t, c = comments().find(x => x.id === k), t = S.tickets.find(x => x.key === key); if (!c || !t) return;
    if (!v) { const quiet = revoke(k); toast(quiet ? 'Undone. No message was sent.' : 'Decision reopened. A correction is sent when you decide again.'); }
    if (S.known[k] === 'link') { t.links = Math.max(0, t.links - 1); if (t.reopened) { t.status = 'Done'; t.reopened = false; } }
    if (v) { S.known[k] = v; S.knownT[k] = key; } else { delete S.known[k]; delete S.knownT[k]; }
    if (v === 'link') { t.links++; const re = t.status === 'Done'; if (re) { t.status = 'To do'; t.reopened = true; } tell(k, withCredit(MSG.link(c, t, re), c)); toast('Linked to ' + t.key + '. Message to ' + c.tester + ' sends in 10 s'); }
    if (v === 'new') { tell(k, withCredit(MSG.newProb(c), c)); toast('Kept as a new problem. Message to ' + c.tester + ' sends in 10 s'); } },
  idea: e => { const k = e.dataset.k, v = e.dataset.v, c = comments().find(x => x.id === k); if (!c) return;
    if (!v) { delete S.idea[k]; toast(revoke(k) ? 'Undone. No message was sent.' : 'Decision reopened. A correction is sent when you decide again.'); return; }
    S.idea[k] = v; tell(k, withCredit(v === 'add' ? MSG.ideaAdd(c) : v === 'no' ? MSG.ideaNo(c) : MSG.ideaBug(c), c)); toast((v === 'add' ? 'Added to Good ideas. ' : 'Checked. ') + 'Message to ' + c.tester + ' sends in 10 s'); },
  makeTicket: e => { const pid = e.dataset.p, P = problems(), p = [...P.bugs, ...P.ideas].find(x => x.pid === pid); if (!p) return; S.panel = { t: 'thread', k: p.members[0].id }; if (S.drafts[pid]) { S.open = pid; return; } aiDraft(p); },
  openChat: e => { S.openChat[e.dataset.p] = true; S.focusInput = 'ch-' + e.dataset.p; },
  openPanel: e => { S.panel = { t: e.dataset.t, k: e.dataset.k }; S.focusInput = 'pn-input'; },
  closePanel: () => { S.panel = null; },
  zoom: e => { const img = e.querySelector('img'); if (img) S.zoom = img.src; },
  unzoom: () => { S.zoom = null; },
  pimgClear: e => { delete S.panelImg[e.dataset.k]; },
  panelSend: () => { panelSend(); },
  approve: e => { const k = e.dataset.k, v = e.dataset.v;
    if (k.startsWith('g:')) { const g = triage().groups.find(x => x.anchor === k.slice(2)); if (!g) return; const ins = g.members.filter(c => S.mem[c.id] === 'in');
      if (!v) { delete S.appr[k]; const quiet = ins.map(c => revoke(c.id)).every(Boolean); toast(quiet ? 'Undone. No message was sent.' : 'Decision reopened. A correction is sent when you decide again.'); return; }
      S.appr[k] = v; ins.forEach(c => tell(c.id, v === 'yes' ? withCredit(MSG.mergedApproved(c, ins.length), c, ins) : MSG.notApproved(c)));
      toast((v === 'yes' ? 'Merged comment approved and moved to the Ticket Drafter. ' : 'Merged comment not approved. ') + 'Messages send in 10 s'); return; }
    const c = comments().find(x => x.id === k); if (!c) return;
    if (!v) { delete S.appr[k]; toast(revoke(k) ? 'Undone. No message was sent.' : 'Decision reopened. A correction is sent when you decide again.'); return; }
    S.appr[k] = v; tell(k, v === 'yes' ? withCredit(MSG.approved(c, c.thin), c) : MSG.notApproved(c));
    toast((v === 'yes' ? 'Approved and moved to the Ticket Drafter. ' : 'Not approved. ') + 'Message to ' + c.tester + ' sends in 10 s'); },
  askFirst: () => { const q = S.confirm; S.confirm = null; if (!q) return; S.panel = { t: 'thread', k: q.ids[0] }; S.focusInput = 'pn-input'; },
  cancelConfirm: () => { S.confirm = null; },
  f3: e => { S.f3 = S.f3 === e.dataset.v && e.dataset.v !== 'all' ? 'all' : e.dataset.v; },
  f3b: e => { S.f3b = e.dataset.v; },
  tdTog: e => { S.tdOpen = Object.assign({}, S.tdOpen, { [e.dataset.v]: !(S.tdOpen && S.tdOpen[e.dataset.v] === false) ? false : true }); },
  f3reset: () => { S.f3b = 'all'; S.f3 = 'all'; },
  tog3: e => { const v = e.dataset.v; if (S.hide3[v]) delete S.hide3[v]; else S.hide3[v] = true; },
  togAll: e => { if (e.dataset.v === 'show') S.hide3 = {}; else [...new Set([...S.script.map(x => x.scen), ...triage().cs.map(c => step(c.step).scen)])].forEach(v => { S.hide3[v] = true; }); },
  redraft: e => { const pid = e.dataset.p, P = problems(), p = [...P.bugs, ...P.ideas].find(x => x.pid === pid); delete S.drafts[pid]; aiDraft(p, true); },
  basicDraft: e => { const pid = e.dataset.p, P = problems(), p = [...P.bugs, ...P.ideas].find(x => x.pid === pid); if (!p) return; S.drafts[pid] = Object.assign(draft(p), { _src: 'basic', _note: 'Basic draft used because the AI was not available.' }); delete S.drafting[pid]; S.open = pid; },
  stopDraft: e => { const d = S.drafting[e.dataset.p]; if (d && d.ctl) d.ctl.abort(); },
  closeForm: () => { S.open = null; },
  create: e => { const pid = e.dataset.p, d = S.drafts[pid], P = problems(), p = [...P.bugs, ...P.ideas].find(x => x.pid === pid); if (!d || !p) return; const gaps = vagueCheck(d, p).filter(c => !c[1]).map(c => c[0]); if (gaps.length && !e.dataset.force) return; S.anyway = null;
    let key; do { key = 'UAT-' + (S.nextKey++); } while (S.tickets.some(t => t.key === key));
    const fields = { ...d }; delete fields._src; delete fields._note; if (p.kind === 'idea') fields.kind = 'idea'; if (gaps.length) { fields.gaps = gaps; fields.labels = [fields.labels, 'needs-detail'].filter(Boolean).join(', '); }
    S.ptk[pid] = key; S.tickets.unshift({ key, summary: d.summary, type: d.type, priority: d.priority, epic: d.epic, status: 'To do', src: 'UAT', links: 0, d: fields, ev: p.members.map(m => ({ id: m.id, tester: m.tester, step: m.step, text: m.text })), seq: ++S.seq }); S.open = null; delete S.drafts[pid];
    p.members.forEach(m => tell(m.id, p.kind === 'idea' ? MSG.ideaTicket(m, key) : withCredit(MSG.ticket(m, key, d.summary, d.priority), m, p.members), true));
    toast('Ticket ' + key + ' created. ' + [...new Set(p.members.map(m => m.tester))].join(', ') + ' told'); },
  askAnyway: e => { S.anyway = e.dataset.p; },
  jiraPush: async e => {
    const one = e.dataset.v, keys = one ? [one] : S.tickets.filter(t => t.src === 'UAT' && !jiraOf(t)).map(t => t.key);
    const project = (S.jiraProject || (CFG.jira || {}).project || '').toUpperCase();
    if (!/^[A-Z][A-Z0-9_]{1,19}$/.test(project)) { S.jiraMsg = { bad: true, text: 'Enter the Jira project key first, for example UAT (it is the start of every issue key in that project, like UAT-12).' }; return; }
    if (!keys.length) return;
    S.jiraBusy = 'push'; S.jiraMsg = null; render();
    try {
      if (!(await flushCycle())) throw new Error('Your last changes are not saved yet. Check the connection and try again.');   // the server reads the tickets from the database
      const j = await api('/api/jira/push', { cycle: CY.cur, keys, project });
      j.pushed.forEach(p => { const t = S.tickets.find(x => x.key === p.key); if (t) t.d = { ...(t.d || {}), jira: p.jira }; });
      const fresh = j.pushed.filter(p => !p.already);
      const ok = fresh.length ? `${fresh.length} ticket${fresh.length > 1 ? 's' : ''} sent to Jira project ${j.project}: ${fresh.map(p => p.key + ' → ' + p.jira.key).join(', ')}.` : '';
      S.jiraMsg = j.failed.length ? { bad: true, text: [ok, `Not sent: ${j.failed.map(f => f.key + ' (' + f.message + ')').join('; ')}`].filter(Boolean).join(' ') } : { text: ok || 'Already in Jira.' };
      if (fresh.length) { toast(fresh.length === 1 ? `Sent to Jira as ${fresh[0].jira.key}` : `${fresh.length} tickets sent to Jira`); schedulePersist(); }
    } catch (err) { S.jiraMsg = { bad: true, text: err.message }; }
    S.jiraBusy = null; render(); return 'keep';
  },
  jiraSync: () => { jiraAuto = Date.now(); jiraSyncNow(false); return 'keep'; },
  unlinkAsk: e => { S.unlinkAsk = e.dataset.v; },
  unlinkNo: () => { S.unlinkAsk = null; },
  jiraForget: e => {   // forget the Jira issue a ticket was sent to, so it can be sent again (the issue itself stays in Jira)
    const t = S.tickets.find(x => x.key === e.dataset.v); S.unlinkAsk = null; if (!jiraOf(t)) return;
    const k = t.d.jira.key, d = { ...t.d }; delete d.jira; t.d = d;
    S.jiraNo = { ...(S.jiraNo || {}), [k]: 'unlinked' };
    S.jiraMsg = { text: `${t.key} is no longer linked to ${k}. You can send it again to the space in the project key box. ${k} is still in Jira.` }; schedulePersist();
  },
  jiraUnlink: e => {   // "Not the same": undo a match by summary, and import that Jira issue on its own next time
    const t = S.tickets.find(x => x.key === e.dataset.v); if (!jiraOf(t)) return;
    S.jiraNo = { ...(S.jiraNo || {}), [t.d.jira.key]: t.key }; const k = t.d.jira.key; const d = { ...t.d }; delete d.jira; t.d = d;
    S.jiraSync = { matched: ((S.jiraSync || {}).matched || []).filter(m => m.local !== t.key) };
    S.jiraMsg = { text: `${t.key} and ${k} are kept apart. ${k} will be imported as its own ticket.` }; schedulePersist();
    jiraAuto = Date.now(); jiraSyncNow(true); return 'keep';
  },
  cancelAnyway: () => { S.anyway = null; },
  seeTicket: e => { S.openTicket = e.dataset.v; S.sec = 5; window.scrollTo({ top: 0 }); },
  tOpen: e => { S.openTicket = S.openTicket === e.dataset.v ? null : e.dataset.v; }
};
// Approving a comment marked "Needs more detail" asks the manager to confirm first.
const APPROVES = { approve: d => d.v === 'yes', idea: d => d.v === 'add' || d.v === 'bug', known: d => d.v === 'link' || d.v === 'new' };
function thinIds(a, d) {
  if (a === 'merge') { const g = triage().groups.find(x => x.anchor === d.g); return g ? g.members.filter(c => S.sel[c.id] && c.thin).map(c => c.id) : []; }
  if (a === 'approve' && String(d.k).startsWith('g:')) { const g = triage().groups.find(x => x.anchor === d.k.slice(2)); return g ? g.members.filter(c => S.mem[c.id] === 'in' && c.thin).map(c => c.id) : []; }
  const c = comments().find(x => x.id === d.k); return c && c.thin ? [c.id] : [];
}
function panelSend() {
  if (cycleDone()) { readOnlyNote(); return; }
  const P = S.panel, inp = document.getElementById('pn-input'); if (!P || !inp) return;
  const key = P.t + ':' + P.k, img = S.panelImg[key] || '', text = inp.value; if (!text.trim() && !img) return;
  const me = S.role === 'manager' ? 'manager' : S.me;
  post(P.k, me === 'manager' ? 'manager' : 'tester', text, img);
  toast(me === 'manager' ? 'Sent to ' + chatPeople(chatGroup(P.k)).join(', ') : 'Sent to the UAT manager');
  delete S.panelDraft[key]; delete S.panelImg[key]; S.focusInput = 'pn-input';
}
// What can still be clicked in a completed test cycle: looking around, not changing anything.
const VIEW_OK = new Set(['previewPick', 'authMode', 'authDemo', 'signOut', 'accessOpen', 'accessClose', 'accessInvite', 'accessRemove', 'role', 'trendGo', 'login', 'logout', 'homeNote', 'homeReadAll', 'togG', 'togUpd', 'togInbox', 'togMChats', 'aiDupRetry', 'ttab', 'sec', 'mtester', 'openStep', 'openPanel', 'closePanel', 'zoom', 'unzoom', 'tOpen', 'seeTicket', 'openNote', 'readAll', 'reopenCycle', 'goHome', 'openCycle', 'hideGuide', 'showGuide', 'f3', 'f3b', 'f3reset', 'tdTog', 'tog3', 'togAll', 'askReset', 'cancelReset', 'doReset', 'htab', 'cancelEnd', 'closeForm', 'retryBoot']);
const readOnlyNote = () => toast('This test cycle is completed. Click "Reopen test cycle" to change it.');
