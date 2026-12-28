/* ReleaseReady · views/script.js
   Section 1: Test script (steps and which testers do them). */
'use strict';

function v1() {
  const rows = S.script.map((r, i) => { const used = testers().some(t => S.res[t + '|' + r.step]);
    return `<tr><td>${esc(r.scen)}</td><td class="mono">${esc(r.step)}</td><td>${esc(r.screen)}</td><td>${esc(r.act)}</td><td>${esc(r.exp)}</td><td><div class="row" style="gap:4px">${testers().map(t => `<button class="tchip" aria-pressed="${r.who.includes(t)}" data-a="assign" data-i="${i}" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div></td><td>${used ? '<span class="small muted" title="Testers have results on this step">in use</span>' : `<button class="btn link small" data-a="delStep" data-i="${i}">Remove</button>`}</td></tr>`; }).join('');
  const scens = [...new Set(S.script.map(s => s.scen))];
  return `<section class="panel"><div class="phead"><div><span class="eyebrow">Section 1</span><h2>Test script</h2><p class="muted">The scenarios, steps and expected results testers will follow. Click a name to assign or unassign a tester. Each tester sees only their own steps.</p></div></div>
  <div class="row"><span class="small muted">Testers:</span>${testers().map(t => `<span class="row" style="gap:6px">${av(t, 'av')}<b class="small">${esc(t)}</b></span>`).join('')}
    ${CFG.auth ? `${testers().length ? '' : '<span class="small muted">None yet.</span>'}<button class="btn sm" data-a="accessOpen">+ Invite a tester</button>` : '<input type="text" id="nt-name" placeholder="Add a tester" aria-label="New tester name"><button class="btn sm" data-a="addTester">Add tester</button>'}</div>
  ${S.script.length ? `<div class="tablewrap"><table><thead><tr><th>Scenario</th><th>Step</th><th>Screen</th><th>Action</th><th>Expected result</th><th>Assigned to</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="empty"><b>No steps yet</b><span>Add the first step below, for example scenario "Login", action "Enter email and password", expected "Dashboard opens".</span></div>'}
  <div class="box sunk"><span class="eyebrow">Add a step</span>
    <div class="form"><label class="fl" for="ns-scen">Scenario<input type="text" class="full" id="ns-scen" list="scen-list" placeholder="e.g. Expenses"><datalist id="scen-list">${scens.map(s => `<option value="${esc(s)}">`).join('')}</datalist></label>
    <label class="fl" for="ns-screen">Screen (optional)<input type="text" class="full" id="ns-screen" placeholder="e.g. Add Expense"></label>
    <label class="fl" for="ns-act">Action<input type="text" class="full" id="ns-act" placeholder="e.g. Click Save"></label>
    <label class="fl" for="ns-exp">Expected result<input type="text" class="full" id="ns-exp" placeholder='e.g. "Saved" message shows'></label></div>
    <div class="row"><button class="btn primary sm" data-a="addStep">Add step</button><span class="small muted" id="ns-err"></span></div></div>
  <div class="row between"><p class="note">${S.script.reduce((a, s) => a + s.who.length, 0)} tester-steps across ${S.script.length} step${S.script.length !== 1 ? 's' : ''}.</p><button class="btn primary" data-a="sec" data-v="2">See testing progress →</button></div></section>`;
}
