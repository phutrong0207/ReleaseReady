/* ReleaseReady · views/bugs.js
   Section 3: Bugs and comments (duplicates, known problems, ideas, approvals). */
'use strict';

const apprRow = c => { const d = S.appr[c.id];
  return !d ? `<div class="row"><button class="btn go" data-a="approve" data-k="${esc(c.id)}" data-v="yes">Approve as a problem</button><button class="btn" data-a="approve" data-k="${esc(c.id)}" data-v="no">Don't approve</button></div>`
    : `<div class="row"><span class="toast">${d === 'yes' ? 'Approved. It is now in the Ticket Drafter.' : 'Not approved. It stays in the test record.'}</span><button class="btn link small" data-a="approve" data-k="${esc(c.id)}" data-v="">${undoLabel([c.id])}</button></div>`; };
// Shown instead of approving when a comment is marked "Needs more detail".
function confirmHTML(match) {
  const q = S.confirm; if (!q || !match(q)) return '';
  const who = [...new Set(q.ids.map(id => id.split('|')[0]))], names = who.join(' and ');
  const attrs = Object.entries(q.data).filter(([x]) => x !== 'a' && x !== 'sure').map(([x, y]) => `data-${x}="${esc(y)}"`).join(' ');
  return `<div class="ask"><b>${esc(names)}'s comment${q.ids.length > 1 ? 's are' : ' is'} marked "Needs more detail".</b><span class="small">A developer may not be able to act on it yet. Are you sure you want to approve it, or would you like to ask ${esc(who.length > 1 ? 'them' : names)} for more detail first?</span>
  <div class="row"><button class="btn sm go" data-a="${q.a}" ${attrs} data-sure="1">Yes, approve it</button><button class="btn sm primary" data-a="askFirst">Ask ${esc(who.length > 1 ? 'them' : names)} first</button><button class="btn sm" data-a="cancelConfirm">Cancel</button></div></div>`;
}
function v3() {
  const T = triage();
  if (!T.cs.length) return `<section class="panel"><div class="phead"><div><span class="eyebrow">Section 3 · duplicate finder</span><h2>Bugs and comments</h2></div></div><div class="empty"><b>No bugs or comments yet</b><span>Failed steps and extra comments from testers appear here.</span></div></section>`;
  // Every card has a type (dup, known, idea, bug) and says whether it still needs a decision, so the boxes above can filter.
  const byScen = {}; let pt = '', pw = false;
  const place = (scen, html) => (byScen[scen] = byScen[scen] || []).push({ html, type: pt, wait: pw });
  const quoteHead = (c, chip) => `<div class="row between"><div class="row">${chip}${c.thin ? '<span class="chip c-thin">Needs more detail</span>' : ''}${c.edited ? '<span class="chip c-grey">Edited</span>' : ''}<h3>${esc(c.tester)}: <span class="quote" style="font-weight:400">"${esc(c.text)}"</span></h3></div></div>${stepUnder(c)}${shotOf(c)}`;
  // A comment kept apart from a duplicate group: its own card, decided on its own.
  const sepCard = (c, g, note) => { pt = 'bug'; pw = !S.appr[c.id];
    place(step(c.step).scen, `<div class="box ${!S.appr[c.id] ? 'hl' : ''}">${quoteHead(c, '<span class="chip c-new">Separate comment</span>')}<div class="row"><span class="small muted">${note}</span><button class="btn link small" data-a="undoMerge" data-g="${esc(g.anchor)}">Undo the merge decision</button></div>${apprRow(c)}${confirmHTML(q => q.data.k === c.id)}${told(c)}${threadHTML(c.id, 'manager')}</div>`); };
  T.groups.forEach(g => {
    g.members.forEach(c => { if (S.sel[c.id] === undefined) S.sel[c.id] = memberScore(c, g).score >= 60; });
    const merged = S.groups[g.anchor], scores = g.members.map(c => memberScore(c, g).score), avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    const a0 = g.members[0], st0 = step(a0.step), gk = 'g:' + g.anchor;
    if (merged === false) { g.members.forEach(c => sepCard(c, g, 'You chose not to merge it with the possible duplicates.')); return; }
    if (merged === true) {
      const ins = g.members.filter(c => S.mem[c.id] === 'in'), news = g.members.filter(c => !S.mem[c.id]);
      g.members.filter(c => S.mem[c.id] === 'out').forEach(c => sepCard(c, g, 'Not ticked when you merged, so it is a separate comment.'));
      if (!ins.length) return;
      const d = S.appr[gk], row = c => `<div class="member" id="cm3-${esc(c.id)}"><span class="chip c-ok">Merged</span><div class="stack" style="gap:3px"><div class="row"><b>${esc(c.tester)}</b>${c.thin ? '<span class="chip c-thin">Needs more detail</span>' : ''}${c.edited ? '<span class="chip c-grey">Edited</span>' : ''}</div><span class="quote">"${esc(c.text)}"</span>${stepUnder(c)}${shotOf(c)}${S.sent[c.id] || S.pending[c.id] ? told(c) : ''}</div></div>`;
      const late = c => `<div class="member" id="cm3-${esc(c.id)}"><span class="chip c-new">New</span><div class="stack" style="gap:3px"><div class="row"><b>${esc(c.tester)}</b>${c.thin ? '<span class="chip c-thin">Needs more detail</span>' : ''}</div><span class="quote">"${esc(c.text)}"</span>${stepUnder(c)}${shotOf(c)}${(p => p.ai ? `<div class="aiwhy small"><span class="chip c-idea">AI ${p.ai.conf}%</span> ${esc(p.ai.reason)}</div>` : '')(memberScore(c, g))}<div class="row"><span class="small q">Arrived after you merged and looks like the same problem${memberScore(c, g).byAi ? ' (matched by meaning, not wording)' : ''}.</span><button class="btn sm go" data-a="memIn" data-g="${esc(g.anchor)}" data-k="${esc(c.id)}">Add to the merged comment</button><button class="btn sm" data-a="memOut" data-g="${esc(g.anchor)}" data-k="${esc(c.id)}">Keep it separate</button></div></div></div>`;
      if (d && news.length) news.forEach(c => { pt = 'dup'; pw = true;
        place(step(c.step).scen, `<div class="box hl">${quoteHead(c, '<span class="chip c-bug">Possible duplicate</span>')}<div class="why"><b>Looks like the merged comment "${esc(short(ins[0].text, 70))}" (${ins.length} tester${ins.length > 1 ? 's' : ''}${S.ptk[gk] ? ', now ticket ' + esc(S.ptk[gk]) : ''})</b>${(p => p.ai ? `<div class="aiwhy small"><span class="chip c-idea">AI ${p.ai.conf}%</span> ${esc(p.ai.reason)}</div>` : '')(memberScore(c, g))}<span>It arrived after you decided on that comment, so it waits here on its own.</span></div>
        <div class="row"><button class="btn sm go" data-a="memIn" data-g="${esc(g.anchor)}" data-k="${esc(c.id)}">Add to the merged comment</button><button class="btn sm" data-a="memOut" data-g="${esc(g.anchor)}" data-k="${esc(c.id)}">Keep it separate</button></div>${told(c)}${threadHTML(c.id, 'manager')}</div>`); });
      pt = 'dup'; pw = !d;
      place(st0.scen, `<div class="box ${!d ? 'hl' : ''}"><div class="row between"><div class="row"><span class="chip c-bug">Merged comment · ${ins.length}</span><h3>${ins.length > 1 ? `${ins.length} testers reported the same problem` : 'One comment'}${st0.screen ? ' on ' + esc(st0.screen) : ''}</h3></div><button class="btn link small" data-a="undoMerge" data-g="${esc(g.anchor)}">Undo merge</button></div>
      ${!d ? groupKnownHTML(g, ins) : ''}
      <div>${ins.map(row).join('')}${d ? '' : news.map(late).join('')}</div>
      ${ins.length > 1 ? `<div class="stack" style="gap:4px"><span class="small muted">The merged comments share one group chat: you and ${esc(chatPeople(chatGroup(ins[0].id)).join(', '))}. Everyone sees every message.</span>${threadHTML(ins[0].id, 'manager')}</div>` : threadHTML(ins[0].id, 'manager')}
      ${!d ? `<div class="row"><button class="btn go" data-a="approve" data-k="${esc(gk)}" data-v="yes">Approve as one problem</button><button class="btn" data-a="approve" data-k="${esc(gk)}" data-v="no">Don't approve</button><span class="small muted">Approved, it moves to the Ticket Drafter as one problem.</span></div>`
        : `<div class="row"><span class="toast">${d === 'yes' ? 'Approved. It is now one problem in the Ticket Drafter.' : 'Not approved. It stays in the test record.'}</span><button class="btn link small" data-a="approve" data-k="${esc(gk)}" data-v="">${undoLabel(ins.map(x => x.id))}</button></div>`}
      ${confirmHTML(q => q.data.k === gk)}</div>`);
      return;
    }
    const mrow = c => { const p = memberScore(c, g), v = p.score, [l] = lvl(v);
      return `<div class="member" id="cm3-${esc(c.id)}"><input type="checkbox" id="sel-${esc(c.id)}" data-a="sel" data-k="${esc(c.id)}" ${S.sel[c.id] ? 'checked' : ''} aria-label="Include ${esc(c.tester)}'s comment in the merge"><div class="stack" style="gap:3px"><div class="row"><b>${esc(c.tester)}</b>${c.thin ? '<span class="chip c-thin">Needs more detail</span>' : ''}${c.edited ? '<span class="chip c-grey">Edited</span>' : ''}${S.sel[c.id] ? '' : '<span class="chip c-grey">Not ticked: stays a separate comment</span>'}${aiReady() && !aiCovered(c.id) && !p.byAi ? '<span class="chip c-grey">Quick estimate · AI not checked yet</span>' : ''}</div><span class="quote">"${esc(c.text)}"</span>${stepUnder(c)}${shotOf(c)}
      ${p.ai ? `<div class="aiwhy small"><span class="chip c-idea">AI ${p.ai.conf}%</span> ${esc(p.ai.reason)}</div>` : ''}<div class="row small muted"><span>${mark(p.sameStep)} same step</span><span>${mark(p.sameScreen)} same screen</span><span>${mark(p.sim >= 0.5 ? true : p.sim >= 0.3 ? null : false)} wording ${Math.round(p.sim * 100)}% alike</span><span>${mark(errSeen(c))} error or screenshot</span></div>
      ${S.sent[c.id] || S.pending[c.id] ? told(c) : ''}${threadHTML(c.id, 'manager')}</div>
      <span class="mono" style="font-weight:600;color:var(--${l === 'h' ? 'ok' : l === 'm' ? 'warn' : 'bad'})">${v}%</span></div>`; };
    const n = g.members.filter(c => S.sel[c.id]).length;
    pt = 'dup'; pw = true;
    place(st0.scen, `<div class="box hl"><div class="row"><span class="chip c-bug">Possible duplicates</span><h3>${g.members.length} comments may be the same bug${st0.screen ? ' on ' + esc(st0.screen) : ''}</h3></div>${conf(avg, 'Duplicate match')}
    <div class="why"><b>Why grouped</b><span>${g.members.some(c => memberScore(c, g).byAi) ? 'The <b>AI</b> compared what each comment means, together with its step and screen. Its confidence is the score, and its reason is shown under each comment. The ✓ and ✗ facts are checked exactly by the app.' : 'Quick rule estimate (the AI has not read these yet, or is off): same step (35) + same screen (20) + wording alike (up to 30) + both show an error or screenshot (15).'}</span>${scores.some(s => s < 60) ? '<span class="q"><b>Not sure about one comment.</b> Its score is low, so it starts unticked. Tick it if you think it is the same bug.</span>' : ''}</div>
    ${groupKnownHTML(g, g.members)}
    <div>${g.members.map(mrow).join('')}</div>
    ${confirmHTML(q => q.a === 'merge' && q.data.g === g.anchor)}
    <div class="row"><button class="btn go" data-a="merge" data-g="${esc(g.anchor)}" ${n ? '' : 'disabled'}>Merge ${n} ticked comment${n !== 1 ? 's' : ''} into one</button><button class="btn" data-a="noMerge" data-g="${esc(g.anchor)}">Don't merge</button></div><span class="small muted">Merging makes one comment here in Bugs and comments. You then approve it. Unticked comments become separate comments.</span></div>`);
  });
  // Comments linked to the same ticket from one merged group show as ONE merged "Already known" comment
  const kGroups = {}, kSingles = [];
  T.known.forEach(c => { const a = (S.memG || {})[c.id], key = S.knownT[c.id]; if (a && S.known[c.id] === 'link' && key) (kGroups[a + '|' + key] = kGroups[a + '|' + key] || { a, key, members: [] }).members.push(c); else kSingles.push(c); });
  Object.values(kGroups).forEach(kg => { if (kg.members.length < 2) { kSingles.push(...kg.members); return; }
    const t = S.tickets.find(x => x.key === kg.key) || { summary: '', status: '' }, ms = kg.members.sort((a, b) => a.seq - b.seq);
    pt = 'known'; pw = false;
    place(step(ms[0].step).scen, `<div class="box"><div class="row between"><div class="row"><span class="chip c-known">Already known · merged · ${ms.length}</span><h3>${ms.length} testers reported this known problem, linked to ${esc(kg.key)}</h3></div></div>
    <div class="why"><b>Existing ticket ${esc(kg.key)}: "${esc(t.summary)}" (${t.reopened ? 'reopened' : esc(t.status)})</b><span>Linked as one comment, so no second ticket was made. The ticket now counts these reports.</span></div>
    <div>${ms.map(c => `<div class="member"><span class="chip c-ok">Linked</span><div class="stack" style="gap:3px"><b>${esc(c.tester)}</b><span class="quote">"${esc(c.text)}"</span>${stepUnder(c)}${shotOf(c)}${told(c)}</div></div>`).join('')}</div>
    <div class="row"><span class="toast">Linked to ${esc(kg.key)}. Not counted as a unique problem.</span><button class="btn link small" data-a="gKnownUndo" data-g="${esc(kg.a)}" data-t="${esc(kg.key)}">${undoLabel(ms.map(c => c.id))}</button></div>${threadHTML(ms[0].id, 'manager')}</div>`); });
  kSingles.forEach(c => { const cl = c.cl, d = S.known[c.id], t = S.tickets.find(x => x.key === cl.jira) || { summary: '', status: '' };
    pt = 'known'; pw = !d;
    place(step(c.step).scen, `<div class="box ${!d ? 'hl' : ''}">${quoteHead(c, '<span class="chip c-known">Already known</span>')}${conf(cl.conf, `Matches ${cl.jira}`)}<div class="why"><b>Compared with existing ticket ${esc(cl.jira)}: "${esc(t.summary)}" (${t.reopened ? 'reopened' : esc(t.status)})</b>${cl.why.map(w => `<div class="sig">${mark(w[1])}<span>${esc(w[0])}</span></div>`).join('')}</div>
    ${!d ? `<div class="row"><button class="btn go" data-a="known" data-k="${esc(c.id)}" data-t="${esc(cl.jira)}" data-v="link">${cl.closed ? `Link and reopen ${esc(cl.jira)}` : `Link to ${esc(cl.jira)}`}</button><button class="btn" data-a="known" data-k="${esc(c.id)}" data-t="${esc(cl.jira)}" data-v="new">Not the same, approve as a new problem</button></div>${confirmHTML(q => q.data.k === c.id)}` : `<div class="row"><span class="toast">${d === 'link' ? `Linked to ${esc(cl.jira)}. Not counted as a unique problem.` : 'Kept as a new problem.'}</span><button class="btn link small" data-a="known" data-k="${esc(c.id)}" data-t="${esc(cl.jira)}" data-v="">${undoLabel([c.id])}</button></div>`}${told(c)}${threadHTML(c.id, 'manager')}</div>`); });
  T.ideas.forEach(c => { const d = S.idea[c.id];
    pt = 'idea'; pw = !d;
    place(step(c.step).scen, `<div class="box ${!d ? 'hl' : ''}">${quoteHead(c, '<span class="chip c-idea">Good idea</span>')}${conf(IDEA.test(c.text) ? 88 : 72, 'Suggestion, not a bug')}<div class="why"><div class="sig">${mark(true)}<span>The tester marked it as non-bug feedback</span></div><div class="sig">${mark(IDEA.test(c.text) ? true : null)}<span>${IDEA.test(c.text) ? 'Suggestion wording, like "would be great" or "would help"' : 'No clear suggestion wording, so check it'}</span></div></div>
    ${!d ? `<div class="row"><button class="btn go" data-a="idea" data-k="${esc(c.id)}" data-v="add">Add to Good ideas</button><button class="btn" data-a="idea" data-k="${esc(c.id)}" data-v="no">Not for now</button><button class="btn" data-a="idea" data-k="${esc(c.id)}" data-v="bug">It's actually a bug</button></div>${confirmHTML(q => q.data.k === c.id)}` : `<div class="row"><span class="toast">${d === 'add' ? 'Added to Good ideas in Section 4.' : d === 'no' ? 'Checked. Not added to Good ideas.' : 'Treated as a bug.'}</span><button class="btn link small" data-a="idea" data-k="${esc(c.id)}" data-v="">${undoLabel([c.id])}</button></div>`}${told(c)}${threadHTML(c.id, 'manager')}</div>`); });
  T.bugs.forEach(c => (pt = 'bug', pw = !S.appr[c.id], place(step(c.step).scen, `<div class="box ${!S.appr[c.id] ? 'hl' : ''}">${quoteHead(c, '<span class="chip c-new">Unique</span>')}<div class="why"><div class="sig">${mark(false)}<span>No duplicate among other comments, and no matching ticket</span></div></div>${apprRow(c)}${confirmHTML(q => q.data.k === c.id)}${told(c)}${threadHTML(c.id, 'manager')}</div>`)));
  const scenOrder = [...new Set([...S.script.map(s => s.scen), ...Object.keys(byScen)])].filter(s => byScen[s]);
  const B = S.f3b || 'all', F = ['dup', 'known', 'idea', 'bug'].includes(S.f3) ? S.f3 : 'all';
  const inBig = (x, b) => b === 'all' || (b === 'wait' ? x.wait : !x.wait), show = x => inBig(x, B) && (F === 'all' || x.type === F);
  const allCards = Object.values(byScen).flat();
  const scen = scenOrder.map(s => { const cards = byScen[s].filter(show); if (!cards.length) return '';
    const list = T.cs.filter(c => step(c.step).scen === s), fails = new Set(list.filter(c => c.r === 'fail').map(c => c.tester + c.step)).size, hid = !!S.hide3[s], wait = cards.filter(x => x.wait).length;
    return `<div class="scen"><button class="scenhead scentog" data-a="tog3" data-v="${esc(s)}" aria-expanded="${!hid}"><span class="chev">${hid ? '▸' : '▾'}</span><h3>${esc(s)}</h3><span class="small muted">${fails} failed step${fails !== 1 ? 's' : ''} · ${list.length} comment${list.length !== 1 ? 's' : ''}${F !== 'all' || B !== 'all' ? ` · ${cards.length} shown` : ''}</span>${wait ? `<span class="chip c-bug">${wait} to decide</span>` : ''}<span class="small muted togtxt">${hid ? 'Show comments' : 'Hide comments'}</span></button>${hid ? '' : cards.map(x => x.html).join('')}</div>`; }).join('')
    || `<div class="empty small">Nothing here for this filter. <button class="btn link small" data-a="f3reset">Show all comments</button></div>`;
  const BIG = [['all', 'All comments'], ['wait', 'Need your decision'], ['done', 'Resolved']], SMALL = [['dup', 'Possible duplicates'], ['known', 'Already known'], ['idea', 'Good ideas'], ['bug', 'Unique']];
  const filters = `<div class="bigtabs" role="tablist" aria-label="Show comments by status">${BIG.map(([v, l]) => { const n = allCards.filter(x => inBig(x, v)).length;
      return `<button role="tab" class="bigtab ${v}" data-a="f3b" data-v="${v}" aria-selected="${B === v}">${l}<span class="bigcount">${n}</span></button>`; }).join('')}</div>
    <div class="subchips" role="group" aria-label="Show one kind of comment"><span class="small muted">Show:</span>${[['all', 'Every kind']].concat(SMALL).map(([v, l]) => { const n = allCards.filter(x => inBig(x, B) && (v === 'all' || x.type === v)).length;
      return `<button class="subchip ${v}" data-a="f3" data-v="${v}" aria-pressed="${F === v}">${l} <b>${n}</b></button>`; }).join('')}</div>`;
  const pend = pendingTriage();
  return `<section class="panel"><div class="phead"><div><span class="eyebrow">Section 3 · duplicate finder</span><h2>Bugs and comments</h2><p class="muted">Every bug and non-bug comment waits here until you decide. The duplicate finder groups the same bug, checks each comment against tickets already made in this test cycle, and flags good ideas. Only approved comments move on to the Ticket Drafter (unique problems and good ideas). The tester gets a kind message either way.</p></div></div>
  ${aiDupBar()}
  ${filters}
  <div class="row between"><span class="small muted">Cards are counted once: a merged comment is one card. ${B === 'all' && F === 'all' ? 'Pick a status above, then a kind, to narrow the list.' : `<button class="btn link small" data-a="f3reset">Show everything</button>`}</span><span class="row"><button class="btn link small" data-a="togAll" data-v="hide">Hide all comments</button><button class="btn link small" data-a="togAll" data-v="show">Show all comments</button></span></div>
  <div class="stack lg">${scen}</div>
  <div class="row between"><p class="note">${pend ? `${pend} decision${pend > 1 ? 's' : ''} left. Only approved comments move to the Ticket Drafter.` : 'All decided.'}</p><button class="btn primary" data-a="sec" data-v="4">Go to the Ticket Drafter →</button></div></section>`;
}
