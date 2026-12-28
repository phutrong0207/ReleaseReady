/* ReleaseReady · jira.js
   Jira: sending tickets, and checking the Jira space (import, match, statuses) through the server. */
'use strict';

const jiraOf = t => t && t.d && t.d.jira;
const jiraLink = t => jiraOf(t) ? ` <a class="jiralink small" href="${esc(t.d.jira.url)}" target="_blank" rel="noopener" title="Open in Jira">${esc(t.d.jira.key)} ↗</a>${t.d.jira.by === 'summary' ? '<span class="small muted"> (matched by summary)</span>' : ''}`
  : t.src === 'Jira' && t.d && t.d.url ? ` <a class="jiralink small" href="${esc(t.d.url)}" target="_blank" rel="noopener" title="Open in Jira">Open ↗</a>` : '';
function jiraBarHTML(mine) {
  if (!CFG.jira) return '<p class="small muted">To send tickets straight to Jira, and check new comments against your Jira tickets, connect Jira on the server (see "Connect Jira" in the README). Until then, use the CSV export and import.</p>';
  const toSend = mine.filter(t => !jiraOf(t)), busy = S.jiraBusy, ro = cycleDone(), J = S.jiraSync || {};
  const proj = S.jiraProject || CFG.jira.project || '';
  const ago = S.jiraAt ? agoText(S.jiraAt) : '';
  const undo = (J.matched || []).filter(m => { const t = S.tickets.find(x => x.key === m.local); return t && jiraOf(t) && t.d.jira.key === m.jira; });
  return `<div class="jirabox"><div class="jirahead"><b>Jira</b><span class="small muted">Connected to ${esc(CFG.jira.site)}. New tester comments are checked against the issues in this Jira space, and tickets you send keep the testers' own words and screenshots.</span></div>
    <div class="jiractl"><label class="jirakey" for="jira-proj">Project key<input type="text" id="jira-proj" data-a="jiraProj" value="${esc(proj)}" placeholder="e.g. UAT" maxlength="20" ${ro ? 'disabled' : ''}></label>
    <button class="btn sm primary" data-a="jiraPush" ${toSend.length && !busy && !ro ? '' : 'disabled'}>${busy === 'push' ? 'Sending…' : `Send ${toSend.length} new ticket${toSend.length !== 1 ? 's' : ''} to Jira`}</button>
    <button class="btn sm" data-a="jiraSync" ${!busy && !ro ? '' : 'disabled'}>${busy === 'sync' ? 'Checking Jira…' : 'Check Jira now'}</button>
    <label class="jirachk"><input type="checkbox" data-a="jiraDone" ${S.jiraDone ? 'checked' : ''} ${ro ? 'disabled' : ''}> Include Done issues</label></div>
    <span class="small muted">${ago ? `Last checked with Jira ${ago}. ` : 'Not checked with Jira yet. '}ReleaseReady checks again by itself when you open Bugs and comments or Existing tickets.</span>
    ${S.jiraMsg ? `<div class="${S.jiraMsg.bad ? 'q' : 'note'} small" role="status">${esc(S.jiraMsg.text)}</div>` : ''}
    ${undo.length ? `<div class="stack" style="gap:4px"><span class="small"><b>Matched by summary.</b> These Jira issues look like tickets made here (probably from an earlier CSV export), so they were linked instead of copied:</span>${undo.map(m => `<div class="row"><span class="small"><span class="mono">${esc(m.local)}</span> ↔ <span class="mono">${esc(m.jira)}</span> "${esc(m.summary)}"</span><button class="btn link small" data-a="jiraUnlink" data-v="${esc(m.local)}">Not the same</button></div>`).join('')}</div>` : ''}</div>`;
}
// Bring a Jira space into this test cycle: link issues that came from here, update the ones already imported, import the rest.
function mergeJira(j) {
  const res = { imported: 0, updated: 0, matched: [], status: [], told: new Set() };
  const byJira = new Map(S.tickets.filter(t => jiraOf(t)).map(t => [t.d.jira.key, t]));
  const mapP = v => /highest|high|critical|blocker|urgent/i.test(v) ? 'High' : /lowest|low|trivial|minor/i.test(v) ? 'Low' : 'Medium';
  const scen = [...new Set(S.script.map(x => x.scen))];
  const status = (t, v) => { if (t.status === v) return; setTicketStatus(t, v).forEach(n => res.told.add(n)); res.status.push(`${t.key} is now ${v.toLowerCase()}`); };
  const thisName = ((curCycle() || {}).name || '');
  j.issues.forEach(is => {
    let mine = byJira.get(is.key);
    if (S.jiraNo[is.key] === 'unlinked') return;   // the manager unlinked this issue: it stays in Jira, but not here
    if (!mine && is.fromRR && is.fromRR.cycleName === thisName && S.jiraNo[is.key] === undefined) { const t = S.tickets.find(x => x.key === is.fromRR.key && x.src === 'UAT' && !jiraOf(x)); if (t) { t.d = { ...(t.d || {}), jira: { key: is.key, url: is.url, at: j.at, by: 'footer' } }; mine = t; } }
    if (!mine && S.jiraNo[is.key] === undefined) {   // an older CSV export: the same summary
      const t = S.tickets.find(x => x.src === 'UAT' && !jiraOf(x) && normSum(x.summary) === normSum(is.summary) && normSum(is.summary));
      if (t) { t.d = { ...(t.d || {}), jira: { key: is.key, url: is.url, at: j.at, by: 'summary' } }; mine = t; res.matched.push({ local: t.key, jira: is.key, summary: is.summary }); }
    }
    if (mine) { byJira.set(is.key, mine); status(mine, is.status); return; }
    const t = { key: is.key, summary: is.summary, type: /bug|defect/i.test(is.type) || !is.type ? 'Bug' : 'Improvement', priority: mapP(is.priority),
      epic: scen.find(sc => sc.toLowerCase() === String(is.epic).toLowerCase()) || is.epic || '', src: 'Jira',
      d: { imported: true, description: is.description, actual: is.description.slice(0, 600), url: is.url, statusName: is.statusName, space: String(is.key).split('-')[0] } };
    const old = S.tickets.find(x => x.key === is.key);
    if (old && old.src !== 'Jira') return;   // a ticket made here already has this key: leave it alone
    if (old) {
      const before = JSON.stringify([old.summary, old.type, old.priority, old.epic, old.d && old.d.description]);
      Object.assign(old, { summary: t.summary, type: t.type, priority: t.priority, epic: t.epic, d: { ...(old.d || {}), ...t.d } });
      if (JSON.stringify([old.summary, old.type, old.priority, old.epic, old.d.description]) !== before) res.updated++;
      status(old, is.status);
    } else { S.tickets.push(Object.assign(t, { status: is.status, links: 0, ev: [], seq: 0 })); res.imported++; }
  });
  Object.entries(j.statuses || {}).forEach(([key, v]) => { const t = S.tickets.find(x => x.key === key); if (t) status(t, v.status); });
  return res;
}
let jiraAuto = 0;
// Check Jira by itself when the UAT manager opens Bugs and comments or Existing tickets (at most every 3 minutes)
function autoJira() {
  if (!CFG.jira || S.boot !== 'ready' || S.role !== 'manager' || cycleDone() || S.jiraBusy || (ME && ME.demo)) return;
  if (![3, 5].includes(S.sec) || Date.now() - jiraAuto < 3 * 60 * 1000) return;
  if (!/^[A-Z][A-Z0-9_]{1,19}$/.test((S.jiraProject || CFG.jira.project || '').toUpperCase())) return;
  jiraAuto = Date.now(); jiraSyncNow(true);
}
async function jiraSyncNow(auto) {
  const cy = CY.cur, project = (S.jiraProject || (CFG.jira || {}).project || '').toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{1,19}$/.test(project)) { S.jiraMsg = { bad: true, text: 'Enter the Jira project key first, for example UAT (it is the start of every issue key in that space, like UAT-12).' }; render(); return; }
  S.jiraBusy = 'sync'; if (!auto) S.jiraMsg = null; render();
  try {
    if (!(await flushCycle())) throw new Error('Your last changes are not saved yet. Check the connection and try again.');   // the server reads the links from the database
    const j = await api('/api/jira/sync', { cycle: cy, project, includeDone: !!S.jiraDone });
    if (CY.cur !== cy || S.boot !== 'ready') return;   // left the test cycle while waiting
    const r = mergeJira(j); S.jiraAt = j.at;
    S.jiraSync = { matched: [...((S.jiraSync || {}).matched || []), ...r.matched] };
    const parts = [r.imported && `${r.imported} new issue${r.imported > 1 ? 's' : ''} imported`, r.updated && `${r.updated} updated`, r.matched.length && `${r.matched.length} matched to tickets made here`, r.status.length && r.status.join('; ')].filter(Boolean);
    if (parts.length) S.jiraMsg = { text: `From Jira ${project}: ${parts.join(' · ')}.${r.told.size ? ' Told: ' + [...r.told].join(', ') + '.' : ''}` };
    else if (!auto) S.jiraMsg = { text: `Checked ${j.issues.length} issue${j.issues.length !== 1 ? 's' : ''} in Jira ${project}: nothing new.` };
    schedulePersist();
  } catch (err) { if (!auto || !S.jiraMsg) S.jiraMsg = { bad: true, text: err.message }; }
  finally { S.jiraBusy = null; render(); }
}
