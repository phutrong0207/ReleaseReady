/* ReleaseReady · views/trends.js
   Section 6: Trends (hotspot steps and patterns across the cycle). */
'use strict';

// Patterns across the whole test cycle: where reports come from, which steps fail for whom, and what that suggests.
const placeOf = s => s.screen || s.scen || 'No screen';
const resOf = (t, st) => { const r = S.res[t + '|' + st]; return r && r.saved ? r : null; };
function trendStats() {
  const T = triage(), ts = testers(), reports = T.cs.filter(c => c.cat !== 'nonbug'), ideas = T.cs.filter(c => c.cat === 'nonbug');
  // A comment grouped with comments about the same problem on another screen is counted where that problem is (the step most of the group came from).
  const at = {};
  T.groups.forEach(g => { if (g.members.length < 2) return; const n = {}; g.members.forEach(m => { n[m.step] = (n[m.step] || 0) + 1; });
    const first = g.members.slice().sort((a, b) => a.seq - b.seq)[0].step, home = Object.keys(n).sort((a, b) => n[b] - n[a] || (a === first ? -1 : b === first ? 1 : 0))[0];
    g.members.forEach(m => { if (m.step !== home) at[m.id] = home; }); });
  const stepOfReport = c => at[c.id] || c.step;
  const rows = S.script.map(s => {
    const ran = s.who.filter(t => resOf(t, s.step)), fails = ran.filter(t => resOf(t, s.step).r === 'fail'), rep = reports.filter(c => stepOfReport(c) === s.step);
    return { s, place: placeOf(s), assigned: s.who.length, ran: ran.length, fails: fails.length, reports: rep.length, testers: new Set(rep.map(c => c.tester)), thin: rep.filter(c => c.thin).length, ideas: ideas.filter(c => c.step === s.step).length };
  });
  const places = {};
  rows.forEach(r => { const p = places[r.place] = places[r.place] || { place: r.place, scens: new Set(), steps: [], ran: 0, fails: 0, reports: 0, testers: new Set(), thin: 0, ideas: 0, open: 0 };
    p.scens.add(r.s.scen); p.steps.push(r.s.step); p.ran += r.ran; p.fails += r.fails; p.reports += r.reports; p.thin += r.thin; p.ideas += r.ideas; r.testers.forEach(t => p.testers.add(t)); });
  S.tickets.forEach(t => { if (t.status === 'Done') return; const st = new Set((t.ev || []).map(e => e.step)); Object.values(places).forEach(p => { if (p.steps.some(x => st.has(x))) p.open++; }); });
  const placeList = Object.values(places).filter(p => p.reports || p.ran).sort((a, b) => b.reports - a.reports || b.fails - a.fails || a.place.localeCompare(b.place));
  const spread = T.groups.map(g => ({ g, steps: [...new Set(g.members.map(m => m.step))] })).filter(x => x.steps.length > 1);
  const per = ts.map(t => { const ran = assigned(t).filter(s => resOf(t, s.step)), f = ran.filter(s => resOf(t, s.step).r === 'fail');
    return { t, ran: ran.length, fails: f.length, env: (ran.map(s => resOf(t, s.step).env).find(Boolean) || '') }; });
  return { reports, ideas, rows, placeList, spread, per, ts, ran: rows.reduce((a, r) => a + r.ran, 0) };
}
function trendInsights(x) {
  const out = [], total = x.reports.length, pc = (a, b) => b ? Math.round(a / b * 100) + '%' : '0%';
  const top = x.placeList[0];
  if (top && top.reports) {
    const next = x.placeList[1], lead = !next || top.reports > next.reports;
    out.push(['hot', `<b>${esc(top.place)}</b> ${lead ? 'attracts the most reports' : 'is joint top for reports'}: ${top.reports} of ${total} (${pc(top.reports, total)}), from ${plural(top.testers.size, 'tester')}.${top.open ? ` ${plural(top.open, 'ticket')} for this screen ${top.open === 1 ? 'is' : 'are'} still open.` : ''}`]);
  }
  const worst = x.rows.filter(r => r.ran >= 2 && r.fails).sort((a, b) => b.fails / b.ran - a.fails / a.ran || b.ran - a.ran)[0];
  if (worst) out.push(['fail', `Step ${esc(worst.s.step)} ("${esc(short(worst.s.act, 60))}") failed for ${worst.fails === worst.ran ? 'every tester who ran it' : `${worst.fails} of the ${worst.ran} testers who ran it`} (${worst.fails}/${worst.ran}).`]);
  x.spread.slice(0, 2).forEach(({ g, steps }) => out.push(['spread', `One problem was reported on ${steps.length} different steps (${steps.map(st => `${esc(st)} ${esc(placeOf(step(st)))}`).join(', ')}): "${esc(short(g.members[0].text, 70))}". It may affect more than one screen, so it is worth checking each place.`]));
  const per = x.per.filter(p => p.ran >= 3);   // too few results to call a pattern otherwise
  per.forEach(p => { const others = per.filter(o => o !== p), oRan = others.reduce((a, o) => a + o.ran, 0), oF = others.reduce((a, o) => a + o.fails, 0), rate = p.fails / p.ran, oRate = oRan ? oF / oRan : 0;
    if (others.length >= 2 && p.fails >= 2 && rate >= 0.75 && rate - oRate >= 0.4) out.push(['who', `<b>${esc(p.t)}</b> failed ${p.fails} of ${p.ran} steps, far more than the other testers (${pc(oF, oRan)}). Check ${esc(p.t)}'s setup${p.env ? ` (${esc(p.env)})` : ''} before treating every report as an app bug.`]); });
  const thin = x.rows.filter(r => r.thin);
  if (thin.length) out.push(['thin', `${thin.length === 1 ? 'Step' : 'Steps'} ${thin.map(r => esc(r.s.step)).join(', ')} got comments that need more detail. The ${thin.length === 1 ? 'step may be' : 'steps may be'} unclear, or testers may need help saying what they saw.`]);
  const untested = x.rows.filter(r => r.assigned && !r.ran);
  if (untested.length) out.push(['wait', `Nobody has tested ${untested.length === 1 ? 'step' : 'steps'} ${untested.map(r => esc(r.s.step)).join(', ')} yet.`]);
  const clean = x.rows.filter(r => r.ran >= 2 && !r.fails && !r.reports);
  if (clean.length) out.push(['ok', `${clean.length === 1 ? 'Step' : 'Steps'} ${clean.map(r => esc(r.s.step)).join(', ')} passed for everyone who ran ${clean.length === 1 ? 'it' : 'them'}, with no problems reported.`]);
  return out;
}
const TREND_ICON = { hot: '🔥', fail: '✗', spread: '↔', who: '👤', thin: '?', wait: '…', ok: '✓' };
function v6() {
  const x = trendStats(), head = `<section class="panel"><div class="phead"><div><span class="eyebrow">Section 6 · across the test cycle</span><h2>Trends</h2><p class="muted">Patterns across every result and comment in this test cycle: which screens attract the most reports, which steps fail and for whom, and what that suggests. Counts update as testers add results.</p></div></div>`;
  if (!x.ran && !x.reports.length) return head + '<div class="empty"><b>No results yet</b><span>Trends appear once testers start saving results.</span></div></section>';
  const ins = trendInsights(x);
  const max = Math.max(1, ...x.placeList.map(p => p.reports));
  const bars = x.placeList.map(p => { const w = p.reports / max * 100, fr = p.ran ? `${p.fails}/${p.ran} failed` : 'not tested yet';
    const tip = `${p.place}: ${plural(p.reports, 'report')} from ${plural(p.testers.size, 'tester')}, ${fr}${p.open ? `, ${plural(p.open, 'open ticket')}` : ''}`;
    return `<div class="tbar" title="${esc(tip)}"><div class="tlabel"><b>${esc(p.place)}</b><span class="small muted">${esc([...p.scens].join(', '))} · ${plural(p.steps.length, 'step')}</span></div>
      <div class="ttrack" aria-hidden="true"><i style="width:${w}%"></i></div>
      <div class="tval small"><b class="mono">${p.reports}</b> ${p.reports === 1 ? 'report' : 'reports'} · ${plural(p.testers.size, 'tester')} · ${fr}${p.open ? ` · <span class="chip c-bug">${plural(p.open, 'open ticket')}</span>` : ''}${p.thin ? ` · <span class="chip c-thin">${p.thin} vague</span>` : ''}</div></div>`; }).join('');
  const cell = (t, r) => { const s = r.s; if (!s.who.includes(t)) return `<td class="hc na" title="${esc(t)} · step ${esc(s.step)}: not assigned"><span class="sr">Not assigned</span></td>`;
    const res = resOf(t, s.step); if (!res) return `<td class="hc wait" title="${esc(t)} · step ${esc(s.step)}: not tested yet">…<span class="sr">Not tested yet</span></td>`;
    const its = res.items.filter(i => i.cat !== 'nonbug'), first = its.length ? ' · ' + its.map(i => `"${short(i.text, 70)}"`).join(' · ') : '';
    return `<td class="hc ${res.r === 'pass' ? 'pass' : 'fail'}" title="${esc(`${t} · step ${s.step}: ${res.r === 'pass' ? 'Pass' : 'Fail'}${first}`)}"><button class="hcbtn" data-a="trendGo" data-t="${esc(t)}" data-s="${esc(s.step)}" aria-label="${esc(`${t}, step ${s.step}: ${res.r === 'pass' ? 'Pass' : 'Fail'}. Open in Testing progress`)}">${res.r === 'pass' ? '✓' : '✗'}</button></td>`; };
  const heat = x.rows.map(r => `<tr><th scope="row"><span class="mono">${esc(r.s.step)}</span> <span class="small muted">${esc(r.place)}</span><div class="small hact">${esc(short(r.s.act, 48))}</div></th>${x.ts.map(t => cell(t, r)).join('')}<td class="mono small hnum">${r.ran ? `${r.fails}/${r.ran}` : '–'}</td><td class="mono small hnum">${r.reports || '–'}</td></tr>`).join('');
  return head + `
  <div class="stack"><span class="eyebrow">What stands out</span>
    ${ins.length ? `<ul class="tins">${ins.map(([k, h]) => `<li class="tin t-${k}"><span class="tic" aria-hidden="true">${TREND_ICON[k]}</span><span>${h}</span></li>`).join('')}</ul>` : '<div class="empty small">Nothing stands out yet. Keep testing.</div>'}
  </div>
  <div class="stack"><div class="row between"><span class="eyebrow">Where reports come from, by screen</span><span class="small muted">${plural(x.reports.length, 'bug report')} · most first · a report about the same problem as reports elsewhere counts where that problem is</span></div>
    <div class="tbars">${bars || '<div class="empty small">No bug reports yet.</div>'}</div>
  </div>
  <div class="stack"><div class="row between"><span class="eyebrow">Every step, for every tester</span>
    <span class="row small hlegend"><span><i class="hc pass">✓</i> Pass</span><span><i class="hc fail">✗</i> Fail</span><span><i class="hc wait">…</i> Not tested yet</span><span><i class="hc na"></i> Not assigned</span><span class="muted">Hover a square to read the tester's comments</span></span></div>
    <div class="tablewrap"><table class="heat"><thead><tr><th scope="col">Step</th>${x.ts.map(t => `<th scope="col" class="hcol">${esc(t)}</th>`).join('')}<th scope="col" class="hnum" title="How many testers failed this step, out of the testers who ran it">Failed<span class="hsub">of those who ran it</span></th><th scope="col" class="hnum" title="Bug comments about this step. A comment about the same problem as comments on another step is counted where that problem is.">Bug reports<span class="hsub">comments about this step</span></th></tr></thead><tbody>${heat}</tbody></table></div>
    <p class="small muted">Click a ✓ or ✗ to open that tester's result in Testing progress. A row of ✗ points to a problem in the app; a column of ✗ can point to one tester's device or setup.</p>
  </div>
  <div class="row between"><span></span><button class="btn primary" data-a="sec" data-v="3">Go to bugs and comments →</button></div></section>`;
}
