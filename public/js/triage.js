/* ReleaseReady · triage.js
   Bugs and comments: finding comments about the same bug (rules and AI), and comments about a bug that already has a ticket. */
'use strict';

const STOP = new Set('i me my we our you your it its is was were be been am are a an the and or but so to of in on at for with from by as after before when then than that this these those there here just very really also again still not no did didnt does doesnt do work worked works working get got went go goes could would should can cant will wont have has had what which who how why while into out up down off over only some any all one two'.split(' '));
const SYN = { froze: 'freeze', frozen: 'freeze', freezes: 'freeze', freezing: 'freeze', stuck: 'freeze', hang: 'freeze', hangs: 'freeze', hung: 'freeze', unresponsive: 'freeze', respond: 'freeze', responding: 'freeze', responds: 'freeze', submit: 'save', submitting: 'save', saved: 'save', saving: 'save', grey: 'disabled', gray: 'disabled', greyed: 'disabled', grayed: 'disabled', disabled: 'disabled', slow: 'slow', slowly: 'slow', lag: 'slow', laggy: 'slow', seconds: 'slow', error: 'error', errors: 'error', fail: 'error', failed: 'error', fails: 'error', crash: 'crash', crashed: 'crash', crashes: 'crash', misaligned: 'layout', misalign: 'layout', alignment: 'layout', layout: 'layout', lower: 'layout', overlap: 'layout', overlapping: 'layout', missing: 'missing', gone: 'missing', disappeared: 'missing', disappears: 'missing', blank: 'empty', empty: 'empty', nothing: 'nothing', happens: 'happen', happened: 'happen' };
const stem = w => { if (SYN[w]) return SYN[w]; let s = w; if (s.length > 5 && s.endsWith('ing')) s = s.slice(0, -3); else if (s.length > 4 && s.endsWith('ed')) s = s.slice(0, -2); else if (s.length > 4 && s.endsWith('es')) s = s.slice(0, -2); else if (s.length > 3 && s.endsWith('s')) s = s.slice(0, -1); return SYN[s] || s; };
const tokens = t => new Set((t || '').toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9]+/).filter(w => w && !STOP.has(w)).map(stem).filter(w => w.length > 1 && !STOP.has(w)));
function wordSim(a, b) { const A = tokens(a), B = tokens(b); if (!A.size || !B.size) return 0; let n = 0; A.forEach(x => { if (B.has(x)) n++; }); return n / Math.min(A.size, B.size); }
const shared = (a, b) => { const B = tokens(b); return [...tokens(a)].filter(x => B.has(x)).slice(0, 4); };
const errSeen = c => !!c.shot || /error|not saved|nothing was saved|could not save|failed|crash/i.test(c.text);
function pair(a, b) {
  const sa = step(a.step), sb = step(b.step);
  const sameStep = a.step === b.step, sameScreen = !!(sa.screen && sa.screen.toLowerCase() === (sb.screen || '').toLowerCase()), sim = wordSim(a.text, b.text), err = errSeen(a) && errSeen(b);
  return { score: Math.round(35 * sameStep + 20 * sameScreen + 30 * sim + 15 * err), sameStep, sameScreen, sim, err };
}
const strong = p => (p.score >= 60 && p.sim >= 0.3) || p.sim >= 0.6;
function allItems() {
  const out = [];
  Object.entries(S.res).forEach(([k, v]) => { if (!v.saved) return; const [tester, st] = k.split('|'); v.items.forEach(i => out.push({ id: i.id, tester, step: st, r: v.r, shot: v.shot, cat: i.cat, text: i.text, primary: i.primary, thread: i.thread, seq: i.seq, thin: !!i.thin, edited: i.edited || null })); });
  return out;
}
function comments() { return allItems().filter(c => c.cat === 'nonbug' || !c.primary || c.r === 'fail'); }
function knownMatch(c) {
  let best = null;
  ticketsInUse().forEach(t => {
    if ((t.seq || 0) >= (c.seq || 0)) return;                            // only tickets that existed before this comment
    if ((t.ev || []).some(e => e.id === c.id)) return;
    const text = t.summary + ' ' + ((t.d && t.d.actual) || '');
    const sim = wordSim(c.text, text), sameArea = !!t.epic && t.epic.toLowerCase() === step(c.step).scen.toLowerCase();
    const screen = step(c.step).screen, screenHit = !!screen && text.toLowerCase().includes(screen.toLowerCase());
    const score = Math.round(60 * sim + 20 * sameArea + 20 * screenHit);
    if (sim >= 0.34 && score >= 50 && (!best || score > best.score)) best = { t, sim, sameArea, screenHit, score };
  });
  return best;
}
function knownInfo(c, key, m) {
  const t = S.tickets.find(x => x.key === key); if (!t) return null;
  m = m || { sim: wordSim(c.text, t.summary), sameArea: t.epic === step(c.step).scen, screenHit: false, score: 60 };
  const open = t.status !== 'Done' || t.reopened, words = shared(c.text, t.summary + ' ' + ((t.d && t.d.actual) || ''));
  return { type: 'known', jira: t.key, conf: Math.min(95, m.score), closed: t.status === 'Done' && !t.reopened, why: [[words.length ? `Similar words: ${words.map(w => '"' + w + '"').join(', ')}` : 'Similar words', m.sim >= 0.34], [`Same area (${t.epic || 'not set'})`, m.sameArea], [open ? `${t.key} is still open (${t.reopened ? 'reopened' : t.status})` : `${t.key} is Done, so this may be the same problem coming back (a regression)`, open ? true : null]] };
}
let TRI = null;
function triage() {
  if (TRI) return TRI;
  const cs = comments().sort((a, b) => a.seq - b.seq);
  const ideas = [], known = [], rest = [];
  cs.forEach(c => {
    if (c.cat === 'nonbug') { c.cl = { type: 'idea' }; ideas.push(c); return; }
    if (S.known[c.id] && S.knownT[c.id]) { c.cl = knownInfo(c, S.knownT[c.id]) || { type: 'bug' }; if (c.cl.type === 'known') { known.push(c); return; } }
    rest.push(c);
  });
  // group comments that describe the same bug
  const n = rest.length, parent = rest.map((_, i) => i), find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
  // The AI decides (meaning + step + screen) for every comment it has read. Rules are used only as a quick estimate for comments the AI
  // has not read yet (or when the AI is off), and to keep groups the manager has already merged exactly as they were.
  const ruled = c => !aiCovered(c.id), mg = S.memG || {};
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = rest[i], b = rest[j];
    if (mg[a.id] && mg[a.id] === mg[b.id]) { parent[find(i)] = find(j); continue; }   // the manager grouped them (in, or kept out of the same merge): keep them together
    if ((ruled(a) || ruled(b) || (S.mem[a.id] && S.mem[b.id] && !mg[a.id] && !mg[b.id])) && strong(pair(a, b))) parent[find(i)] = find(j); }
  // AI matches: never change a group or comment the manager has already decided on
  const idx = {}; rest.forEach((c, i) => idx[c.id] = i);
  const decided = i => { const root = find(i), mem = rest.filter((_, j) => find(j) === root).sort((a, b) => a.seq - b.seq); return S.groups[mem[0].id] !== undefined || mem.some(c => S.appr[c.id] || S.known[c.id]) || (mem.length > 1 && mem.some(c => S.mem[c.id])); };   // a lone comment left with an old merge mark (its group was undone) is not a decided group
  const membersOf = i => { const root = find(i); return rest.filter((_, j) => find(j) === root); };
  aiPairs().forEach(p => { const i = idx[p.a], j = idx[p.b]; if (i === undefined || j === undefined || find(i) === find(j)) return;
    const di = decided(i), dj = decided(j); if (di && dj) return;
    if (di || dj) { const u = di ? j : i, d = di ? i : j, um = membersOf(u);   // a new comment may join a decided group, shown as "New"; the group itself is not changed
      if (um.length > 1 || um[0].seq < Math.min(...membersOf(d).map(c => c.seq))) return; }
    parent[find(i)] = find(j); });
  const comps = {}; rest.forEach((c, i) => (comps[find(i)] = comps[find(i)] || []).push(c));
  const groups = [], singles = [];
  Object.values(comps).forEach(list => { if (list.length > 1) groups.push({ anchor: list[0].id, members: list.slice() }); else singles.push(list[0]); });
  // a weak match is shown in the group but starts unticked
  const leftovers = [];
  singles.forEach(c => {
    if (!ruled(c)) { leftovers.push(c); return; }   // the AI read it and found no match
    let best = null;
    groups.forEach(g => g.members.forEach(m => { const p = pair(c, m); if (p.score >= 40 && p.sim >= 0.2 && (!best || p.score > best.p.score)) best = { g, p }; }));
    if (best && S.groups[best.g.anchor] !== false) best.g.members.push(c); else leftovers.push(c);
  });
  // One rule: a new comment that matches a problem which ALREADY HAS A TICKET is "Already known", not a duplicate.
  // Duplicates are only matches between comments that do not have a ticket yet.
  for (let gi = groups.length - 1; gi >= 0; gi--) { const g = groups[gi];
    const key = S.ptk['g:' + g.anchor] || g.members.map(m => S.ptk['c:' + m.id]).find(Boolean), t = key && S.tickets.find(x => x.key === key); if (!t) continue;
    const isNew = c => !S.mem[c.id] && !S.appr[c.id] && !S.known[c.id] && !(t.ev || []).some(e => e.id === c.id);
    const fresh = g.members.filter(isNew); if (!fresh.length) continue;
    fresh.forEach(c => { const others = g.members.filter(m => !fresh.includes(m));
      const ai = aiPairs().filter(p => (p.a === c.id || p.b === c.id) && others.some(o => o.id === p.a || o.id === p.b)).sort((x, y) => y.conf - x.conf)[0];
      const rule = others.map(o => pair(c, o)).sort((x, y) => y.score - x.score)[0] || { score: 0 };
      const open = t.status !== 'Done' || t.reopened;
      c.cl = { type: 'known', jira: t.key, conf: Math.min(95, ai ? ai.conf : rule.score), closed: !open, ai: ai && ai.reason,
        why: [[ai ? `AI read the meaning: ${ai.reason}` : `Same step, screen or wording as the comments in ${t.key} (rule estimate)`, true], [`It matches the comments that ${t.key} was made from`, true], [open ? `${t.key} is still open (${t.reopened ? 'reopened' : t.status})` : `${t.key} is Done, so this may be the same problem coming back (a regression)`, open ? true : null]] };
      known.push(c); });
    g.members = g.members.filter(m => !fresh.includes(m));
    if (g.members.length < 2 && S.groups[g.anchor] !== true) { groups.splice(gi, 1); g.members.forEach(m => leftovers.push(m)); }
  }
  groups.forEach(g => { g.members.sort((a, b) => a.seq - b.seq); g.members.forEach(c => c.cl = { type: 'dup', g: g.anchor }); });
  const bugs = [];
  leftovers.forEach(c => { const m = ruled(c) && knownMatch(c), ak = !m && aiKnown(c); if (m) { c.cl = knownInfo(c, m.t.key, m); known.push(c); } else if (ak) { c.cl = ak; known.push(c); } else { c.cl = { type: 'bug' }; bugs.push(c); } });
  TRI = { cs, groups, known, ideas, bugs, dups: groups.flatMap(g => g.members) };
  return TRI;
}
function memberScore(c, g) {
  let best = null; g.members.forEach(o => { if (o === c) return; const p = pair(c, o); if (!best || p.score > best.score) best = p; });
  best = Object.assign({}, best || { score: 0, sameStep: false, sameScreen: false, sim: 0, err: false });
  const ai = aiPairs().filter(p => (p.a === c.id || p.b === c.id) && g.members.some(o => o !== c && (o.id === p.a || o.id === p.b))).sort((a, b) => b.conf - a.conf)[0];
  if (ai) { best.ai = ai; if (aiCovered(c.id) || ai.conf > best.score) { best.score = ai.conf; best.byAi = true; } }
  return best;
}
// ---------- AI second opinion for the duplicate finder ----------
const aiPairs = () => (S.aiDup && S.aiDup.pairs) || [];
// A whole duplicate group can be the same problem as a ticket that already exists: check every member (the AI where it has read them, else the quick rules).
function groupKnown(g, members) {
  let best = null;
  (members || g.members).forEach(c => { if (S.known[c.id]) return;
    const a = aiCovered(c.id) ? aiKnown(c) : (m => m ? knownInfo(c, m.t.key, m) : null)(knownMatch(c));
    if (a && a.type === 'known' && (!best || a.conf > best.conf)) best = Object.assign({}, a, { by: c }); });
  if (!best || (S.gkNo || {})[g.anchor] === best.jira) return null;
  return best;
}
const groupKnownHTML = (g, members) => { const k = groupKnown(g, members); if (!k) return '';
  const t = S.tickets.find(x => x.key === k.jira) || { summary: '', status: '' }, n = members.length;
  return `<div class="ask known-ask"><div class="row"><span class="chip c-known">Already known?</span><b>These ${n} comments look like existing ticket ${esc(k.jira)}: "${esc(t.summary)}" (${t.reopened ? 'reopened' : esc(t.status)})</b></div>${conf(k.conf, `Matches ${k.jira}`)}
  <div class="why">${k.why.map(w => `<div class="sig">${mark(w[1])}<span>${esc(w[0])}</span></div>`).join('')}</div>
  <div class="row"><button class="btn sm go" data-a="gKnown" data-g="${esc(g.anchor)}" data-t="${esc(k.jira)}" data-v="link">${k.closed ? `Link all ${n} and reopen ${esc(k.jira)}` : `Link all ${n} to ${esc(k.jira)}`}</button><button class="btn sm" data-a="gKnown" data-g="${esc(g.anchor)}" data-t="${esc(k.jira)}" data-v="new">Not the same, keep it as a new problem</button></div>
  <span class="small muted">Linking adds them to ${esc(k.jira)} instead of making a second ticket. Each tester gets a message.</span></div>`; };
