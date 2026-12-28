/* ReleaseReady · views/home.js
   The home screen (every test cycle, with your role in each) and the form to add a test cycle. */
'use strict';

function cycleCard(c, done) {
  const st = c.stats || {}, line = st.testers !== undefined ? `${st.testers} tester${st.testers !== 1 ? 's' : ''} · ${st.done || 0} of ${st.steps || 0} steps done · ${st.comments || 0} comment${st.comments !== 1 ? 's' : ''} · ${st.tickets || 0} ticket${st.tickets !== 1 ? 's' : ''}` : 'Open it to see its progress.';
  return `<div class="cyclecard"><div class="cyclebar"><h3>${esc(c.name)}${roleTag(c)}</h3>${done ? '<span class="chip c-ok">Completed</span>' : st.waiting ? `<span class="chip c-bug">${st.waiting} to decide</span>` : '<span class="chip c-new">In progress</span>'}</div>
  <span class="small muted">${c.app ? 'Testing ' + esc(c.app) + ' · ' : ''}${done ? 'Ended ' + esc(fmtDate(c.ended) || '') : 'Started ' + esc(fmtDate(c.created) || '')}</span><span class="small">${esc(line)}</span>
  <div class="row">${done ? `<button class="btn sm" data-a="openCycle" data-v="${esc(c.id)}">View</button><button class="btn sm primary" data-a="reopenFromHome" data-v="${esc(c.id)}">Reopen test cycle</button>` : `<button class="btn sm primary" data-a="openCycle" data-v="${esc(c.id)}">Open</button>`}</div></div>`;
}
function testerCard(c, d) { return `<div class="cyclecard"><div class="cyclebar"><h3>${esc(c.name)}${roleTag(c)}</h3>${d ? '<span class="chip c-ok">Completed</span>' : '<span class="chip c-new">In progress</span>'}</div><span class="small muted">${c.app ? 'Testing ' + esc(c.app) + ' · ' : ''}${d ? 'Ended ' + esc(fmtDate(c.ended) || '') : 'Started ' + esc(fmtDate(c.created) || '')}</span><div class="row"><button class="btn sm ${d ? '' : 'primary'}" data-a="openCycle" data-v="${esc(c.id)}">${d ? 'View' : 'Open my test script'}</button></div></div>`; }
function vHomeReal() {
  const prog = CY.list.filter(c => c.status !== 'completed'), done = CY.list.filter(c => c.status === 'completed'), un = CY.notes.filter(n => !n.is_read).length, can = !!ME.canCreate;
  const tab = S.htab || (prog.length || done.length || !can ? 'prog' : 'new');
  const tabs = [['prog', 'Test Cycles In Progress', prog.length], ['done', 'Completed Test Cycles', done.length], ['updates', 'My updates', un]].concat(can ? [['new', 'Add a new test cycle', 0]] : []);
  const card = (c, d) => c.role === 'tester' ? testerCard(c, d) : cycleCard(c, d);
  const none = !CY.list.length ? `<div class="note">${can ? 'You are not in any test cycle yet. Add your first one, or ask a UAT manager to invite you.' : 'You are not in any test cycle yet. When a UAT manager invites you, the test cycle appears here.'}</div>` : '';
  const body = tab === 'new' && can ? none + vSetup(true) : tab === 'updates' ? homeUpdates() : tab === 'done'
    ? (done.length ? `<div class="cyclelist">${done.map(c => card(c, true)).join('')}</div>` : '<div class="empty"><b>No completed test cycles yet</b><span>A test cycle moves here when its UAT manager ends it.</span></div>')
    : none + (prog.length ? `<div class="cyclelist">${prog.map(c => card(c, false)).join('')}</div>` : `<div class="empty"><b>No test cycles in progress</b>${can ? '<button class="btn primary" data-a="htab" data-v="new">Add a new test cycle</button>' : ''}</div>`);
  return `<section class="panel"><div class="phead"><div><span class="eyebrow">ReleaseReady</span><h2 class="hiemail">Hi ${esc(ME.email)},</h2><p class="muted">Your test cycles, with your role in each. Open one to keep working, or read your updates from all of them.</p></div></div>
  <div class="hometabs" role="tablist">${tabs.map(([v, l, n]) => `<button class="hometab" role="tab" aria-selected="${tab === v}" data-a="htab" data-v="${v}">${v === 'new' ? '+ ' : ''}${l}${v === 'new' ? '' : v === 'updates' ? (n ? `<span class="badge inline">${n}</span>` : '') : `<span class="badge inline zero">${n}</span>`}</button>`).join('')}</div>
  ${body}</section>`;
}
// The first screen: every test cycle, and a way to add one.
// Notifications from every test cycle, grouped by test cycle. Clicking one opens that test cycle at the right place.
// Inside a test cycle its own notifications come from the open cycle (they may not be saved yet); the others from the server.
function updatesList() {
  if (S.boot !== 'ready' || !CY.cur) return CY.notes;
  const who = homeWho(), here = S.notes.filter(n => n.to === who).map(n => ({ cycle: CY.cur, id: n.id, kind: n.kind, body: n.text, sent_at: n.at, is_read: !!n.read, position: n.pos || 0, recipient: n.to }));
  return [...here, ...CY.notes.filter(n => n.cycle !== CY.cur)];
}
const updUnread = () => updatesList().filter(n => !n.is_read).length;
// The My updates button on the "Logged in as" line, and its drop-down, so updates can be read from anywhere.
const updBtn = () => { const u = updUnread(); return `<button class="btn sm updbtn" data-a="togUpd" aria-expanded="${!!S.updOpen}">${I.inbox}My updates${u ? `<span class="badge inline">${u}</span>` : ''}</button>`; };
const updPanel = () => S.updOpen ? `<section class="panel updpanel" aria-label="My updates"><div class="row between"><h2 style="font-size:18px">My updates</h2><button class="iconbtn" data-a="togUpd" aria-label="Close My updates">${I.x}</button></div>${homeUpdates()}</section>` : '';
function homeUpdates() {
  const ns = updatesList(), un = ns.filter(n => !n.is_read).length;
  if (!ns.length) return '<div class="empty"><b>No messages yet</b><span>Messages from every test cycle appear here.</span></div>';
  const groups = CY.list.map(c => [c, ns.filter(n => n.cycle === c.id)]).filter(([, l]) => l.length);
  return `<div class="row between"><span class="small muted">${un ? `${un} unread` : 'All read'} · from ${groups.length} test cycle${groups.length !== 1 ? 's' : ''}</span>${un ? '<button class="btn sm" data-a="homeReadAll">Mark all as read</button>' : ''}</div>
  ${groups.map(([c, l]) => { const u = l.filter(n => !n.is_read).length, open = !!CY.openG[c.id]; return `<div class="stack notegroup"><button class="droptog" data-a="togG" data-v="${esc(c.id)}" aria-expanded="${open}"><span class="chev">${open ? '▾' : '▸'}</span><b>${esc(c.name)}</b>${roleTag(c)}${c.status === 'completed' ? '<span class="chip c-ok">Completed</span>' : ''}<span class="small muted">${l.length} notification${l.length !== 1 ? 's' : ''}</span>${u ? `<span class="badge inline">${u} new</span>` : ''}</button>
    ${!open ? '' : l.map(n => `<button class="nitem ${n.is_read ? '' : 'unread'}" data-a="homeNote" data-c="${esc(n.cycle)}" data-v="${esc(n.id)}"><span class="dot"></span><span class="stack" style="gap:2px"><span class="kind" style="color:${(KIND[n.kind] || KIND.update)[1]}">${(KIND[n.kind] || KIND.update)[0]}</span><span class="t">${esc(n.body)}</span></span><span class="tm">${esc(n.sent_at)}</span></button>`).join('')}</div>`; }).join('')}`;
}
function vHome() {
  if (REAL()) return vHomeReal();
  const isT = S.role === 'tester', mine = isT ? myCycles() : mgrCycles();
  const prog = mine.filter(c => c.status !== 'completed'), done = mine.filter(c => c.status === 'completed'), un = CY.notes.filter(n => !n.is_read).length;
  if (isT && !CY.me && (!(CFG.auth && testCycles().length) || S.previewPick)) { const ts = allTesters();
    return `<section class="panel"><div class="phead"><div><span class="eyebrow">Tester interface</span><h2>${CFG.auth ? 'Preview as which tester?' : 'Who are you logging in as?'}</h2><p class="muted">${CFG.auth ? 'Pick a tester from your test cycles to see the tester interface as they see it.' : 'Pick your name. These are the testers in every test cycle.'}</p></div></div>
    <div class="login">${ts.map(t => { const n = CY.list.filter(c => (c.people || []).includes(t) && c.status !== 'completed').length; return `<button class="who-card" data-a="login" data-v="${esc(t)}">${av(t)}<b style="font-size:16px">${esc(t)}</b><span class="small muted">${n} test cycle${n !== 1 ? 's' : ''} in progress</span></button>`; }).join('') || '<div class="empty small">No testers yet. The UAT manager adds testers when they start a test cycle.</div>'}</div>
    <p class="note">${CFG.auth ? 'This is a preview: you see what that tester sees, and changes are saved as them.' : 'No password in this version: pick your own name.'}</p></section>`; }
  const tab = S.htab || (isT ? 'prog' : prog.length || done.length ? 'prog' : 'new');
  const tabs = isT ? [['prog', 'Test Cycles In Progress', prog.length], ['done', 'Completed Test Cycles', done.length], ['updates', 'My updates', un]]
    : [['prog', 'Test Cycles In Progress', prog.length], ['done', 'Completed Test Cycles', done.length], ['updates', 'My updates', un], ['new', 'Add a new test cycle', 0]];
  if (isT) {
    const card = testerCard;
    const body = tab === 'updates' ? homeUpdates() : tab === 'done'
      ? (done.length ? `<div class="cyclelist">${done.map(c => card(c, true)).join('')}</div>` : '<div class="empty"><b>No completed test cycles yet</b><span>Test cycles you were part of appear here when the UAT manager ends them.</span></div>')
      : (prog.length ? `<div class="cyclelist">${prog.map(c => card(c, false)).join('')}</div>` : '<div class="empty"><b>No test cycles in progress</b><span>When the UAT manager adds you to a test cycle, it appears here.</span></div>');
    return `<section class="panel"><div class="phead"><div><span class="eyebrow">Tester interface</span><h2>Hi tester ${esc(myName())},</h2><p class="muted">Open a test cycle to do your steps, look back at completed ones, or read your messages.</p></div>${!CFG.auth || CY.me ? `<button class="btn sm" data-a="logout">${CFG.auth ? 'Stop preview' : `Not ${esc(CY.me)}? Switch person`}</button>` : allTesters().length ? '<button class="btn sm" data-a="previewPick">Preview as one of my testers</button>' : ''}</div>
    <div class="hometabs" role="tablist">${tabs.map(([v, l, n]) => `<button class="hometab" role="tab" aria-selected="${tab === v}" data-a="htab" data-v="${v}">${l}${v === 'new' ? '' : v === 'updates' ? (n ? `<span class="badge inline">${n}</span>` : '') : `<span class="badge inline zero">${n}</span>`}</button>`).join('')}</div>
    ${body}</section>`;
  }
  const invitedHint = CFG.auth && !CY.list.length && !(ME && ME.demo) ? '<div class="note">Were you invited as a tester? Log out and log in with the email address the invite was sent to. Otherwise, add your first test cycle here and invite your testers from it.</div>' : '';
  const body = invitedHint + (tab === 'new' ? vSetup(true) : tab === 'updates' ? homeUpdates() : tab === 'done'
    ? (done.length ? `<div class="cyclelist">${done.map(c => cycleCard(c, true)).join('')}</div>` : '<div class="empty"><b>No completed test cycles yet</b><span>When testing is over, open a test cycle and click End test cycle. It then moves here.</span></div>')
    : (prog.length ? `<div class="cyclelist">${prog.map(c => cycleCard(c, false)).join('')}</div>` : `<div class="empty"><b>No test cycles in progress</b><span>Start one to set up testers and test steps.</span><button class="btn primary" data-a="htab" data-v="new">Add a new test cycle</button></div>`));
  return `<section class="panel"><div class="phead"><div><span class="eyebrow">ReleaseReady</span><h2>Hi UAT manager</h2><p class="muted">Open a test cycle to keep working on it, look back at a completed one, read your messages from every test cycle, or start a new one.</p></div></div>
  <div class="hometabs" role="tablist">${tabs.map(([v, l, n]) => `<button class="hometab" role="tab" aria-selected="${tab === v}" data-a="htab" data-v="${v}">${v === 'new' ? '+ ' : ''}${l}${v === 'new' ? '' : v === 'updates' ? (n ? `<span class="badge inline">${n}</span>` : '') : `<span class="badge inline zero">${n}</span>`}</button>`).join('')}</div>
  ${body}</section>`;
}
function vSetup(inHome) {
  const s = S.setup;
  return `<section class="${inHome ? 'stack lg' : 'panel'} setup">${inHome ? '' : `<div class="phead"><div><span class="eyebrow">Welcome to ReleaseReady</span><h2>Add a new test cycle</h2></div></div>`}<p class="muted">Tell us who is testing. You can add the test steps next. Everything is saved to the database as you go.</p>
  <div class="form">
    <label class="fl wide" for="su-cname">Name of this test cycle<input type="text" class="full" id="su-cname" data-a="suCname" value="${esc(s.cname)}" placeholder="e.g. Release 2.1 UAT (leave empty for Test cycle ${CY.list.length + 1})"></label>
    <label class="fl wide" for="su-app">Name of the app you are testing (optional)<input type="text" class="full" id="su-app" data-a="suApp" value="${esc(s.app)}" placeholder="e.g. ExpenseTracker 2.0"></label>
    ${CFG.auth ? '' : `<label class="fl" for="su-n">Number of testers<input type="number" id="su-n" data-a="suN" min="1" max="20" value="${s.n}"></label>`}
  </div>
  ${CFG.auth ? '' : `<div class="stack"><span class="eyebrow">Tester names</span><div class="grid3">${s.names.map((nm, i) => `<label class="fl" for="su-name-${i}">Tester ${i + 1}<input type="text" class="full" id="su-name-${i}" data-a="suName" data-i="${i}" value="${esc(nm)}" placeholder="Name"></label>`).join('')}</div></div>`}
  ${s.err ? `<div class="q">${esc(s.err)}</div>` : ''}
  <div class="row"><button class="btn primary" data-a="suStart">Start the test cycle</button><span class="small muted">${CFG.auth ? 'Next you add the test steps, then invite your testers from People.' : 'You can add more testers later in Test script.'}</span></div></section>`;
}
