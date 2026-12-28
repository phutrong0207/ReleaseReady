/* ReleaseReady · ui.js
   Shared pieces of the interface: icons, avatars, the toast, the "what to do here" guides, chat threads and screenshots. */
'use strict';

const I = {
  bug: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2l1.5 1.5M16 2l-1.5 1.5"/><rect x="7" y="5" width="10" height="14" rx="5"/><path d="M3 13h4M17 13h4M4 7l3 2M20 7l-3 2M4 19l3-2M20 19l-3-2M12 9v10"/></svg>',
  inbox: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M10 8l6 4-6 4z"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></svg>',
  ticket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M13 6v12" stroke-dasharray="2 2"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  board: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3v2h6V3M9 11h6M9 15h4"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  img: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/></svg>'
};
const AV = ['#4f6fae', '#b0673d', '#3d8a80', '#7a65b0', '#a8577a', '#5b7d3a', '#9a6417', '#2e6d96'];
const av = (n, cls = 'avatar') => { if (n === 'M') return `<span class="${cls} av-M">UM</span>`; const i = Math.max(0, testers().indexOf(n)); return `<span class="${cls}" style="background:${AV[i % AV.length]}">${esc((n || '?')[0].toUpperCase())}</span>`; };
function toast(msg) { try { document.querySelectorAll('.toastpop').forEach(e => e.remove()); const d = document.createElement('div'); d.className = 'toastpop'; d.setAttribute('role', 'status'); d.innerHTML = I.check + '<span></span>'; d.lastChild.textContent = msg; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); } catch (e) { /* ignore */ } }
const GUIDE_LOGIN1 = ['Add the steps testers will follow: scenario, screen, action and expected result.', 'Click <b>Invite a tester</b> to add each tester by name and email.', 'Click names to assign testers to each step. Testers see their steps when they log in.'];
const GUIDE = {
  tester: ['Choose <b>Pass</b> or <b>Fail</b> for your step.', '<b>Pass:</b> just click <b>Save result</b>. No comment needed.', '<b>Fail:</b> say what you saw in your own words, then click <b>Save result</b>. The AI checks it and may ask one question.', 'Add ideas or more comments to any step at any time, and click <b>Edit</b> to change or add detail to your own comments.'],
  0: ['New feedback, replies and finished tests appear here.', 'Click a message to open the comment it is about.'],
  1: ['Add the steps testers will follow: scenario, screen, action and expected result.', 'Click names to assign testers to each step.', 'Testers then log in through the <b>Tester</b> interface.'],
  2: ['Pick a tester to see their results and comments.', 'Ask a question under any comment. The tester gets a notification.', 'When testing is over, click <b>End test cycle</b>. Every tester gets one thank-you summary of what their feedback achieved.'],
  3: ['Go through every comment: duplicates, already known, good ideas and unique problems.', 'Read the % and the reasons, then decide. <b>Approve</b> sends a comment on to the Ticket Drafter.', 'Nothing moves on until you click. A comment marked "Needs more detail" asks you to confirm first.', 'The tester gets a kind message whether you approve it or not.'],
  4: ['Open the <b>chat</b> to ask the testers who reported a problem for more detail.', 'Click <b>Make a ticket</b>. The AI writes a draft from the comments and the chat.', 'Check every field and fix anything that is wrong.', 'When the clarity check is all ✓, click <b>Create ticket</b>.'],
  6: ['Start with <b>What stands out</b>: plain-English patterns found in this test cycle.', 'The bars show which screens get the most bug reports. The grid shows every step for every tester.', 'A row of ✗ usually means a real problem; a column of ✗ can mean one tester\'s setup. Click a cell to open that result.'],
  5: ['Tickets made in the Ticket Drafter appear here.', 'Change a status when a developer starts or fixes something. The testers who reported it are told automatically.']
};
function guide(id) {
  if (S.hideGuide[id]) return `<button class="btn link small guide-show" data-a="showGuide" data-v="${id}">Show help for this page</button>`;
  return `<div class="guide"><span class="gi">${I.bulb}</span><div><b>What to do here</b><ol>${(CFG.auth && id === 1 ? GUIDE_LOGIN1 : GUIDE[id]).map(x => `<li>${x}</li>`).join('')}</ol></div><button class="btn sm" data-a="hideGuide" data-v="${id}">Got it</button></div>`;
}
// Each comment has its own chat (UAT manager and the tester), opened in the side panel.
// Which comments share a chat: every comment of a merged problem, otherwise just this one.
function chatGroup(cid) {
  const g = triage().groups.find(x => S.groups[x.anchor] === true && x.members.some(m => m.id === cid && S.mem[m.id] === 'in'));
  if (!g) return { ids: [cid], p: null };
  const ins = g.members.filter(m => S.mem[m.id] === 'in'); if (ins.length < 2) return { ids: [cid], p: null };
  const P = problems(), pid = 'g:' + g.anchor, st = step(ins[0].step);
  const p = [...P.bugs, ...P.ideas].find(x => x.pid === pid) || { pid, kind: 'bug', members: ins, merged: true, title: `${st.screen || st.scen}: ${short(ins[0].text, 60)}` };
  return { ids: ins.map(m => m.id), p };
}
function chatMsgs(g) {
  const out = [];
  g.ids.forEach(id => { const it = itemById(id); if (it) it.thread.forEach(m => out.push({ id: m.id, from: m.from === 'manager' ? 'manager' : id.split('|')[0], text: m.text, at: m.at, img: m.img })); });
  if (g.p) (S.chats[g.p.pid] || []).forEach(m => out.push(m));   // older group-chat messages
  const t = m => /T/.test(m.at || '') ? m.at : '';
  return out.sort((a, b) => t(a) < t(b) ? -1 : t(a) > t(b) ? 1 : 0);
}
const chatPeople = g => [...new Set(g.ids.map(id => id.split('|')[0]))];
function threadHTML(cid, role) {
  const it = itemById(cid); if (!it) return '';
  const g = chatGroup(cid), list = chatMsgs(g), people = chatPeople(g);
  if (!list.length) return role === 'manager'
    ? `<button class="btn ${it.thin ? 'sm primary' : 'link small'}" data-a="openPanel" data-t="thread" data-k="${esc(cid)}" style="align-self:flex-start">${people.length > 1 ? `Open a chat with ${esc(people.join(' and '))}` : it.thin ? `Ask ${esc(people[0])} for more detail` : `Ask ${esc(people[0])} a question`}</button>`
    : `<button class="btn link small" data-a="openPanel" data-t="thread" data-k="${esc(cid)}" style="align-self:flex-start">Message the UAT manager about this comment</button>`;
  return launcher('thread', cid, people.length > 1 ? `Group chat · UAT manager, ${people.join(', ')}` : role === 'manager' ? `Chat with ${people[0]}` : 'Chat with the UAT manager', list.length, list[list.length - 1], g.ids);
}
function launcher(t, k, title, n, last, ids) {
  const on = S.panel && (ids || [k]).includes(S.panel.k);
  return `<button class="chatlaunch ${on ? 'on' : ''}" data-a="openPanel" data-t="${t}" data-k="${esc(k)}"><span class="stack" style="gap:2px;min-width:0"><b>${esc(title)}</b><span class="small muted cl-last">${last ? `${last.from === 'manager' ? 'UAT manager' : esc(last.from)}: ${esc(last.text || 'Photo')}${last.text && last.img ? ' · photo' : ''}` : 'No messages yet'}</span></span><span class="small muted">${n} message${n !== 1 ? 's' : ''} ›</span></button>`;
}
const catChip = i => i.cat === 'nonbug' ? '<span class="chip c-idea">Non-bug feedback</span>' : '<span class="chip c-bug">Bug feedback</span>';
const shotHTML = (src, alt) => src ? `<button class="shotbtn" data-a="zoom" aria-label="Open the picture full size"><img class="shotimg" src="${esc(src)}" alt="${esc(alt || 'Screenshot attached by the tester')}"></button>` : '';
const shotOf = c => c.primary && c.shot ? shotHTML(c.shot, `Screenshot from ${c.tester}, step ${c.step}`) : '';
const KIND = { assign: ['New step', 'var(--accent)'], question: ['Question', 'var(--accent)'], reply: ['Reply', 'var(--accent)'], update: ['Status update', 'var(--ok)'], feedback: ['New feedback', 'var(--warn)'], complete: ['Test completed', 'var(--ok)'] };
function noteList(to) {
  const ns = S.notes.filter(n => n.to === to);
  if (!ns.length) return '<div class="empty small">No messages yet.</div>';
  return ns.map(n => `<button class="nitem ${n.read ? '' : 'unread'}" data-a="openNote" data-v="${esc(n.id)}"><span class="dot"></span><span class="stack" style="gap:2px"><span class="kind" style="color:${(KIND[n.kind] || KIND.update)[1]}">${(KIND[n.kind] || KIND.update)[0]}</span><span class="t">${esc(n.text)}</span></span><span class="tm">${esc(n.at)}</span></button>`).join('');
}
const stepUnder = c => `<span class="stepdesc">${esc(stepLine(c))} · ${esc(step(c.step).act)} · ${c.r === 'pass' ? 'Pass' : 'Fail'}</span>`;
const stepLine = c => { const st = step(c.step); return `Step ${st.step} · ${st.scen}${st.screen ? ' · ' + st.screen + ' screen' : ''}`; };
