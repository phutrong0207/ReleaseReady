/* ReleaseReady · tester.js
   What a tester does: save a step result, add, edit or delete a comment, and post in a thread. */
'use strict';

function saveStep(t, s, r, text, shot, thin) {
  const k = t + '|' + s, tx = (text || '').trim();
  // A Pass needs no comment. A Fail always has its reason as the first ("primary") comment.
  S.res[k] = { r, shot: shot || '', env: ENV, saved: true, items: r === 'fail' && tx ? [{ id: k + '|0', cat: 'bug', text: tx, primary: true, thread: [], seq: ++S.seq, thin: !!thin }] : [] };
  if (r === 'fail') notify('manager', 'feedback', `New bug feedback from ${t} on step ${s} (Fail)${thin ? ', needs more detail' : ''}: "${tx}"`, { cid: k + '|0', tester: t });
  checkComplete(t);
}
function addItem(t, s, cat, text, thin, asPrimary) {
  const k = t + '|' + s, res = S.res[k], tx = text.trim();
  const id = asPrimary && !res.items.some(i => i.id === k + '|0') ? k + '|0' : k + '|x' + uid('');
  const it = { id, cat, text: tx, primary: !!asPrimary, thread: [], seq: ++S.seq, thin: !!thin };
  if (asPrimary) res.items.unshift(it); else res.items.push(it);
  notify('manager', 'feedback', asPrimary ? `${t} changed step ${s} to Fail: "${tx}"` : `New ${cat === 'bug' ? 'bug' : 'non-bug'} feedback from ${t} on step ${s}${thin ? ' (needs more detail)' : ''}: "${tx}"`, { cid: id, tester: t });
}
// A tester deletes one of their own extra comments. The step's own reason stays (it can be edited instead).
function delBlocker(cid) {
  const tk = ticketOfComment(cid); if (tk && tk.key) return `It is already part of ticket ${tk.key}, so it cannot be deleted. You can edit it instead.`;
  if (S.known[cid] === 'link') return `It is linked to ticket ${S.knownT[cid] || ''}, so it cannot be deleted. You can edit it instead.`;
  if (S.idea[cid] === 'add') return 'It is already in the Good ideas list, so it cannot be deleted. You can edit it instead.';
  return '';
}
const delAskHTML = i => { const why = delBlocker(i.id);
  return why ? `<div class="ask"><span class="small">${esc(why)}</span><div class="row"><button class="btn sm" data-a="cancelDelC">OK</button></div></div>`
    : `<div class="ask"><b>Delete this comment?</b><span class="small">It is removed from your test, and the UAT manager is told. This cannot be undone.</span><div class="row"><button class="btn sm dangerbtn" data-a="delC" data-k="${esc(i.id)}">Yes, delete it</button><button class="btn sm" data-a="cancelDelC">Cancel</button></div></div>`; };
function deleteItem(cid) {
  const [t, s] = cid.split('|'), res = S.res[t + '|' + s]; if (!res) return false;
  const it = res.items.find(i => i.id === cid); if (!it || it.primary || delBlocker(cid)) return false;
  if (S.pending[cid]) { clearTimeout(S.pending[cid].timer); delete S.pending[cid]; }
  res.items = res.items.filter(i => i.id !== cid);
  [S.mem, S.sel, S.known, S.knownT, S.idea, S.checked, S.sent, S.fix, S.appr].forEach(m => { if (m) delete m[cid]; });
  if (S.panel && S.panel.k === cid) S.panel = null;
  notify('manager', 'feedback', `${t} deleted their ${it.cat === 'bug' ? 'bug' : 'non-bug'} comment on step ${s}: "${it.text}"`, { tester: t });
  return true;
}
// A tester changes their own words. The manager is told, and sees an "Edited" tag.
function editItem(cid, text, thin) {
  const it = itemById(cid); text = (text || '').trim(); if (!it || !text || text === it.text) return false;
  const [t, s] = cid.split('|'), was = it.thin, tk = ticketOfComment(cid);
  it.text = text; it.thin = !!thin; it.edited = stamp();
  notify('manager', 'feedback', `${t} edited their comment on step ${s}${was && !thin ? ' and added the detail you needed' : thin ? ' (still needs more detail)' : ''}: "${text}"${tk && tk.key ? ` It is part of ticket ${tk.key}, so you may want to update the ticket.` : ''}`, { cid, tester: t });
  return true;
}
function checkComplete(t) {
  const a = assigned(t);
  if (a.length && a.every(s => isDone(t, s.step)) && !S.completed[t]) {
    S.completed[t] = true;
    notify('manager', 'complete', `${t} has completed their test: ${a.length} of ${a.length} steps done.`, { tester: t });
    const fb = a.reduce((n, s) => n + S.res[t + '|' + s.step].items.length, 0);
    notify(t, 'update', `Thank you, ${t}! You have finished ${a.length === 1 ? 'your step' : `all ${a.length} of your steps`} and sent ${fb} piece${fb !== 1 ? 's' : ''} of feedback. We will tell you what happens to each one.`, {});
  }
}
function itemById(cid) { const [t, s] = cid.split('|'); const r = S.res[t + '|' + s]; return r && r.items.find(i => i.id === cid); }
function post(cid, from, text, img) {
  text = (text || '').trim(); if (!text && !img) return;
  const g = chatGroup(cid), me = cid.split('|')[0];
  const target = from === 'manager' ? g.ids[0] : (g.ids.find(id => id.split('|')[0] === me) || cid), it = itemById(target); if (!it) return;
  it.thread.push({ id: target + '|m' + uid(''), from, text, at: stamp(), img: img || '' });
  const q = /\?\s*$/.test(text), said = text ? `"${text}"${img ? ' (with a photo)' : ''}` : 'a photo', people = chatPeople(g);
  const about = id => g.p ? `the problem you reported ("${g.p.title}")` : `your step ${id.split('|')[1]} feedback`;
  if (from === 'manager') people.forEach(t => { const id = g.ids.find(x => x.split('|')[0] === t); notify(t, q ? 'question' : 'reply', `The UAT manager ${q ? 'asked a question' : 'wrote'} about ${about(id)}: ${said}`, { cid: id }); });
  else {
    notify('manager', 'reply', `${me} ${g.p ? `wrote in the chat about "${g.p.title}"` : `answered on step ${target.split('|')[1]}`}: ${said}`, { cid: target, tester: me });
    people.filter(t => t !== me).forEach(t => notify(t, 'reply', `${me} wrote in the chat about ${about(g.ids.find(x => x.split('|')[0] === t))}: ${said}`, { cid: g.ids.find(x => x.split('|')[0] === t) }));
  }
}
