/* ReleaseReady · views/login.js
   The login screen: log in, sign up, reset password, set a password from an email link, Try the demo. */
'use strict';

function vAuth() {
  const a = S.auth || (S.auth = { mode: 'login' }), m = a.mode;
  const head = { login: ['Log in', 'Use the email your UAT manager invited, or the one you signed up with.'], signup: ['Create an account', (CFG.domains || []).length ? `Use your ${CFG.domains.map(d => '@' + d).join(' or ')} email address. Invited by a UAT manager? Use the link in your invite email instead.` : 'Make your own test cycles, then invite your testers.'], forgot: ['Reset your password', 'We will email you a link to choose a new password.'], setpw: [a.kind === 'invite' ? 'Welcome! Choose a password' : 'Choose a new password', 'At least 8 characters. You will use it with your email to log in.'], sent: ['Check your email', ''] }[m];
  const email = `<label class="fl wide" for="au-email">Email<input type="email" class="full" id="au-email" autocomplete="email" required value="${esc(a.email || '')}"></label>`;
  const pw = (lab, ac) => `<label class="fl wide" for="au-pw">${lab}<input type="password" class="full" id="au-pw" autocomplete="${ac}" required minlength="${m === 'login' ? 1 : 8}"></label>`;
  const fields = m === 'login' ? email + pw('Password', 'current-password') : m === 'signup' ? email + pw('Password (at least 8 characters)', 'new-password') : m === 'forgot' ? email : m === 'setpw' ? pw('New password', 'new-password') : '';
  const btn = { login: 'Log in', signup: 'Create account', forgot: 'Send reset link', setpw: 'Save password' }[m];
  const links = m === 'login' ? '<button type="button" class="btn link small" data-a="authMode" data-v="forgot">Forgot your password?</button><button type="button" class="btn link small" data-a="authMode" data-v="signup">New here? Create an account</button>'
    : m === 'setpw' ? '' : '<button type="button" class="btn link small" data-a="authMode" data-v="login">← Back to log in</button>';
  return `<div class="authwrap"><section class="panel authcard">
    <div class="stack" style="gap:4px"><span class="eyebrow">ReleaseReady</span><h2>${head[0]}</h2>${head[1] ? `<p class="muted">${head[1]}</p>` : ''}</div>
    ${a.err ? `<div class="q" role="alert">${esc(a.err)}</div>` : ''}${a.msg ? `<div class="note" role="status">${esc(a.msg)}</div>` : ''}
    ${m === 'sent' ? '<button class="btn primary" data-a="authMode" data-v="login">Back to log in</button>' : `<form class="stack" data-form="auth" novalidate>${fields}<button type="submit" class="btn primary" ${a.busy ? 'disabled' : ''}>${a.busy ? 'Please wait…' : btn}</button></form>`}
    ${links ? `<div class="authlinks">${links}</div>` : ''}
  </section>
  ${m === 'login' || m === 'signup' ? `<section class="panel authcard demo"><div class="stack" style="gap:4px"><b>Just looking?</b><span class="small muted">Try the demo: your own private copy with three sample test cycles. No account or email needed. Switch between the UAT manager and any tester at the top.</span></div><button class="btn" data-a="authDemo" ${a.busy ? 'disabled' : ''}>Try the demo</button></section>` : ''}</div>`;
}
async function authSubmit() {
  const a = S.auth, val = id => (document.getElementById(id) || {}).value || '';
  const email = val('au-email').trim(), pw = val('au-pw');
  if (a.mode !== 'setpw') a.email = email;
  if (a.mode !== 'setpw' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { a.err = 'Enter your email address.'; render(); return; }
  if ((a.mode === 'signup' || a.mode === 'setpw') && pw.length < 8) { a.err = 'Please choose a password with at least 8 characters.'; render(); return; }
  if (a.mode === 'login' && !pw) { a.err = 'Enter your password.'; render(); return; }
  a.err = ''; a.msg = ''; a.busy = true; render();
  try {
    if (a.mode === 'login') { saveSes(await api('/api/auth/login', { email, password: pw })); await afterLogin(); return; }
    if (a.mode === 'signup') { const j = await api('/api/auth/signup', { email, password: pw }); if (j.access_token) { saveSes(j); await afterLogin(); return; } S.auth = { mode: 'sent', email, msg: `We sent a link to ${email}. Open it to confirm your email, then log in here.` }; }
    if (a.mode === 'forgot') { await api('/api/auth/recover', { email }); S.auth = { mode: 'sent', email, msg: `If ${email} has an account, we have sent it a link to choose a new password. The link works once.` }; }
    if (a.mode === 'setpw') { await api('/api/auth/password', { password: pw }); toast('Password saved'); await afterLogin(); return; }
  } catch (e) { S.auth.err = e.message; }
  S.auth.busy = false; render();
}
