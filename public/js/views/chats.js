/* ReleaseReady · views/chats.js
   Chats with testers: the chat list, a problem's chat room, and the side panel. */
'use strict';

// Chats: every comment chat in this test cycle, newest first. It opens and closes like the tester's Inbox.
function mgrChats() {
  const seen = new Set(), t = m => /T/.test(m.at || '') ? m.at : '';
  const list = comments().map(c => { const g = chatGroup(c.id), k = g.ids.join(','); if (seen.has(k)) return null; const ms = chatMsgs(g); if (!ms.length) return null; seen.add(k); return { c, g, ms, last: ms[ms.length - 1] }; }).filter(Boolean)
    .sort((a, b) => t(b.last) < t(a.last) ? -1 : t(b.last) > t(a.last) ? 1 : 0);
  const wait = list.filter(x => x.last.from !== 'manager').length, open = S.mchatsOpen && list.length;
  return `<section class="panel mchats"><button class="droptog" data-a="togMChats" aria-expanded="${!!open}"><span class="chev">${open ? '▾' : '▸'}</span><span class="stack" style="gap:2px;text-align:left"><b style="font-size:17px">Chats</b><span class="small muted">${list.length ? `${list.length} chat${list.length !== 1 ? 's' : ''} with testers in this test cycle${wait ? ` · ${wait} waiting for your reply` : ''}` : 'No chats yet. Ask a tester a question under any comment to start one.'}</span></span>${wait ? `<span class="badge inline">${wait}</span>` : ''}</button>
  ${open ? `<div class="stack">${list.map(({ c, g, last }) => `<div class="box"><div class="row between"><div class="stack" style="gap:3px"><div class="row">${catChip(c)}${last.from !== 'manager' ? '<span class="chip c-bug">Waiting for your reply</span>' : ''}<span class="quote small">${esc(c.tester)}: "${esc(c.text)}"</span></div>${stepUnder(c)}</div>${stageChips(stageOf(c))}</div>${threadHTML(c.id, 'manager')}</div>`).join('')}</div>` : ''}</section>`;
}
function chatHTML(p, me) { return threadHTML(p.members[0].id, me === 'manager' ? 'manager' : 'tester'); }
// The side chat panel: like a marketplace "message seller" panel, with the step and comment pinned at the top.
function panelHTML() {
  const P = S.panel; if (!P) return '';
  const me = S.role === 'manager' ? 'manager' : S.me;
  let title, sub, ctx, list, who;
  let k = P.k;
  if (P.t === 'room') { const Pr = problems(), p = [...Pr.bugs, ...Pr.ideas].find(x => x.pid === P.k); if (!p) return ''; k = p.members[0].id; }
  const g = chatGroup(k), people = chatPeople(g), cs = g.ids.map(id => comments().find(x => x.id === id)).filter(Boolean);
  if (!cs.length || (me !== 'manager' && !people.includes(me))) return '';
  if (g.p) {
    title = 'Group chat'; sub = 'UAT manager, ' + people.map(x => x === me ? x + ' (you)' : x).join(', ') + ' · everyone who reported this problem';
    ctx = `<div class="pctx"><span class="eyebrow">${g.p.members.length} comments about one problem${S.ptk[g.p.pid] ? ' · ticket ' + esc(S.ptk[g.p.pid]) : ''}</span><b>${esc(g.p.title)}</b>${cs.map(c => `<div class="pctx-item"><span class="quote small"><b>${esc(c.tester)}${c.tester === me ? ' (you)' : ''}:</b> "${esc(c.text)}"</span>${stepUnder(c)}${shotOf(c)}</div>`).join('')}</div>`;
  } else {
    const c = cs[0], st = step(c.step);
    title = me === 'manager' ? c.tester : 'UAT manager'; sub = me === 'manager' ? 'Tester' : 'About your comment';
    ctx = `<div class="pctx"><span class="eyebrow">${me === 'manager' ? esc(c.tester) + "'s comment" : 'Your comment'}</span><span class="quote">"${esc(c.text)}"</span><div class="row" style="gap:6px">${catChip(c)}<span class="chip ${c.r === 'pass' ? 'c-ok' : 'c-bad'}">${c.r === 'pass' ? 'Pass' : 'Fail'}</span>${c.thin ? '<span class="chip c-thin">Needs more detail</span>' : ''}</div>${shotOf(c)}<div class="pctx-item"><span class="small muted">${esc(stepLine(c))}</span><b class="small">${esc(st.act)}</b><span class="small"><span class="muted">Expected:</span> ${esc(st.exp)}</span></div></div>`;
  }
  list = chatMsgs(g); who = people;
  P.k = k; P.t = 'thread';
  let day = '';
  const msgs = list.map(m => { const d = fmtDay(m.at), sep = d && d !== day ? `<div class="pday">${esc(d)}</div>` : ''; if (d) day = d; const mine = m.from === me;
    return `${sep}<div class="pm ${mine ? 'me' : ''}">${mine ? '' : av(m.from === 'manager' ? 'M' : m.from)}<div class="stack" style="gap:3px;min-width:0"><span class="small muted">${m.from === 'manager' ? 'UAT manager' : esc(m.from)}${mine ? ' (you)' : ''}</span><div class="bub">${m.img ? shotHTML(m.img, 'Photo sent in the chat') : ''}${m.text ? `<span>${esc(m.text)}</span>` : ''}</div><span class="small muted">${esc(fmtTime(m.at))}</span></div></div>`; }).join('');
  const key = P.t + ':' + P.k, hint = me === 'manager' ? 'e.g. What did you see on screen? Did it happen every time?' : 'Write to the UAT manager…';
  return `<aside class="sidepanel" role="dialog" aria-label="${esc(title)}"><div class="ph"><div class="row">${who.length === 1 ? av(me === 'manager' ? who[0] : 'M') : `<span class="avatar av-M">${who.length + 1}</span>`}<div class="stack" style="gap:0"><h3>${esc(title)}</h3><span class="small muted">${esc(sub)}</span></div></div><button class="iconbtn" data-a="closePanel" aria-label="Close chat">${I.x}</button></div>
  ${ctx}
  <div class="pmsgs" id="pmsgs">${msgs || `<div class="empty small">${me === 'manager' ? `Ask ${esc(who.join(' and '))} anything that would make this clearer. ${who.length > 1 ? 'Everyone in the chat sees every message, and the answers go into the AI ticket draft.' : 'They get a notification in My updates, and the answers go into the AI ticket draft.'}` : 'No messages yet.'}</div>`}</div>
  <div class="pcomp">${S.panelImg[key] ? `<div class="pimg">${shotHTML(S.panelImg[key], 'Photo to send')}<button class="btn link small" data-a="pimgClear" data-k="${esc(key)}">Remove</button></div>` : ''}<div class="row" style="align-items:flex-start;flex-wrap:nowrap"><textarea id="pn-input" rows="2" data-a="pdraft" data-k="${esc(key)}" aria-label="Message" placeholder="${esc(hint)}">${esc(S.panelDraft[key] || '')}</textarea><label class="iconbtn attach" title="Attach a photo" aria-label="Attach a photo">${I.img}<input type="file" accept="image/*" data-a="pimg" data-k="${esc(key)}"></label></div></div>
  <button class="btn primary psend" data-a="panelSend">Send message</button></aside>`;
}
