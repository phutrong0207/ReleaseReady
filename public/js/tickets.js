/* ReleaseReady · tickets.js
   Tickets: drafting one from testers' comments, the clarity check, status changes, CSV export and import, and the impact numbers. */
'use strict';

const spaceOf = t => (t.d && t.d.space) || String(t.key).split('-')[0];
const activeSpace = () => CFG.jira ? (S.jiraProject || CFG.jira.project || '').toUpperCase() : '';
function ticketsInUse() {
  const sp = activeSpace(); if (!sp) return S.tickets;
  const linked = new Set(Object.entries(S.knownT || {}).filter(([id]) => S.known[id]).map(([, k]) => k));
  return S.tickets.filter(t => t.src !== 'Jira' || spaceOf(t) === sp || linked.has(t.key));
}
// A ticket's status changed (by hand, or read from Jira): the testers who reported it are told. Returns who was told.
function setTicketStatus(t, value) {
  t.status = value; if (value === 'Done') t.reopened = false;
  if (value === 'To do') return [];
  const P = problems(), T = triage(), ids = new Set();
  [...P.bugs, ...P.ideas].forEach(p => { if (S.ptk[p.pid] === t.key) p.members.forEach(m => ids.add(m.id)); });
  T.known.forEach(c => { if (c.cl.jira === t.key && S.known[c.id] === 'link') ids.add(c.id); });
  const cs = comments().filter(c => ids.has(c.id));
  cs.forEach(c => tell(c.id, value === 'Done' ? MSG.fixed(c, t.key) : MSG.progress(c, t.key), true));
  return [...new Set(cs.map(c => c.tester))];
}
function draft(p) {
  const c = p.members[0], st = step(c.step);
  const answers = p.members.flatMap(m => m.thread.filter(x => x.from === 'tester').map(x => `${m.tester}: ${x.text}`)).concat((S.chats[p.pid] || []).filter(x => x.from !== 'manager').map(x => `${x.from}: ${x.text}`));
  const envs = [...new Set(p.members.map(m => (S.res[m.tester + '|' + m.step] || {}).env).filter(Boolean))];
  return {
    summary: `${st.screen || st.scen}: ${short(c.text, 80)}`, type: p.kind === 'idea' ? 'Improvement' : 'Bug',
    description: `Found during UAT of ${appName()}. Reported by ${[...new Set(p.members.map(m => m.tester))].join(', ')} on step ${[...new Set(p.members.map(m => m.step))].join(' and ')}.${answers.length ? ' Follow-up answers: ' + answers.join('; ') + '.' : ''}`,
    steps: `1. Go to ${st.screen || st.scen}\n2. ${st.act}`, expected: p.kind === 'idea' ? p.members.map(m => `${m.tester}: "${m.text}"`).join(' / ') : expectedOf(p) || st.exp, actual: p.kind === 'idea' ? '' : p.members.map(m => `${m.tester}: "${m.text}"`).join(' / '),
    env: 'UAT · ' + (envs.join('; ') || 'Not reported'), priority: p.kind === 'idea' ? 'Low' : 'Medium', why: '', epic: p.kind === 'idea' ? 'UX improvements' : st.scen, labels: p.kind === 'idea' ? 'uat, idea' : 'uat'
  };
}
async function aiDraft(p, fresh) {
  const pid = p.pid;
  if (!aiReady()) { S.drafts[pid] = Object.assign(draft(p), { _src: 'basic' }); S.open = pid; render(); return; }
  const ctl = new AbortController(); S.drafting[pid] = { status: 'drafting', ctl, at: Date.now() }; S.open = null; render();
  try {
    const envs = [...new Set(p.members.map(m => (S.res[m.tester + '|' + m.step] || {}).env).filter(Boolean))];
    const j = await api('/api/draft-ticket', { app: appName(), kind: p.kind, epics: epics(), envs, members: p.members.map(m => { const st = step(m.step); return { tester: m.tester, step: { scen: st.scen, step: st.step, screen: st.screen, act: st.act, exp: st.exp }, r: m.r, cat: m.cat, shot: !!(m.shot && m.primary), text: m.text, thread: m.thread.map(x => ({ from: x.from, text: x.text })) }; }), chat: (S.chats[p.pid] || []).map(x => ({ from: x.from === 'manager' ? 'UAT manager' : x.from, text: x.text })), fresh: !!fresh }, { signal: ctl.signal });
    const base = draft(p), str = v => typeof v === 'string' ? v.trim() : '';
    S.drafts[pid] = { summary: str(j.summary) || base.summary, type: p.kind === 'idea' ? 'Improvement' : ['Bug', 'Improvement'].includes(j.type) ? j.type : base.type, description: str(j.description) || base.description,
      steps: str(j.steps).replace(/\\n/g, '\n') || base.steps, expected: p.kind === 'idea' && saysSomething(str(j.expected)) ? str(j.expected) : base.expected, actual: saysSomething(str(j.actual)) ? str(j.actual) : base.actual, env: str(j.env) || base.env,
      priority: ['High', 'Medium', 'Low'].includes(j.priority) ? j.priority : base.priority, why: str(j.why), epic: epics().includes(j.epic) ? j.epic : base.epic, labels: str(j.labels) || 'uat', _src: 'ai' };
    delete S.drafting[pid]; S.open = pid;
  } catch (e) {
    const msg = e.name === 'AbortError' ? 'Stopped.' : aiErrorText(e);
    if (S.aiOff) { S.drafts[pid] = Object.assign(draft(p), { _src: 'basic', _note: msg }); delete S.drafting[pid]; S.open = pid; }
    else S.drafting[pid] = { status: 'error', err: msg };
  }
  TRI = null; render();
}
// The clarity check reads what each field says, not how many words it has. Every cross says why, and what would fix it.
const PLACEHOLDER = /^\s*(not reported|n\/?a|none|unknown|tbd|todo|-+|\?+|\.+)\s*\.?\s*$/i;
const vagueOnly = t => { const rest = (t || '').replace(new RegExp(VAGUE.source, 'gi'), ' '); return !tokens(rest).size; };   // nothing left once vague words are taken out
const saysSomething = t => !!(t || '').trim() && !PLACEHOLDER.test(t) && !vagueOnly(t);
const testersWords = p => p ? p.members.map(m => m.text).concat(p.members.flatMap(m => m.thread.filter(x => x.from === 'tester').map(x => x.text))).join(' ') : '';
const expectedOf = p => p ? [...new Set(p.members.map(m => step(m.step).exp).filter(Boolean))].join(' / ') : '';
function vagueCheck(d, p) {
  const words = testersWords(p), st = p ? step(p.members[0].step) : null, where = st ? tokens([st.screen, st.scen, st.act].join(' ')) : new Set();
  const stepLines = (d.steps || '').split('\n').filter(l => /^\s*\d+[.)]/.test(l) && saysSomething(l.replace(/^\s*\d+[.)]/, '')));
  const sum = d.summary || '', sumTok = tokens(sum), sumWhere = [...sumTok].some(w => where.has(w)), sumWhat = [...sumTok].some(w => !where.has(w)) || HAPPENED.test(sum);
  const act = d.actual || '', tw = tokens(words), actSeen = tw.size ? [...tokens(act)].some(w => tw.has(w)) : HAPPENED.test(act) || tokens(act).size > 0;   // it must match what the testers reported
  const quote = words ? ` What the testers wrote: "${short(words, 110)}"` : '';
  if (p && p.kind === 'idea') {
    const sug = d.expected || '', sugIdea = tw.size ? [...tokens(sug)].some(w => tw.has(w)) : saysSomething(sug);
    return [
      ['Summary says what should improve and where', saysSomething(sum) && sumWhere, !saysSomething(sum) ? 'Say what should be better.' : `Say where it applies${st ? `, for example the ${st.screen || st.scen} screen` : ''}.`],
      ['Steps show where to see it (numbered)', stepLines.length >= 1, 'Write numbered lines that lead to the place the idea is about: "1. ...".'],
      ['Current behaviour is described', saysSomething(act), 'Say how the app works today, the thing the idea wants to change.'],
      ['Suggested change matches the idea', saysSomething(sug) && sugIdea, !saysSomething(sug) ? 'Say what should change.' + quote : 'It does not match the idea the testers gave.' + quote],
      ['Environment named', saysSomething(d.env), 'Name the browser and system, for example "UAT · Chrome on Windows".'],
      ['Priority has a reason', saysSomething(d.why), 'Say why this priority, for example "Nice to have, asked for by 1 tester".'],
      ['Linked to an epic', !!d.epic, 'Choose an epic.']
    ];
  }
  return [
    ['Summary says what breaks and where', saysSomething(sum) && sumWhat && sumWhere,
      !saysSomething(sum) ? 'It does not say what goes wrong yet.' : !sumWhere ? `Say where it happens${st ? `, for example the ${st.screen || st.scen} screen` : ''}.` : 'Say what goes wrong there.'],
    ['Steps to reproduce are numbered', stepLines.length >= 1, 'Write the steps as numbered lines: "1. ...".'],
    ['Expected result is stated', saysSomething(d.expected), `Use the expected result from the test script${st ? `: "${expectedOf(p)}"` : ''}.`],
    ['Actual result describes what the testers saw', saysSomething(act) && actSeen,
      !saysSomething(act) ? 'It does not say what the testers saw yet.' + quote : 'It does not match what the testers reported.' + quote],
    ['Environment named', saysSomething(d.env), 'Name the browser and system, for example "UAT · Chrome on Windows".'],
    ['Priority has a reason', saysSomething(d.why), 'Say why this priority, for example "It blocks signing in, reported by 2 testers".'],
    ['Linked to an epic', !!d.epic, 'Choose an epic.']
  ];
}
function csvParse(text) {
  const rows = []; let row = [], f = '', q = false; text = String(text).replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += ch; }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim() !== ''));
}
const csvCell = v => { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
function jiraCSV() {
  const list = S.tickets.filter(t => t.src !== 'Jira');
  const labs = list.map(t => { const d = t.d || {}; return [...new Set(['uat', 'releaseready', ...(d.kind === 'idea' || t.type === 'Improvement' ? ['improvement'] : []), ...String(d.labels || '').split(/[,;]/).map(x => x.trim().toLowerCase().replace(/\s+/g, '-')).filter(Boolean)])]; });
  const nl = Math.max(1, ...labs.map(l => l.length));
  const head = ['Summary', 'Issue Type', 'Priority', 'Status', 'Component', 'Description', ...Array(nl).fill('Labels'), 'UAT key'];
  const rows = list.map((t, i) => { const d = t.d || {}, idea = d.kind === 'idea' || t.type === 'Improvement', ev = t.ev || [];
    const desc = [d.description || t.summary, '', idea ? '*Where to see it*' : '*Steps to reproduce*', d.steps || '-', '', idea ? '*Current behaviour*' : '*Expected result*', (idea ? d.actual : d.expected) || '-', '', idea ? '*Suggested change*' : '*Actual result*', (idea ? d.expected : d.actual) || '-', '', '*Environment*', d.env || '-', '', '*Priority reason*', d.why || '-', '',
      `*Tester evidence (${ev.length + (t.links || 0)} UAT report${ev.length + (t.links || 0) !== 1 ? 's' : ''})*`, ...ev.map(m => `- ${m.tester}: "${m.text}"`), ...(t.links ? [`- plus ${t.links} more linked later in ReleaseReady`] : []), '', `Made in ReleaseReady from UAT cycle "${(curCycle() || {}).name || ''}" as ${t.key}.`].join('\n');
    const l = labs[i]; return [t.summary, idea ? 'Story' : 'Bug', t.priority || 'Medium', t.status || 'To do', t.epic || '', desc, ...Array.from({ length: nl }, (_, j) => l[j] || ''), t.key]; });
  return { n: list.length, text: [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') };
}
async function offerFile(name, text) {
  try { const dl = window.claude && window.claude.use ? await window.claude.use('downloads').catch(() => null) : null;
    if (dl) { try { await dl.save({ filename: name, data: text }); return 'saved'; } catch (e) { return e && e.code === 'declined' ? 'declined' : 'failed'; } } } catch (e) { /* fall through */ }
  try { const u = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); return 'saved'; } catch (e) { return 'failed'; }
}
function jiraImport(text) {
  const rows = csvParse(text); if (rows.length < 2) return { err: 'That file has no tickets in it.' };
  const head = rows[0].map(h => h.trim().toLowerCase()), col = names => { for (const n of names) { const i = head.indexOf(n); if (i >= 0) return i; } return -1; };
  const all = names => head.map((h, i) => names.includes(h) ? i : -1).filter(i => i >= 0);
  const cS = col(['summary']), cK = col(['issue key', 'key']), cT = col(['issue type', 'issuetype', 'type']), cSt = col(['status']), cP = col(['priority']), cD = col(['description']);
  const cE = all(['component/s', 'components', 'component', 'epic link', 'parent summary', 'custom field (epic link)', 'epic name', 'custom field (epic name)']);
  if (cS < 0) return { err: 'No "Summary" column found. In Jira, export the issues as CSV and try again.' };
  const scen = [...new Set(S.script.map(x => x.scen))];
  const mapSt = v => /done|closed|resolved|complete/i.test(v) ? 'Done' : /progress|review|testing|develop/i.test(v) ? 'In progress' : 'To do';
  const mapP = v => /highest|high|critical|blocker|urgent/i.test(v) ? 'High' : /lowest|low|trivial|minor/i.test(v) ? 'Low' : 'Medium';
  let added = 0, updated = 0, n = 0;
  rows.slice(1).forEach(r => { const g = i => i >= 0 ? (r[i] || '').trim() : ''; const summary = g(cS); if (!summary) return;
    let key = g(cK).toUpperCase(); if (!key) { do { key = 'JIRA-' + (++n); } while (S.tickets.some(t => t.key === key)); }
    const raw = cE.map(i => (r[i] || '').trim()).filter(Boolean), epic = scen.find(sc => raw.some(e => e.toLowerCase() === sc.toLowerCase())) || raw[0] || '';
    const desc = g(cD).replace(/\{[a-z]+[^}]*\}|h\d\.\s*|\*/gi, '').trim(), type = /bug|defect/i.test(g(cT)) || !g(cT) ? 'Bug' : 'Improvement';
    const t = { key, summary, type, priority: mapP(g(cP)), epic, status: mapSt(g(cSt)), src: 'Jira', d: { imported: true, description: desc, actual: desc.slice(0, 600) } };
    const old = S.tickets.find(x => x.key === key);
    if (old) { if (old.src !== 'Jira') return; Object.assign(old, t); updated++; }
    else { S.tickets.push(Object.assign(t, { links: 0, ev: [], seq: 0 })); added++; } });
  if (!added && !updated) return { err: 'No tickets were found in that file (each row needs a Summary).' };
  return { added, updated };
}
function impactStats() {
  const T = triage(), cs = comments(), uat = S.tickets.filter(t => t.src === 'UAT'), isIdea = t => (t.d && t.d.kind === 'idea') || t.type === 'Improvement';
  const merged = uat.reduce((n, t) => n + Math.max(0, (t.ev || []).length - 1), 0), linked = cs.filter(c => S.known[c.id] === 'link').length;
  return { comments: cs.length, testers: new Set(cs.map(c => c.tester)).size, bugs: uat.filter(t => !isIdea(t)).length, ideaT: uat.filter(isIdea).length,
    ideas: T.ideas.length + cs.filter(c => c.cat === 'nonbug' && !T.ideas.includes(c)).length, merged, linked, avoided: merged + linked, waiting: pendingTriage(), jira: S.tickets.filter(t => t.src === 'Jira').length };
}
