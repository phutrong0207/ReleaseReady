/* ReleaseReady · comment-check.js
   The comment check before a tester saves: is the comment clear enough for a developer? (AI on the server, or basic rules.) */
'use strict';

const aiReady = () => CFG.ai !== 'none' && !S.aiOff;
function aiErrorText(e) {
  const c = e && e.code;
  if (c === 'ai_off') { S.aiOff = true; return 'AI is not set up on this server, so the basic check is used instead.'; }
  if (c === 'ai_auth') { S.aiOff = true; return 'The AI key was rejected (check GEMINI_API_KEY), so the basic check is used instead.'; }
  if (c === 'rate_limited') return 'The free AI limit is used up for now. Try again in a minute, or use the basic check.';
  if (c === 'cancelled') return 'Stopped.';
  if (c === 'invalid_json') return 'The AI answer could not be read. Try again.';
  if (c === 'busy') return 'Gemini is overloaded right now (this happens on the free tier). We tried again and with a faster model, but it is still busy. Try again in a minute, or use the basic version.';
  if (c === 'timeout') return 'Gemini took too long to answer, even with the faster model. Try again, or use the basic version.';
  return 'The AI could not answer just now. Try again, or use the basic check.';
}
const VAGUE = /\b(didn'?t work|doesn'?t work|not working|broken|weird|issue|problem)\b/i;
const HAPPENED = /(froze|freez|stuck|grey|gray|nothing|crash|message|blank|spin|slow|second|misalign|lower|higher|missing|not saved|reload|stops? respond|could not|couldn't|can't|cannot|disappear|empty|shows?|opens?|took|looked wrong|cut off|twice|error|wrong)/i;
const IDEA = /(would be (great|nice|good)|would help|it'?d be nice|could you add|please add|wish|suggest|option to|bigger|dark mode|remember|would like)/i;
function quality(kind, r, cat, text) {
  const t = (text || '').trim(), w = wc(t);
  if (cat === 'nonbug') { const ok = w >= 4; return { ok, checks: [['Says what could be better', ok]] }; }
  if (kind === 'p' && r === 'pass') { const ok = w >= 3; return { ok, checks: [['Says what you saw', ok]], ideaHint: IDEA.test(t) }; }
  const happened = HAPPENED.test(t) && w >= 3, specific = w >= 5 && !/^(it )?(didn'?t|doesn'?t) work\.?$/i.test(t);
  return { ok: happened && specific, checks: [['Says what you did (filled in from the step)', true], ['Says what happened on screen', happened], ['Specific enough to repeat', specific]], ideaHint: IDEA.test(t) };
}
const SAYS_OK = /(work(ed|s)? (fine|ok|okay|well|correctly|as expected)|as expected|no problems?|all good|it worked|everything worked|looked fine)/i;
const SAYS_BAD = /(not|n't|fail|error|wrong|froze|freez|stuck|crash|missing|blank|broken|slow|nothing happen|disappear|cannot|cant)/i;
// The result and the comment disagree: a Fail that says it worked, or a bug comment on a passed step.
function basicMismatch(kind, r, cat, text) {
  if (cat === 'nonbug') return false;
  if (kind === 'p' && r === 'fail') return SAYS_OK.test(text) && !SAYS_BAD.test(text);
  return false;
}
function basicResult(kind, r, cat, text, note) {
  const q = quality(kind, r, cat, text), mm = basicMismatch(kind, r, cat, text);
  return { helpful: q.ok, checks: q.checks.map(c => ({ label: c[0], ok: c[1] })), question: q.ok ? '' : (cat === 'nonbug' ? 'Could you explain the idea in a bit more detail?' : kind === 'p' && r === 'pass' ? 'What did you see on screen?' : 'What exactly happened on screen after you did the step?'), looksLikeSuggestion: !!q.ideaHint, explain: q.ok ? 'The comment has enough detail.' : 'The comment needs a little more detail.', mismatch: mm, source: 'basic', note };
}
// kind: 'p' = a step's result, 'x' = an extra comment, 'e' = editing a saved comment (k is then the comment id)
function ctxOf(kind, k) {
  if (kind === 'e') { const u = S.ue[k], [t, s] = k.split('|'); return { u, r: (S.res[t + '|' + s] || {}).r, cat: u.cat, st: step(s), key: 'e:' + k }; }
  const u = kind === 'p' ? S.ui[k] : S.ux[k], r = kind === 'p' ? u.r : S.res[k].r, cat = kind === 'p' ? 'bug' : u.cat;
  return { u, r, cat, st: step(k.split('|')[1]), key: kind + ':' + k };
}
const ck = (kind, k) => kind === 'e' ? (S.ue[k].primary ? 'p' : 'x') : kind;   // an edit is checked like the comment it changes
async function runCheck(kind0, k) {
  const { u, r, cat, st, key } = ctxOf(kind0, k), text = (u.text || '').trim(), kind = ck(kind0, k);
  if (!text) return;
  if (!aiReady()) { S.ai[key] = { status: 'done', text, r, cat, result: basicResult(kind, r, cat, text) }; render(); return; }
  S.ai[key] = { status: 'checking', text, r, cat }; render();
  try {
    const j = await api('/api/check-comment', { app: appName(), kind, r, cat, step: { scen: st.scen, step: st.step, screen: st.screen, act: st.act, exp: st.exp }, text });
    const res = { helpful: !!j.helpful, checks: Array.isArray(j.checks) ? j.checks.slice(0, 4).map(c => ({ label: String(c.label || ''), ok: !!c.ok })) : [], question: String(j.question || ''), looksLikeSuggestion: !!j.looksLikeSuggestion, mismatch: kind === 'p' && cat !== 'nonbug' && (!!j.resultMismatch || basicMismatch(kind, r, cat, text)), looksLikeBug: cat === 'nonbug' && !!j.looksLikeBug, explain: String(j.explain || ''), source: 'ai' };
    S.ai[key] = { status: 'done', text, r, cat, result: res };
  } catch (e) {
    const msg = aiErrorText(e);
    S.ai[key] = S.aiOff ? { status: 'done', text, r, cat, result: basicResult(kind, r, cat, text, msg) } : { status: 'error', text, r, cat, err: msg };
  }
  render();
}
function useBasic(kind, k) { const { u, r, cat, key } = ctxOf(kind, k), text = (u.text || '').trim(); S.ai[key] = { status: 'done', text, r, cat, result: basicResult(ck(kind, k), r, cat, text, 'Basic check used because the AI was not available.') }; }
// The Save button can be clicked when there is something to save; the comment check runs on Save.
function canSave(kind, k) {
  const { u, r, key } = ctxOf(kind, k), text = (u.text || '').trim();
  if (kind === 'p' && !u.r) return false;
  if (kind === 'p' && r === 'pass') return true;
  return !!text && (S.ai[key] || {}).status !== 'checking';
}
function freshCheck(kind, k) { const { u, r, cat, key } = ctxOf(kind, k), a = S.ai[key], text = (u.text || '').trim(); return a && a.status === 'done' && a.text === text && a.r === r && a.cat === cat ? a : null; }
// One button: Save runs the check. Helpful and consistent -> saved at once. Otherwise the question shows, with Save anyway.
async function trySave(kind, k) {
  const { u, r } = ctxOf(kind, k);
  if (kind === 'p' && r === 'pass') { commit(kind, k, false); render(); return; }
  if (!(u.text || '').trim()) return;
  let a = freshCheck(kind, k);
  if (!a) { await runCheck(kind, k); a = freshCheck(kind, k); }
  if (a && a.result.helpful && (kind === 'e' || !a.result.mismatch)) commit(kind, k, false);
  render();
}
// "Needs more detail" only when the check (or, if the AI could not answer, the basic check) says the comment is not helpful yet.
function thinFor(kind, k) { const a = freshCheck(kind, k); if (a) return !a.result.helpful; const { u, r, cat } = ctxOf(kind, k); return !basicResult(ck(kind, k), r, cat, (u.text || '').trim()).helpful; }
function commit(kind, k, thin) {
  const [t, s] = k.split('|');
  if (kind === 'e') { const u = S.ue[k]; if (!u) return; const changed = editItem(k, u.text, thin); delete S.ue[k]; delete S.ai['e:' + k]; toast(!changed ? 'No changes to save.' : thin ? 'Comment updated. The UAT manager may still ask you for a little more detail.' : 'Comment updated. The UAT manager has been told.'); return; }
  if (kind === 'p' ? !S.ui[k] || (S.res[k] && S.res[k].saved) : !(S.ux[k] && S.res[k])) return;   // already saved
  if (kind === 'p') { const u = S.ui[k]; saveStep(t, s, u.r, u.text, u.shot, thin); delete S.ui[k]; delete S.ai['p:' + k]; S.openStep = null; toast(thin ? 'Saved. The UAT manager may ask you for a little more detail.' : assigned(t).every(x => isDone(t, x.step)) ? 'Saved. That was your last step!' : 'Saved. On to your next step.'); }
  else { const x = S.ux[k]; addItem(t, s, x.cat, x.text, thin, x.primary); delete S.ux[k]; delete S.ai['x:' + k]; toast(thin ? 'Comment added. The UAT manager may ask you for a little more detail.' : 'Comment added. The UAT manager has been told.'); }
}
const mark = b => b === true ? '<span class="m y">✓</span>' : b === false ? '<span class="m x">✗</span>' : '<span class="m q">?</span>';
function saveBtn(kind, k) {
  const a = freshCheck(kind, k), st = (S.ai[kind + ':' + k] || {}).status, label = kind === 'p' ? 'Save result' : kind === 'e' ? 'Save changes' : 'Add comment';
  const ask = a && !a.result.helpful && (kind === 'e' || !a.result.mismatch);
  return `<button class="btn sm primary" id="sv-${kind}-${esc(k)}" data-a="${ask ? 'saveAnyway' : kind === 'p' ? 'saveStep' : kind === 'e' ? 'saveE' : 'saveX'}" data-f="${kind}" data-k="${esc(k)}" ${canSave(kind, k) ? '' : 'disabled'}>${st === 'checking' ? 'Checking…' : ask ? (kind === 'x' ? 'Add it anyway' : 'Save anyway') : label}</button>`;
}
function helperHTML(kind, k) {
  const { u, r, cat, key } = ctxOf(kind, k), text = (u.text || '').trim();
  if (kind === 'p' && !u.r) return '';
  if (kind === 'p' && r === 'pass') return '<span class="muted">No comment needed for a Pass. After saving, you can still add an idea or suggestion to this step.</span>';
  const a = S.ai[key], ek = esc(k), sv = kind === 'p' ? 'Save result' : kind === 'e' ? 'Save changes' : 'Add comment';
  const hint = aiReady() ? `When you click <b>${sv}</b>, the AI checks that a developer can act on your comment, and may ask one question. It never changes your words.` : `When you click <b>${sv}</b>, a basic check makes sure a developer can act on your comment.`;
  if (!a) return `<span class="muted">${text ? hint : 'Write what you saw, in your own words.'}</span>`;
  if (a.status === 'checking') return `<div class="row"><span class="chip c-new">AI is reading your comment…</span><span class="muted">This takes a few seconds.</span></div>`;
  if (a.status === 'error') return `<div class="stack" style="gap:6px"><span class="q">${esc(a.err)}</span><div class="row"><button class="btn sm" data-a="basicCheck" data-f="${kind}" data-k="${ek}">Use basic check</button><button class="btn sm" data-a="saveAnyway" data-f="${kind}" data-k="${ek}">Save anyway</button><span class="small muted">or click ${sv} again to retry.</span></div></div>`;
  if (a.text !== text || a.r !== r || a.cat !== cat) return `<span class="muted">${hint}</span>`;
  return resultHTML(a.result, kind, k, a.result.source === 'ai' ? 'Checked by AI' : aiReady() ? 'Basic check' : 'Basic check (AI is off on this server)', a.result.note);
}
function resultHTML(res, kind, k, label, note) {
  const score = res.helpful ? 3 : res.checks.some(c => c.ok) ? 2 : 1;
  let h = `<div class="row between"><span style="font-weight:600">${esc(label)}</span><span class="row small"><span class="meter s${score}"><i></i><i></i><i></i></span>${res.mismatch ? '<span class="q">Check your result</span>' : res.helpful ? '<span class="y">Helpful</span>' : '<span class="q">Needs a little more</span>'}</span></div>`;
  if (note) h += `<span class="small muted">${esc(note)}</span>`;
  h += res.checks.map(c => `<div class="sig">${mark(c.ok)}<span>${esc(c.label)}</span></div>`).join('');
  if (res.explain) h += `<span class="muted">${esc(res.explain)}</span>`;
  const sv = kind === 'p' ? 'Save result' : kind === 'e' ? 'Save changes' : 'Add comment';
  if (res.mismatch && kind !== 'e') {
    if (kind === 'p') h += `<div class="ask"><b>You chose Fail, but your comment sounds like it worked.</b><span class="small">Did you mean Pass? A Pass needs no comment.</span><div class="row"><button class="btn sm primary" data-a="toPass" data-k="${esc(k)}">Yes, switch to Pass</button><button class="btn sm" data-a="keepSave" data-f="${kind}" data-k="${esc(k)}">No, keep Fail and save</button></div></div>`;
    else h += `<div class="ask"><b>This sounds like the step did not work, but it is marked Pass.</b><span class="small">Do you want to change the step to Fail? Your comment becomes the reason.</span><div class="row"><button class="btn sm primary" data-a="toFail" data-k="${esc(k)}">Yes, change to Fail</button><button class="btn sm" data-a="keepSave" data-f="${kind}" data-k="${esc(k)}">No, keep Pass and add it</button></div></div>`;
  } else if (!res.helpful) {
    if (res.question) h += `<div class="stack" style="gap:4px"><span><b>A question for you:</b> ${esc(res.question)}</span><span class="muted">Add the answer to your comment in your own words, then click ${sv} again.</span></div>`;
    h += `<span class="small muted">Not sure what to add? Click <b>${kind === 'x' ? 'Add it anyway' : 'Save anyway'}</b> to save it as it is. It will be marked "needs more detail" so the UAT manager can ask you.</span>`;
  }
  const cat = kind === 'p' ? 'bug' : kind === 'e' ? S.ue[k].cat : S.ux[k].cat;
  if (res.looksLikeBug && kind === 'x') h += `<div class="row"><span class="chip c-bug">Sounds like a problem, not an idea</span><button class="btn sm" data-a="xcat" data-k="${esc(k)}" data-v="bug">Mark as bug feedback</button></div>`;
  if (res.looksLikeSuggestion && cat === 'bug') h += `<div class="row"><span class="chip c-idea">Sounds like a suggestion</span>${kind === 'x' ? `<button class="btn sm" data-a="xcat" data-k="${esc(k)}" data-v="nonbug">Mark as non-bug feedback</button>` : '<span class="muted">After saving, add it as a separate comment marked non-bug feedback.</span>'}</div>`;
  return h;
}
