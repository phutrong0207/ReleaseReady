/* ReleaseReady · views/manager.js
   The UAT manager interface: the section menu, My updates, and the layout around the sections. */
'use strict';

function vInbox() {
  return `<section class="panel"><div class="phead"><div><span class="eyebrow">My updates</span><h2>Notifications</h2><p class="muted">You are told when a tester answers your question, completes their test, or sends new feedback. Click one to open it.</p></div>${unread('manager') ? '<button class="btn sm" data-a="readAll" data-v="manager">Mark all as read</button>' : ''}</div>
  <div class="stack">${noteList('manager')}</div></section>`;
}
const SECS = [[1, 'Test script', 'Steps and testers', I.list], [2, 'Testing progress', 'Results and questions', I.play], [3, 'Bugs and comments', 'Duplicates, known, ideas', I.layers], [4, 'Ticket Drafter', 'Make a ticket', I.ticket], [5, 'Existing tickets', 'All tickets', I.board], [6, 'Trends', 'Hotspots and patterns', I.chart]];
const GROUPS = [['Before testing', [1]], ['During testing', [2]], ['After testing', [3, 4]], ['Handover', [5]], ['Across the cycle', [6]]];
function managerUI() {
  const P = problems();
  const badge = { 2: S.script.reduce((a, s) => a + s.who.filter(t => !isDone(t, s.step)).length, 0), 3: pendingTriage(), 4: [...P.bugs, ...P.ideas].filter(p => !S.ptk[p.pid]).length };
  const secBtn = s => `<button class="sec" aria-current="${S.sec === s[0]}" data-a="sec" data-v="${s[0]}"><span class="n">${s[3]}</span><b>${s[1]}</b>${badge[s[0]] ? `<span class="badge">${badge[s[0]]}</span>` : '<span></span>'}<span class="s">${s[2]}</span></button>`;
  const view = ([vInbox, v1, v2, v3, v4, v5, v6][S.sec] || v2)();
  return `<div class="banner mgr"><span class="row">${av('M', 'av')}<span>Logged in as <b>UAT manager</b></span></span><span class="row"><span class="small muted">The AI suggests. You decide every step.</span>${updBtn()}</span></div>${updPanel()}
  <div class="shell"><nav class="rail" aria-label="Sections">
  ${GROUPS.map(g => `<span class="railgroup">${g[0]}</span>${g[1].map(n => secBtn(SECS[n - 1])).join('')}`).join('')}
  </nav>
  <main>${mgrChats()}${view.replace(/(<section class="panel"><div class="phead">[\s\S]*?<\/div><\/div>)/, '$1' + guide(S.sec))}</main></div>`;
}
