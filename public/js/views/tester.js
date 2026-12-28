/* ReleaseReady · views/tester.js
   The tester interface: their steps, results, comments and updates. */
'use strict';

function tStep(s) {
  const t = S.me, k = t + '|' + s.step, res = S.res[k];
  const head = `<div class="row between"><div class="stack" style="gap:2px"><span class="eyebrow">${esc(s.scen)} · step ${esc(s.step)}</span><h3>${esc(s.act)}</h3><span class="small"><span class="muted">Expected:</span> ${esc(s.exp)}</span></div>${res ? `<span class="chip ${res.r === 'pass' ? 'c-ok' : 'c-bad'}">${res.r === 'pass' ? 'Pass' : 'Fail'} · saved</span>` : '<span class="chip c-grey">To do</span>'}</div>`;
  if (!res) {
    const u = S.ui[k] || (S.ui[k] = { r: null, text: '', shot: '' }), ok = canSave('p', k);
    return `<div class="stepcard">${head}
    <div class="stack" style="gap:6px"><span class="small muted" style="font-weight:600">Did it work as expected?</span><div class="bigresult"><button class="btn ${u.r === 'pass' ? 'on-pass' : ''}" data-a="setR" data-k="${esc(k)}" data-v="pass">${I.check}Pass</button><button class="btn ${u.r === 'fail' ? 'on-fail' : 'fail'}" data-a="setR" data-k="${esc(k)}" data-v="fail">${I.x}Fail</button></div></div>
    ${u.r ? `<div class="ctx"><span>Step ${esc(s.step)}</span>${s.screen ? `<span>${esc(s.screen)}</span>` : ''}<span>${esc(ENV)}</span><span>auto-filled</span></div>
    ${u.r === 'fail' ? `<label class="fl" for="p-${esc(k)}">What went wrong? (required · bug feedback)<textarea id="p-${esc(k)}" rows="2" data-a="cmt" data-f="p" data-k="${esc(k)}" placeholder="What did you see on screen?">${esc(u.text)}</textarea></label>` : ''}
    <div class="helper ${!ok ? 'need' : ''}" id="h-p-${esc(k)}">${helperHTML('p', k)}</div>
    <div class="row">${u.shot ? `<span class="shot">${shotHTML(u.shot)}<button class="btn link small" data-a="shotClear" data-k="${esc(k)}">Remove</button></span>` : `<label class="btn sm filebtn">+ Attach screenshot<input type="file" accept="image/*" data-a="shotFile" data-k="${esc(k)}"></label>`}${saveBtn('p', k)}</div>` : '<span class="small muted">Do the step in the app, then choose Pass or Fail.</span>'}</div>`;
  }
  const x = S.ux[k];
  const items = res.items.map(i => { const c = comments().find(z => z.id === i.id); const st = c ? stageOf(c) : 0;
    return `<div class="citem" id="cm-${esc(i.id)}"><div class="row between"><div class="row">${catChip(i)}${i.primary ? '<span class="small muted">Reason for result</span>' : ''}</div>${c ? stageChips(st) : '<span class="small muted">Pass recorded</span>'}</div>${S.ue[i.id] ? editBox(i) : `<div class="row between" style="align-items:flex-start;flex-wrap:nowrap"><span class="quote">"${esc(i.text)}"</span><span class="row" style="flex:none;gap:4px"><button class="btn link small" data-a="editC" data-k="${esc(i.id)}">Edit</button>${i.primary ? '' : `<button class="btn link small" data-a="askDelC" data-k="${esc(i.id)}">Delete</button>`}</span></div>${S.delAsk === i.id ? delAskHTML(i) : ''}${i.edited ? '<span class="small muted">Edited</span>' : ''}${i.thin ? '<span class="small q">Marked "needs more detail". Add more detail with <b>Edit</b>, or answer the UAT manager in the chat.</span>' : ''}`}${i.primary ? shotHTML(res.shot) : ''}${threadHTML(i.id, 'tester')}</div>`; }).join('') || (res.r === 'pass' ? '<span class="small muted">Passed. No comment needed. You can add an idea or suggestion below.</span>' : '');
  let add = '';
  if (x && x.open) { const ok = canSave('x', k);
    add = `<div class="box sunk"><span class="eyebrow">Add a comment to step ${esc(s.step)}</span>
    <div class="radio" role="group" aria-label="Category"><button class="bug" aria-pressed="${x.cat === 'bug'}" data-a="xcat" data-k="${esc(k)}" data-v="bug">Bug feedback</button><button class="nonbug" aria-pressed="${x.cat === 'nonbug'}" data-a="xcat" data-k="${esc(k)}" data-v="nonbug">Non-bug feedback (idea, suggestion)</button></div>
    <label class="fl" for="x-${esc(k)}">Comment<textarea id="x-${esc(k)}" rows="2" data-a="cmt" data-f="x" data-k="${esc(k)}" placeholder="${x.cat === 'bug' ? 'What went wrong?' : 'What would make this better?'}">${esc(x.text)}</textarea></label>
    <div class="helper ${!ok ? 'need' : ''}" id="h-x-${esc(k)}">${helperHTML('x', k)}</div>
    <div class="row">${saveBtn('x', k)}<button class="btn sm" data-a="closeX" data-k="${esc(k)}">Cancel</button></div></div>`;
  } else add = `<button class="btn sm" data-a="openX" data-k="${esc(k)}" style="align-self:flex-start">+ Add a comment (bug or non-bug)</button>`;
  return `<div class="stepcard done">${head}<div class="stack">${items}</div>${add}</div>`;
}
function editBox(i) {
  const k = i.id;
  return `<div class="box sunk"><label class="fl" for="e-${esc(k)}">Edit your comment<textarea id="e-${esc(k)}" rows="3" data-a="cmt" data-f="e" data-k="${esc(k)}">${esc(S.ue[k].text)}</textarea></label>
  <div class="helper" id="h-e-${esc(k)}">${helperHTML('e', k)}</div>
  <div class="row">${saveBtn('e', k)}<button class="btn sm" data-a="cancelE" data-k="${esc(k)}">Cancel</button><span class="small muted">The UAT manager is told when you change it.</span></div></div>`;
}
function tScript() {
  const t = S.me, a = assigned(t), d = a.filter(s => isDone(t, s.step)).length;
  let cur = S.openStep && a.some(s => t + '|' + s.step === S.openStep) ? S.openStep : null;
  if (!cur) { const nx = a.find(s => !isDone(t, s.step)); cur = nx ? t + '|' + nx.step : null; }
  const stepper = a.map((s, i) => { const k = t + '|' + s.step, dn = isDone(t, s.step); return `${i ? '<span class="sline"></span>' : ''}<button class="sdot ${dn ? 'done' : ''} ${k === cur ? 'cur' : ''}" data-a="openStep" data-k="${esc(k)}"><span class="c">${dn ? I.check : i + 1}</span>Step ${esc(s.step)}</button>`; }).join('');
  const cards = a.map(s => { const k = t + '|' + s.step, dn = isDone(t, s.step);
    if (k === cur) { let h = tStep(s).replace('class="stepcard', 'class="stepcard cur'); if (!dn) h = h.replace('<div class="row between"><div class="stack" style="gap:2px">', '<span class="nextlabel">' + I.play + ' Your next step</span><div class="row between"><div class="stack" style="gap:2px">'); return h; }
    const r = S.res[k];
    return `<div class="stepcard mini"><div class="row"><span class="sdot ${dn ? 'done' : ''}" style="cursor:default;border:none;padding:0"><span class="c">${dn ? I.check : '·'}</span></span><div class="stack" style="gap:0"><b>Step ${esc(s.step)} · ${esc(s.act)}</b><span class="small muted">${dn ? `${r.r === 'pass' ? 'Pass' : 'Fail'}${r.items.length ? ` · ${r.items.length} comment${r.items.length !== 1 ? 's' : ''}` : ''}` : 'Not tested yet'}</span></div></div><div class="row">${dn ? (() => { const n = r.items.reduce((a, i) => a + i.thread.length, 0); return n ? `<button class="btn sm" data-a="openStep" data-k="${esc(k)}">Chats (${n})</button>` : ''; })() : ''}<button class="btn sm" data-a="openStep" data-k="${esc(k)}">${dn ? 'Open' : 'Start'}</button></div></div>`; }).join('');
  return `<section class="panel"><div class="phead"><div><span class="eyebrow">My test script</span><h2>${d === a.length && a.length ? 'All steps done. Thank you!' : `<span class="muted">Hi, ${esc(t)}!</span> You have ${a.length - d} step${a.length - d !== 1 ? 's' : ''} to test`}</h2><p class="muted">Do one step at a time. Write what you saw in your own words. The AI only checks that a developer can act on it. It never changes your words.</p></div></div>
  ${guide('tester')}
  ${S.ended ? '<div class="note">The UAT manager has ended this test cycle. Thank you! You can still read your messages in My updates.</div>' : ''}
  ${a.length ? `<div class="stepper">${stepper}</div>` : ''}
  ${d === a.length && a.length ? '<div class="toast">You have completed your test. The UAT manager has been told. You can still open any step to add a comment.</div>' : ''}
  <div class="stack lg">${cards || '<div class="empty">No steps are assigned to you yet. The UAT manager assigns steps in the Test script.</div>'}</div></section>`;
}
function testerUI() {
  if (!S.me) S.me = CY.me;
  if (!S.me || !testers().includes(S.me)) return `<section class="panel"><div class="empty"><b>${S.me ? esc(S.me) + ' is not a tester in this test cycle' : 'Who are you?'}</b><span>Go back to your test cycles and pick one you are part of.</span><button class="btn primary" data-a="goHome">← My test cycles</button></div></section>`;
  return `<div class="banner tst"><span class="row">${av(S.me, 'av')}<span>Logged in as <b>${esc(S.me)}</b> · tester</span></span><span class="row">${updBtn()}${CFG.auth && (curCycle() || {}).role === 'tester' ? '' : `<button class="btn sm" data-a="logout">${CFG.auth ? 'Stop preview' : 'Switch person'}</button>`}</span></div>${updPanel()}
  ${tScript()}${myFeedback()}`;
}
// Inbox: only the comments the UAT manager has written about, each with its chat. It opens and closes like a drop-down.
function myFeedback() {
  const t = S.me, mine = comments().filter(c => c.tester === t && chatMsgs(chatGroup(c.id)).some(m => m.from === 'manager'));
  const seen = new Set(), list = mine.filter(c => { const k = chatGroup(c.id).ids.join(','); if (seen.has(k)) return false; seen.add(k); return true; });   // a merged problem is listed once
  const open = S.inboxOpen && list.length;
  return `<section class="panel"><button class="droptog" data-a="togInbox" aria-expanded="${!!open}"><span class="chev">${open ? '▾' : '▸'}</span><span class="stack" style="gap:2px;text-align:left"><b style="font-size:17px">Inbox</b><span class="small muted">${list.length ? `Messages from the UAT manager about ${list.length} of your comment${list.length !== 1 ? 's' : ''}` : 'No messages from the UAT manager yet'}</span></span>${list.length ? `<span class="badge inline">${list.length}</span>` : ''}</button>
  ${open ? `<div class="stack">${list.map(c => { const g = chatGroup(c.id), ms = chatMsgs(g), last = ms.filter(m => m.from === 'manager').pop();
    return `<div class="box"><div class="row between"><div class="stack" style="gap:3px"><div class="row">${catChip(c)}<span class="quote small">"${esc(c.text)}"</span></div>${stepUnder(c)}</div>${stageChips(stageOf(c))}</div>
    <div class="inbox small"><b>UAT manager${g.p ? ' (group chat with ' + esc(chatPeople(g).filter(x => x !== t).join(', ')) + ')' : ''}:</b> ${esc(last.text || 'Sent a photo')}</div>${threadHTML(c.id, 'tester')}</div>`; }).join('')}</div>` : ''}</section>`;
}
