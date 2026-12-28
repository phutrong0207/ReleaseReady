/* ReleaseReady · views/people.js
   The People dialog: who can open a test cycle, invites. */
'use strict';

async function loadAccess(msg) {
  try { const j = await api('/api/access?cycle=' + encodeURIComponent(CY.cur)); S.access = { ...j, msg: msg || '' }; }
  catch (e) { S.access = { err: e.message }; }
  render();
}
function vAccess() {
  const a = S.access; if (!a) return '';
  const role = r => r.role === 'manager' ? 'UAT manager' : 'Tester: ' + esc(r.tester || '?');
  const taken = new Set([...(a.members || []), ...(a.invites || [])].map(r => r.tester).filter(Boolean)), free = testers().filter(t => !taken.has(t));
  const isTester = (a.role || 'tester') === 'tester';
  const body = a.loading ? '<div class="empty small">Loading…</div>' : a.err ? `<div class="q">${esc(a.err)}</div>` : `
    <div class="stack" style="gap:0"><span class="eyebrow">Can open this test cycle</span>${a.members.map(m => `<div class="acrow"><span class="stack" style="gap:0"><b>${esc(m.email)}${m.you ? ' (you)' : ''}</b><span class="small muted">${role(m)}</span></span>${m.you ? '' : `<button class="btn sm" data-a="accessRemove" data-u="${esc(m.user_id)}">Remove</button>`}</div>`).join('')}</div>
    ${a.invites.length ? `<div class="stack" style="gap:0"><span class="eyebrow">Invited, not logged in yet</span>${a.invites.map(i => `<div class="acrow"><span class="stack" style="gap:0"><b>${esc(i.email)}</b><span class="small muted">${role(i)}</span></span><button class="btn sm" data-a="accessRemove" data-e="${esc(i.email)}">Cancel invite</button></div>`).join('')}</div>` : ''}
    <div class="stack"><span class="eyebrow">Invite someone</span>
    ${ME && ME.demo ? '<div class="note">Invites are switched off in the demo. Use the Tester switch at the top to see what a tester sees.</div>' : `<div class="acform"><label class="sr" for="ac-email">Email</label><input type="email" id="ac-email" placeholder="name@company.com" autocomplete="off" value="${esc(a.email || '')}" style="flex:1;min-width:200px"><label class="sr" for="ac-role">Role</label><select id="ac-role" data-a="acRole"><option value="tester" ${isTester ? 'selected' : ''}>Tester</option><option value="manager" ${isTester ? '' : 'selected'}>UAT manager</option></select>
    ${isTester ? `<label class="sr" for="ac-name">Tester name</label><input type="text" id="ac-name" placeholder="Their name, e.g. Alex" list="ac-free" maxlength="40" value="${esc(a.name || '')}" style="flex:1;min-width:150px">${free.length ? `<datalist id="ac-free">${free.map(t => `<option value="${esc(t)}">`).join('')}</datalist>` : ''}` : ''}
    <button class="btn primary" data-a="accessInvite" ${a.busy ? 'disabled' : ''}>${a.busy ? 'Sending…' : 'Send invite'}</button></div>
    <p class="small muted">${isTester ? 'The name is how they appear in the test script and in their comments. Once invited, you can assign them steps in Test script straight away.' : 'A UAT manager can do everything in this test cycle, like you.'} They get an email with a link to choose a password. If they already have an account, the test cycle appears the next time they log in.</p>`}
    ${a.msg ? `<div class="note" role="status">${esc(a.msg)}</div>` : ''}</div>`;
  return `<div class="modalwrap"><div class="modal panel" role="dialog" aria-modal="true" aria-labelledby="ac-h"><div class="phead" style="padding-right:44px"><div><span class="eyebrow">${esc((curCycle() || {}).name || '')}</span><h2 id="ac-h">People in this test cycle</h2><p class="muted">Only these people can open it. Testers can only add and change their own results, comments and messages.</p></div><button class="iconbtn modalx" data-a="accessClose" aria-label="Close">${I.x}</button></div>${body}</div></div>`;
}
