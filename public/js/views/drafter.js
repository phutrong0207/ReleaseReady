/* ReleaseReady · views/drafter.js
   Section 4: Ticket Drafter (the ticket form and its clarity check). */
'use strict';

function ticketForm(p) {
  const d = S.drafts[p.pid];
  const f = (k, l, rows, wide) => `<label class="fl ${wide ? 'wide' : ''}" for="f-${k}">${l}${rows ? `<textarea id="f-${k}" rows="${rows}" data-a="edit" data-k="${k}">${esc(d[k])}</textarea>` : `<input type="text" class="full" id="f-${k}" data-a="edit" data-k="${k}" value="${esc(d[k])}">`}</label>`;
  const sel = (k, l, opts) => `<label class="fl" for="f-${k}">${l}<select id="f-${k}" data-a="edit" data-k="${k}">${opts.map(o => `<option ${o === d[k] ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
  const ep = epics().includes(d.epic) ? epics() : [d.epic, ...epics()];
  return `<div class="box hl"><div class="row between"><span class="eyebrow">${d._src === 'ai' ? `New ticket · drafted by AI from ${p.members.length} comment${p.members.length > 1 ? 's' : ''} · check and edit every field` : 'New ticket · basic draft (AI not available) · edit anything'}</span><div class="row">${aiReady() ? `<button class="btn sm" data-a="redraft" data-p="${esc(p.pid)}">Redraft with AI</button>` : ''}<button class="btn link small" data-a="closeForm">Close</button></div></div>${d._note ? `<span class="small muted">${esc(d._note)}</span>` : ''}
  <div class="form">${f('summary', 'Summary', 0, true)}${sel('type', 'Issue type', ['Bug', 'Improvement'])}${sel('epic', 'Linked epic', ep)}
  ${f('description', 'Description', 2, true)}${p.kind === 'idea' ? `${f('steps', 'Where to see it (steps)', 4, true)}${f('actual', 'Current behaviour (how it works today)', 2)}${f('expected', 'Suggested change (the testers\' idea)', 2)}` : `${f('steps', 'Steps to reproduce', 4, true)}${f('expected', 'Expected result (from the test script)', 2)}${f('actual', 'Actual result', 2)}`}
  ${f('env', 'Environment')}${f('labels', 'Labels')}${sel('priority', 'Priority', ['High', 'Medium', 'Low'])}${f('why', 'Why this priority', 2)}</div>
  <div class="why"><b>Evidence attached · testers' original words kept</b>${p.members.map(m => `<span>${esc(m.tester)}, step ${esc(m.step)}: <span class="quote">"${esc(m.text)}"</span>${m.shot && m.primary ? `<span style="display:block;margin-top:4px">${shotOf(m)}</span>` : ''}${m.thread.filter(x => x.from === 'tester').map(x => ` · answered: "${esc(x.text)}"`).join('')}</span>`).join('')}${(S.chats[p.pid] || []).filter(x => x.from !== 'manager').map(x => `<span>${esc(x.from)} in the chat: <span class="quote">"${esc(x.text)}"</span></span>`).join('')}</div>
  <div class="box sunk"><span style="font-weight:600">Clarity check: could a developer act on this without asking?</span><div class="check" id="vchk"></div></div>
  <div class="row"><button class="btn go" id="createBtn" data-a="create" data-p="${esc(p.pid)}">Create ticket</button><button class="btn" id="createAnyway" data-a="askAnyway" data-p="${esc(p.pid)}" hidden>Make a ticket anyway</button><span class="small muted" id="vmsg"></span></div>
  ${S.anyway === p.pid ? `<div class="ask"><b>Make the ticket anyway?</b><span class="small">These items are not clear yet: ${esc(vagueCheck(d, p).filter(c => !c[1]).map(c => c[0]).join('; '))}. The ticket will be marked "Created with gaps" so the developer knows to ask.</span><div class="row"><button class="btn sm go" data-a="create" data-p="${esc(p.pid)}" data-force="1">Yes, make it anyway</button><button class="btn sm" data-a="cancelAnyway">Keep editing</button></div></div>` : ''}</div>`;
}
function renderCheck() {
  const d = S.open && S.drafts[S.open], box = document.getElementById('vchk'); if (!d || !box) return;
  const P = problems(), p = [...P.bugs, ...P.ideas].find(x => x.pid === S.open), ch = vagueCheck(d, p), bad = ch.filter(c => !c[1]).length;
  box.innerHTML = ch.map(c => `<div class="sig">${mark(c[1])}<span>${esc(c[0])}${c[1] ? '' : `<span class="small q" style="display:block">${esc(c[2])}</span>`}</span></div>`).join('');
  document.getElementById('createBtn').disabled = !!bad; const an = document.getElementById('createAnyway'); if (an) an.hidden = !bad;
  document.getElementById('vmsg').textContent = bad ? `Still vague: fix ${bad} item${bad > 1 ? 's' : ''}, or make the ticket anyway.` : 'Clear enough for a developer to act on.';
}
// One list in the Ticket Drafter (unique problems or good ideas), split into "no ticket yet" and "ticket made".
function tdGroup(id, title, chip, list, card, empty, note) {
  const todo = list.filter(p => !S.ptk[p.pid]), done = list.filter(p => S.ptk[p.pid]), td = S.tdOpen || {};
  const sub = (k, label, items, hint) => { const open = td[id + k] !== false;
    return `<div class="tdsub"><button class="tdsubhead" data-a="tdTog" data-v="${id + k}" aria-expanded="${open}"><span class="chev">${open ? '▾' : '▸'}</span><span>${label}</span><span class="tdcount">${items.length}</span>${hint ? `<span class="small muted">${hint}</span>` : ''}</button>
      ${open ? (items.map(card).join('') || `<div class="empty small">${k === 'todo' ? 'Nothing waiting for a ticket.' : 'No tickets made yet.'}</div>`) : ''}</div>`; };
  return `<div class="tdgroup"><div class="tdtitle"><span class="chip ${chip}">${esc(title)}</span><b>${list.length}</b>${note ? `<span class="small muted">${note}</span>` : ''}</div>
    ${list.length ? sub('todo', 'Not made into a ticket yet', todo, todo.length ? 'Click "Make a ticket" on each one.' : '') + sub('done', 'Ticket made', done, '') : `<div class="empty small">${empty}</div>`}</div>`;
}
function v4() {
  const P = problems(), pend = pendingTriage();
  const card = p => { const key = S.ptk[p.pid], dr = S.drafting[p.pid];
    return `<div class="stack"><div class="box ${S.open === p.pid ? 'hl' : ''}"><div class="row between"><div class="row"><span class="chip ${p.kind === 'idea' ? 'c-idea' : 'c-bug'}">${p.kind === 'idea' ? 'Good idea' : p.merged ? `Merged · ${p.members.length} comments` : 'Bug'}</span><h3>${esc(p.title)}</h3></div>${key ? `<span class="chip c-ok">${esc(key)} created</span>` : ''}</div>
    <div class="stack" style="gap:6px">${p.members.map(m => `<div class="stack" style="gap:4px"><span class="small"><b>${esc(m.tester)}:</b> <span class="quote">"${esc(m.text)}"</span></span>${stepUnder(m)}${shotOf(m)}</div>`).join('')}</div>
    ${key ? `<span class="small muted">${[...new Set(p.members.map(m => esc(m.tester)))].join(', ')} told: now ticket ${esc(key)}.</span><button class="btn link small" data-a="seeTicket" data-v="${esc(key)}" style="align-self:flex-start">See ${esc(key)} in existing tickets</button>`
      : dr && dr.status === 'drafting' ? `<div class="row"><span class="chip c-new">AI is writing the ticket draft…</span><span class="small muted"><span class="el" data-from="${dr.at || Date.now()}">${Math.round((Date.now() - (dr.at || Date.now())) / 1000)}</span> s · usually under 20 s. If Gemini is busy it tries a faster model.</span><button class="btn sm" data-a="stopDraft" data-p="${esc(p.pid)}">Stop</button></div>`
      : S.open === p.pid ? '' : `<div class="row"><button class="btn primary" data-a="makeTicket" data-p="${esc(p.pid)}">${dr && dr.status === 'error' ? 'Try again' : 'Make a ticket'}</button>${dr && dr.status === 'error' ? `<span class="small q">${esc(dr.err)}</span><button class="btn sm" data-a="basicDraft" data-p="${esc(p.pid)}">Use a basic draft</button>` : `<span class="small muted">${aiReady() ? 'The AI drafts it. You check and create.' : 'AI is off: a basic draft is used.'}</span>`}</div>`}
    ${chatHTML(p, 'manager')}</div>
    ${S.open === p.pid && !key && S.drafts[p.pid] ? ticketForm(p) : ''}</div>`; };
  return `<section class="panel"><div class="phead"><div><span class="eyebrow">Section 4</span><h2>Ticket Drafter</h2><p class="muted">Approved unique problems and good ideas from Bugs and comments. Open a chat with the testers who reported a problem to ask for more detail. "Make a ticket" asks the AI ticket drafter to write the ticket from every linked comment, the testers' answers and the chat. You check every field. A clarity check stops vague tickets.</p></div></div>
  ${pend ? `<div class="note">${pend} item${pend > 1 ? 's' : ''} in Bugs and comments still need${pend > 1 ? '' : 's'} a decision, so ${pend > 1 ? 'they are' : 'it is'} not shown here yet. <button class="btn link small" data-a="sec" data-v="3">Go to Bugs and comments</button></div>` : ''}
  ${tdGroup('bugs', 'Unique problems', 'c-bug', P.bugs, card, 'No unique problems yet. Approve comments in Bugs and comments.', '')}
  ${tdGroup('ideas', 'Good ideas', 'c-idea', P.ideas, card, 'No good ideas added yet. Add them in Bugs and comments.', 'Not bugs. Make a ticket only if you want to plan it.')}</section>`;
}
