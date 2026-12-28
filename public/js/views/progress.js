/* ReleaseReady · views/progress.js
   Section 2: Testing progress (results and questions). */
'use strict';

function v2() {
  if (!S.mtester || !testers().includes(S.mtester)) S.mtester = testers()[0];
  const cards = testers().map(t => { const a = assigned(t), d = a.filter(s => isDone(t, s.step)).length, st = d === a.length && a.length ? ['Completed', 'c-ok'] : d ? ['In progress', 'c-bug'] : ['Not started', 'c-grey'];
    return `<button class="pcard" aria-pressed="${S.mtester === t}" data-a="mtester" data-v="${esc(t)}"><span class="row between"><b>${esc(t)}</b><span class="chip ${st[1]}">${st[0]}</span></span><span class="row small"><span class="muted">${d}/${a.length}</span><span class="prog"><i style="width:${a.length ? d / a.length * 100 : 0}%"></i></span></span></button>`; }).join('');
  const t = S.mtester, a = assigned(t);
  const detail = a.map(s => { const k = t + '|' + s.step, res = S.res[k];
    return `<div class="stepcard ${res ? 'done' : ''}"><div class="row between"><div class="stack" style="gap:2px"><span class="eyebrow">${esc(s.scen)} · step ${esc(s.step)}</span><b>${esc(s.act)}</b><span class="small"><span class="muted">Expected:</span> ${esc(s.exp)}</span></div>${res ? `<span class="chip ${res.r === 'pass' ? 'c-ok' : 'c-bad'}">${res.r === 'pass' ? 'Pass' : 'Fail'}</span>` : '<span class="chip c-grey">Not tested yet</span>'}</div>
    ${res ? `<span class="small muted">${esc(res.env)}</span>` + res.items.map(i => `<div class="citem" id="cm-${esc(i.id)}"><div class="row">${catChip(i)}${i.primary ? '<span class="small muted">Reason for result</span>' : ''}${i.thin ? '<span class="chip c-thin">Needs more detail</span>' : ''}${i.edited ? '<span class="chip c-grey">Edited</span>' : ''}</div><span class="quote">"${esc(i.text)}"</span>${i.primary ? shotHTML(res.shot) : ''}${threadHTML(i.id, 'manager')}</div>`).join('') + (res.items.length ? '' : '<span class="small muted">Passed. No comment.</span>') : ''}</div>`; }).join('');
  return `<section class="panel"><div class="phead"><div><span class="eyebrow">Section 2</span><h2>Testing progress</h2><p class="muted">Testers record results in the Tester interface (switch at the top). Here you can follow their progress, read every comment and ask a tester a question under their feedback.</p></div></div>
  <div class="grid3">${cards}</div>
  ${endCycleHTML()}
  <div class="stack"><span class="eyebrow">${esc(t || '')}'s steps</span>${detail || '<div class="empty small">No steps assigned to this tester yet.</div>'}</div>
  <div class="row between"><span></span><button class="btn primary" data-a="sec" data-v="3">Go to bugs and comments →</button></div></section>`;
}
