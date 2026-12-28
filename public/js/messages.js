/* ReleaseReady · messages.js
   Notifications and the messages testers get about their feedback (with a few seconds to undo before they are sent). */
'use strict';

// Tell a tester when a step is assigned to them or taken off their list.
// Unassigned again before they read it: the unread message is simply taken back, so a mis-click sends nothing.
function stepNote(s, t, adding) {
  const what = `step ${s.step} (${[s.scen, s.screen].filter(Boolean).join(' · ')}): "${s.act}"`;
  if (adding && S.completed[t] && !isDone(t, s.step)) delete S.completed[t];   // they have something new to finish
  if (adding) { const j = S.notes.findIndex(n => n.to === t && n.ref.off && !n.read && n.ref.step === s.step); if (j >= 0) { S.notes.splice(j, 1); return; } }   // put back before they read it: say nothing
  if (adding) { notify(t, 'assign', `A new step was assigned to you: ${what}. Expected result: ${s.exp}. Open it in your test script when you are ready.`, { step: s.step }); return; }
  const i = S.notes.findIndex(n => n.to === t && n.kind === 'assign' && !n.read && n.ref.step === s.step);
  if (i >= 0) { S.notes.splice(i, 1); return; }
  if (assigned(t).length || S.res[t + '|' + s.step]) notify(t, 'update', `Step ${s.step} ("${s.act}") was taken off your list. You do not need to test it. Thank you.`, { step: s.step, off: true });
}
function notify(to, kind, text, ref) { S.notes.unshift({ id: uid('n'), to, kind, text, ref: ref || {}, at: nowTime(), read: false, pos: ++S.npos }); }
const unread = to => S.notes.filter(n => n.to === to && !n.read).length;
function ticketOfComment(id) { const P = problems(); for (const p of [...P.bugs, ...P.ideas]) if (p.members.some(m => m.id === id)) return { p, key: S.ptk[p.pid] }; return null; }
const UNDO_MS = 10000;
function deliver(cid) { const p = S.pending[cid]; if (!p) return; clearTimeout(p.timer); delete S.pending[cid]; S.checked[cid] = true; S.sent[cid] = p.text; notify(cid.split('|')[0], 'update', p.text, { cid }); }
function cancelMsg(cid) { const p = S.pending[cid]; if (!p) return false; clearTimeout(p.timer); delete S.pending[cid]; return true; }
const stepTxt = c => `step ${c.step} (${step(c.step).act})`;
function correction(c, text) { return `Update: we took another look at your feedback on ${stepTxt(c)}. ` + text.replace(/^Your (feedback|idea|comment)\b.*? has been checked\. /, '') + ' Sorry for the mix-up.'; }
function tell(cid, text, now) {
  const c = comments().find(x => x.id === cid);
  if (S.fix[cid] && c) { text = correction(c, text); delete S.fix[cid]; }
  cancelMsg(cid);
  if (now) { S.pending[cid] = { text }; deliver(cid); return; }
  const p = { text, due: Date.now() + UNDO_MS }; p.timer = setTimeout(() => { deliver(cid); schedulePersist(); safeRender(); }, UNDO_MS); S.pending[cid] = p;
}
function revoke(cid) { if (cancelMsg(cid)) return true; if (S.sent[cid]) S.fix[cid] = true; return !S.sent[cid]; }
function safeRender() { if (typing()) { S.renderLater = true; return; } render(); }
setInterval(() => { document.querySelectorAll('.el').forEach(e => { e.textContent = Math.round((Date.now() - +e.dataset.from) / 1000); }); }, 1000);
setInterval(() => { document.querySelectorAll('.cd').forEach(e => { e.textContent = Math.max(0, Math.ceil((+e.dataset.due - Date.now()) / 1000)); }); }, 400);
const undoLabel = ids => ids.some(id => S.pending[id]) ? 'Undo' : 'Change decision';
function credit(c, group) {
  if (c.thread && c.thread.some(m => m.from === 'tester')) return 'Thank you for answering our question. Your answer is now part of the record for the developer.';
  if (group && group.length > 1 && Math.min(...group.map(g => g.seq || 0)) === (c.seq || 0)) return 'You were the first to report this. Thank you for spotting it.';
  if (c.primary && c.shot) return 'Your screenshot shows exactly what went wrong, which helps the developer a lot.';
  return '';
}
const withCredit = (text, c, group) => { const cr = credit(c, group); return cr ? text + ' ' + cr : text; };
const MSG = {
  link: (c, t, re) => `Your feedback on ${stepTxt(c)} has been checked. It is the same problem as ${t.key}, "${t.summary}", so we linked your report to that ticket.${re ? ' We have reopened the ticket because the problem is back.' : ''} Your report shows the problem still happens, so the developers know it is not fixed yet.`,
  newProb: c => `Your feedback on ${stepTxt(c)} has been checked and approved. It is a new problem, not one we already knew about, so it will get its own ticket. Thank you for finding it.`,
  merged: (c, n) => `Your feedback on ${stepTxt(c)} has been checked. ${n > 1 ? `${n - 1} other tester${n > 2 ? 's' : ''} reported the same problem, so we merged the reports into one.` : 'It is now grouped as one problem.'} Your words are kept as evidence for the developer.${n >= 3 ? ' Because several testers reported it, it will be treated as a high priority.' : ''}`,
  separate: c => `Your feedback on ${stepTxt(c)} has been checked. It is a different problem from the similar reports, so the UAT manager is looking at it on its own.`,
  mergedApproved: (c, n) => `Your feedback on ${stepTxt(c)} has been checked and approved. ${n - 1} other tester${n > 2 ? 's' : ''} reported the same problem, so we merged the reports into one, and it will get its own ticket. Thank you for reporting it.`,
  approved: (c, thin) => `Your feedback on ${stepTxt(c)} has been checked and approved. It is a real problem, so it will get its own ticket.${thin ? ' We may still ask you for a little more detail, so a developer can repeat it.' : ''} Thank you for reporting it.`,
  notApproved: c => `Thank you for your feedback on ${stepTxt(c)}. The UAT manager read it carefully and decided not to raise it as a problem this time. Your comment stays in the test record, and it still helps us understand how the app feels to use. If you think something was missed, you can add another comment to the step.`,
  ideaAdd: c => `Your idea "${c.text}" has been checked and added to the Good ideas list. Ideas like yours help make the next version better. Thank you!`,
  ideaNo: c => `Thank you for your idea "${c.text}". The team read it and was glad to hear it. We are not adding it to the Good ideas list this time, but it stays in the test record. Please keep the ideas coming!`,
  ideaBug: c => `Your comment on ${stepTxt(c)} has been checked. It describes a problem, so we are treating it as bug feedback, and it will get its own ticket. Thank you for spotting it.`,
  ticket: (c, key, sum, pri) => `Your feedback on ${stepTxt(c)} is now ticket ${key}: "${sum}". A developer will look at it.${pri === 'High' ? ' It is marked High priority, so your report made a real difference.' : ''}`,
  ideaTicket: (c, key) => `Good news: your idea "${c.text}" is now planned as improvement ${key}.`,
  progress: (c, key) => `Update on ${key}: a developer has started fixing the problem you reported on step ${c.step}.`,
  fixed: (c, key) => `Good news: ${key} is fixed. Thank you for helping get it fixed. Please re-test step ${c.step} (${step(c.step).act}) when you can.`
};
function told(c) {
  const t = c.tester, p = S.pending[c.id];
  if (p && p.due) return `<div class="inbox small"><b>Message to ${esc(t)} sends in <span class="cd" data-due="${p.due}">${Math.ceil((p.due - Date.now()) / 1000)}</span> s</b> (click Undo to stop it): ${esc(p.text)}</div>`;
  if (S.fix[c.id]) return `<span class="small q">You reopened this decision. When you decide again, ${esc(t)} gets a short correction message.</span>`;
  return S.sent[c.id] ? `<div class="inbox small"><b>${esc(t)} was told:</b> ${esc(S.sent[c.id])}</div>` : `<span class="small muted">${esc(t)} will get a message automatically when you decide.</span>`;
}
function stageOf(c) {
  const T = triage(), cl = (T.cs.find(x => x.id === c.id) || {}).cl || {}, tk = k => S.tickets.find(x => x.key === k) || {};
  if (cl.type === 'known' && S.known[c.id] === 'link') return tk(cl.jira).status === 'Done' ? 4 : 3;
  const r = ticketOfComment(c.id);
  if (r && r.key) return tk(r.key).status === 'Done' ? 4 : 3;
  if (cl.type === 'idea' && S.idea[c.id] === 'add') return 3;
  return S.checked[c.id] ? 2 : 1;
}
const STAGES = ['Received', 'Checked', 'Ticket or idea', 'Fixed'];
const stageChips = st => `<div class="row small" style="gap:4px">${STAGES.map((n, i) => `<span class="chip ${i < st ? 'c-ok' : 'c-grey'}">${n}</span>`).join('')}</div>`;
// Sent to every tester once, when the manager ends the test cycle.
function endCycleHTML() {
  const who = testers().filter(t => assigned(t).length), done = who.filter(t => S.completed[t]).length;
  if (S.ended) return `<div class="box sunk"><div class="row between"><div class="stack" style="gap:2px"><b>Test cycle ended</b><span class="small muted">Ended on ${esc(fmtDay(S.ended))} at ${esc(fmtTime(S.ended))}. Every tester got a thank-you summary of what their feedback achieved, in My updates.</span></div><button class="btn sm" data-a="reopenCycle">Reopen test cycle</button></div></div>`;
  if (S.confirmEnd) return `<div class="ask"><b>End the test cycle?</b><span class="small">Each of the ${who.length} tester${who.length !== 1 ? 's' : ''} (${esc(who.join(', '))}) gets one thank-you summary now: what they tested, the tickets and ideas their feedback led to, and what is already fixed.${done < who.length ? ` ${who.length - done} ${who.length - done > 1 ? 'have' : 'has'} not finished all their steps yet.` : ''} You can reopen it later.</span><div class="row"><button class="btn sm go" data-a="endCycle">Yes, end it and thank everyone</button><button class="btn sm" data-a="cancelEnd">Cancel</button></div></div>`;
  return `<div class="box sunk"><div class="row between"><div class="stack" style="gap:2px"><b>When testing is over</b><span class="small muted">End the test cycle to send every tester one thank-you summary of what their feedback achieved. ${done} of ${who.length} tester${who.length !== 1 ? 's have' : ' has'} finished.</span></div><button class="btn sm primary" data-a="askEnd" ${who.length ? '' : 'disabled'}>End test cycle</button></div></div>`;
}
function summaryFor(t) {
  const mine = comments().filter(c => c.tester === t), steps = assigned(t).filter(x => isDone(t, x.step)).length;
  const probs = mine.filter(c => c.cat !== 'nonbug' || S.idea[c.id] === 'bug').length;
  const tickets = new Set(), fixed = new Set(); let linked = 0, ideas = 0, blocker = false;
  mine.forEach(c => {
    const r = ticketOfComment(c.id);
    if (r && r.key) { const tk = S.tickets.find(x => x.key === r.key) || {}; if (r.p.kind !== 'idea') tickets.add(r.key); if (tk.status === 'Done') fixed.add(r.key); if (tk.priority === 'High' && r.p.kind !== 'idea') blocker = true; }
    if (S.known[c.id] === 'link') { linked++; const tk = S.tickets.find(x => x.key === S.knownT[c.id]); if (tk && tk.status === 'Done') fixed.add(tk.key); }
    if (S.idea[c.id] === 'add') ideas++;
  });
  if (!steps) return `Thank you for being part of this test cycle, ${t}. The test cycle has now ended.`;
  let s = `The test cycle has ended. Thank you, ${t}! You checked ${steps} step${steps !== 1 ? 's' : ''} and ${probs ? `reported ${probs} problem${probs !== 1 ? 's' : ''}` : 'found no problems, which is useful to know too'}`;
  const led = []; if (tickets.size) led.push(`${tickets.size} new ticket${tickets.size > 1 ? 's' : ''}`); if (linked) led.push(`${linked} link${linked > 1 ? 's' : ''} to known problems`);
  if (led.length) s += `, which led to ${led.join(' and ')}`;
  s += '.';
  if (fixed.size) s += ` ${fixed.size} of the problems you reported ${fixed.size > 1 ? 'are' : 'is'} already fixed.`;
  if (ideas) s += ` You also gave ${ideas} idea${ideas > 1 ? 's' : ''} for the Good ideas list.`;
  if (blocker) s += ' You helped confirm a high-priority problem.';
  return s + ' Your feedback made this release better.';
}
