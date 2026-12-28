/* ReleaseReady · render.js
   Drawing the page from the state (render). */
'use strict';

function render() {
  TRI = null;
  const app = document.getElementById('app');
  const aiLabel = CFG.ai === 'none' ? 'AI off (basic checks)' : S.aiOff ? 'AI unavailable (basic checks)' : 'AI by Gemini';
  const header = `<header class="top"><div class="brandrow"><span class="logo">${I.bug}</span><div class="stack" style="gap:0"><h1>ReleaseReady</h1><span class="small muted">${S.boot === 'ready' && curCycle() ? `${esc(curCycle().name)} · ` : ''}${S.boot === 'ready' ? `UAT for ${esc(S.appName || 'your app')} · ` : ''}${aiLabel}</span></div></div>
  ${S.boot === 'ready' || S.boot === 'home' ? `<div class="row">${S.boot === 'ready' ? `<button class="btn sm" data-a="goHome">← ${S.role === 'tester' && !REAL() ? 'My test cycles' : 'All test cycles'}</button><span id="savestate" class="savestate ${S.saveState}">${{ saved: 'All changes saved', saving: 'Saving…', error: 'Could not save. Retrying…' }[S.saveState]}</span>` : ''}${S.boot === 'ready' && CFG.auth && S.role === 'manager' && (curCycle() || {}).role === 'manager' ? `<button class="btn sm" data-a="accessOpen">${I.user}People</button>` : ''}${!REAL() && isMgr() ? `<div class="role"><span class="eyebrow">Switch interface</span><div class="seg" role="group" aria-label="Switch interface"><button aria-pressed="${S.role === 'manager'}" data-a="role" data-v="manager">${I.board}UAT manager</button><button aria-pressed="${S.role === 'tester'}" data-a="role" data-v="tester">${I.user}Tester</button></div></div>` : ''}${!CFG.auth || (ME && ME.demo) ? '<button class="btn sm" data-a="askReset">Reset demo</button>' : ''}</div>` : ''}${CFG.auth && ME && S.boot !== 'auth' ? `<div class="row who"><span class="small muted">${ME.demo ? 'Your demo copy' : esc(ME.email)}</span><button class="btn sm" data-a="signOut">Log out</button></div>` : ''}</header>`;
  const resetBar = S.confirmReset && CFG.auth ? `<div class="banner danger"><span><b>Start the demo again?</b> Your demo copy is deleted and you get a fresh one with the sample data.</span><div class="row"><button class="btn sm dangerbtn" data-a="doReset">Start again</button><button class="btn sm" data-a="cancelReset">Cancel</button></div></div>`
    : S.confirmReset ? `<div class="banner danger"><span><b>Delete everything?</b> This removes every test cycle, in progress and completed, with all their testers, steps, comments, messages and tickets. You will then start with a new test cycle.</span><div class="row"><button class="btn sm dangerbtn" data-a="doReset">Delete everything</button><button class="btn sm" data-a="cancelReset">Cancel</button></div></div>` : '';
  let body;
  if (S.boot === 'loading') body = `<section class="panel"><div class="empty">${CY.cur ? 'Opening the test cycle…' : 'Loading your test cycles…'}</div></section>`;
  else if (S.boot === 'error') body = `<section class="panel"><div class="empty"><b>Could not reach the server or database</b><span>${esc(S.bootErr || '')}</span><button class="btn primary" data-a="retryBoot">Try again</button></div></section>`;
  else if (S.boot === 'auth') body = vAuth();
  else if (S.boot === 'home') body = vHome();
  else if (S.boot === 'setup') body = vSetup();
  else body = S.role === 'manager' ? managerUI() : testerUI();
  const hadFocus = document.activeElement && document.activeElement.id === 'pn-input';
  const doneBar = cycleDone() ? `<div class="banner"><span><b>This test cycle is completed.</b> You can look at everything in it. To change anything, reopen it.</span><button class="btn sm primary" data-a="reopenCycle">Reopen test cycle</button></div>` : '';
  app.innerHTML = header + resetBar + doneBar + body + (S.boot === 'ready' ? panelHTML() + vAccess() : '') + (S.zoom ? `<div class="lightbox" data-a="unzoom" role="dialog" aria-label="Picture"><img src="${esc(S.zoom)}" alt="Picture, full size"><button class="iconbtn" data-a="unzoom" aria-label="Close picture">${I.x}</button></div>` : '');
  document.body.classList.toggle('haspanel', !!document.querySelector('.sidepanel'));
  const pm = document.getElementById('pmsgs'); if (pm) pm.scrollTop = pm.scrollHeight;
  if (hadFocus && !S.focusInput) S.focusInput = 'pn-input';
  if (S.boot === 'ready' && S.role === 'manager' && S.sec === 4) renderCheck();
  if (S.boot === 'ready' && S.role === 'manager' && S.sec === 3 && aiReady()) setTimeout(() => runAiDup(false), 0);
  if (S.focusInput) { const el = document.getElementById(S.focusInput); S.focusInput = null; if (el) { el.focus({ preventScroll: true }); if (el.id !== 'pn-input') el.scrollIntoView({ block: 'center' }); if (el.setSelectionRange) el.setSelectionRange(el.value.length, el.value.length); } }
  if (S.focus) { const el = document.getElementById('cm-' + S.focus) || document.getElementById('cm3-' + S.focus); S.focus = null; if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); } }
  schedulePersist();
}