const aiCovered = id => !!(aiReady() && S.aiDup && Array.isArray(S.aiDup.ids) && S.aiDup.ids.includes(id));   // the AI has read this comment
function aiKnown(c) {
  const k = ((S.aiDup && S.aiDup.known) || []).filter(x => x.c === c.id).sort((a, b) => b.conf - a.conf)[0]; if (!k) return null;
  const t = S.tickets.find(x => x.key === k.key); if (!t || (t.seq || 0) >= (c.seq || 0) || (t.ev || []).some(e => e.id === c.id)) return null;
  const open = t.status !== 'Done' || t.reopened;
  return { type: 'known', jira: t.key, conf: Math.min(95, k.conf), closed: !open, ai: k.reason, why: [[`AI read the meaning: ${k.reason}`, true], [`Same area (${t.epic || 'not set'})`, t.epic === step(c.step).scen], [open ? `${t.key} is still open (${t.reopened ? 'reopened' : t.status})` : `${t.key} is Done, so this may be the same problem coming back (a regression)`, open ? true : null]] };
}
const aiBugComments = () => comments().filter(c => c.cat !== 'nonbug');
function aiDupSig() { return JSON.stringify([aiBugComments().map(c => [c.id, c.text]), ticketsInUse().map(t => [t.key, t.summary])]); }
// Run when the manager opens Bugs and comments and the comments or tickets changed since the last check.
async function runAiDup(force) {
  if (!aiReady() || S.boot !== 'ready' || S.role !== 'manager') return;
  const cs = aiBugComments(); if (cs.length < 2 && !ticketsInUse().length) return;
  const sig = aiDupSig(); if (S.aiDup && S.aiDup.status === 'checking') return; if (!force && S.aiDup && S.aiDup.sig === sig && Array.isArray(S.aiDup.ids)) return;   // a failed check is retried only with the button
  const prev = S.aiDup; S.aiDup = Object.assign({}, prev || { pairs: [], known: [] }, { status: 'checking', sig }); safeRender();
  const tks = ticketsInUse().map(t => ({ key: t.key, status: t.status, summary: t.summary, actual: (t.d && t.d.actual) || '' }));
  try {
    const j = await api('/api/dup-check', { app: appName(), comments: cs.map(c => { const st = step(c.step); return { tester: c.tester, r: c.r, text: c.text, step: { scen: st.scen, step: st.step, screen: st.screen, act: st.act, exp: st.exp } }; }), tickets: tks });
    const cid = x => { const m = /^C(\d+)$/.exec(String(x || '').trim()); return m && cs[+m[1] - 1] ? cs[+m[1] - 1].id : null; };
    const tid = x => { const m = /^T(\d+)$/.exec(String(x || '').trim()); return m && tks[+m[1] - 1] ? tks[+m[1] - 1].key : null; };
    const num = v => Math.max(0, Math.min(100, Math.round(+v || 0)));
    const pairs = (Array.isArray(j.pairs) ? j.pairs : []).map(p => ({ a: cid(p.a), b: cid(p.b), conf: num(p.confidence), reason: String(p.reason || '').slice(0, 200) })).filter(p => p.a && p.b && p.a !== p.b && p.conf >= 50);
    const known = (Array.isArray(j.known) ? j.known : []).map(k => ({ c: cid(k.c), key: tid(k.ticket), conf: num(k.confidence), reason: String(k.reason || '').slice(0, 200) })).filter(k => k.c && k.key && k.conf >= 50);
    if (!force && prev && prev.at && Array.isArray(prev.ids)) {
      const same = id => prev.ids.includes(id) && cs.some(c => c.id === id), key = p => [p.a, p.b].sort().join('~');
      const have = new Set(pairs.map(key)); (prev.pairs || []).forEach(p => { if (same(p.a) && same(p.b) && !have.has(key(p))) pairs.push(p); });
      const hk = new Set(known.map(k => k.c + '~' + k.key)); (prev.known || []).forEach(k => { if (same(k.c) && tks.some(t => t.key === k.key) && !hk.has(k.c + '~' + k.key)) known.push(k); });
    }
    S.aiDup = { status: 'done', sig, pairs, known, ids: cs.map(c => c.id), at: stamp() };
    cs.forEach(c => { if (!(S.selTouched || {})[c.id] && !S.mem[c.id]) delete S.sel[c.id]; });   // ticks follow the AI's answer unless the manager changed them
  } catch (e) {
    S.aiDup = Object.assign({}, prev || { pairs: [], known: [] }, { status: 'error', sig, err: aiErrorText(e) });
  }
  TRI = null; schedulePersist(); safeRender();
}
function aiDupBar() {
  if (!aiReady()) return '<span class="small muted">AI is off, so duplicates and already-known comments are found by quick rules (same step, screen and wording).</span>';
  const a = S.aiDup, unread = aiBugComments().filter(c => !aiCovered(c.id)).length;
  if (a && a.status === 'checking') return `<div class="row"><span class="chip c-new">AI is reading the comments…</span><span class="small muted">It compares what each comment means, and its step and screen.${unread ? ' Until it answers, quick rule estimates are shown.' : ''}</span></div>`;
  if (a && a.status === 'error') return `<div class="row"><span class="small q">The AI could not check duplicates just now (${esc(a.err || 'no answer')}). Quick rule estimates are shown instead.</span><button class="btn sm" data-a="aiDupRetry">Try again</button></div>`;
  if (!a || !a.at) return '';
  const n = a.pairs.length + a.known.length;
  return `<div class="row"><span class="chip c-idea">Checked by AI</span><span class="small muted">The AI compared ${a.ids ? a.ids.length : 0} comments by meaning, step and screen${S.tickets.length ? ', and against existing tickets' : ''}: ${n ? `${n} match${n > 1 ? 'es' : ''}, each with its confidence and reason` : 'no matches'}. You decide each one.${unread ? ` ${unread} new comment${unread > 1 ? 's' : ''} not checked yet.` : ''}</span><button class="btn link small" data-a="aiDupRetry">Check again</button></div>`;
}
function lvl(v) { return v >= 85 ? ['h', 'High'] : v >= 60 ? ['m', 'Medium'] : ['l', 'Low']; }
const conf = (v, label) => { const [k, n] = lvl(v); return `<div class="conf"><span class="small" style="font-weight:600">${esc(label)}</span><div class="bar lvl-${k}"><i style="width:${v}%"></i></div><span class="mono" style="font-weight:600">${v}%</span><span class="small muted">${n} confidence</span></div>`; };
// Comments that would become a problem on their own wait in Bugs and comments until the manager approves them.
function needsApproval(c) { const T = triage(); if (T.bugs.includes(c)) return true; const g = T.groups.find(x => x.members.includes(c)); if (!g) return false; const m = S.groups[g.anchor]; return m === false || (m === true && S.mem[c.id] === 'out'); }
function pendingTriage() {
  const T = triage(); let n = 0;
  T.groups.forEach(g => { const m = S.groups[g.anchor]; if (m === undefined) n++; else if (m === true) { n += g.members.filter(c => !S.mem[c.id]).length; if (g.members.some(c => S.mem[c.id] === 'in') && !S.appr['g:' + g.anchor]) n++; } });
  n += T.cs.filter(c => needsApproval(c) && !S.appr[c.id]).length;
  return n + T.known.filter(c => !S.known[c.id]).length + T.ideas.filter(c => !S.idea[c.id]).length;
}
const short = (t, n = 70) => { t = (t || '').trim(); t = t.charAt(0).toUpperCase() + t.slice(1); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
function problems() {
  const T = triage(), bugs = [], ideas = [];
  T.groups.forEach(g => {
    const m = S.groups[g.anchor];
    if (m === true) {
      const ins = g.members.filter(c => S.mem[c.id] === 'in');
      if (ins.length && S.appr['g:' + g.anchor] === 'yes') bugs.push({ pid: 'g:' + g.anchor, kind: 'bug', members: ins, merged: ins.length > 1 });   // a merged comment moves on only once approved
      g.members.filter(c => S.mem[c.id] === 'out' && S.appr[c.id] === 'yes').forEach(c => bugs.push({ pid: 'c:' + c.id, kind: 'bug', members: [c] }));
    } else if (m === false) g.members.filter(c => S.appr[c.id] === 'yes').forEach(c => bugs.push({ pid: 'c:' + c.id, kind: 'bug', members: [c] }));
  });
  T.bugs.filter(c => S.appr[c.id] === 'yes').forEach(c => bugs.push({ pid: 'c:' + c.id, kind: 'bug', members: [c] }));
  T.known.filter(c => S.known[c.id] === 'new').forEach(c => bugs.push({ pid: 'c:' + c.id, kind: 'bug', members: [c] }));
  T.ideas.filter(c => S.idea[c.id] === 'bug').forEach(c => bugs.push({ pid: 'c:' + c.id, kind: 'bug', members: [c] }));
  T.ideas.filter(c => S.idea[c.id] === 'add').forEach(c => ideas.push({ pid: 'i:' + c.id, kind: 'idea', members: [c] }));
  [...bugs, ...ideas].forEach(p => { const c = p.members[0], st = step(c.step); p.title = S.ptk[p.pid] ? (S.tickets.find(t => t.key === S.ptk[p.pid]) || {}).summary : p.kind === 'idea' ? short(c.text) : `${st.screen || st.scen}: ${short(c.text, 60)}`; });
  return { bugs, ideas };
}
