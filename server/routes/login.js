// Log in, sign up, password reset and "Try the demo". These answer before anyone is logged in.
const authErr = e => ({
  invalid_credentials: 'That email and password do not match. Try again, or reset your password.',
  email_not_confirmed: 'Please confirm your email first: open the link we sent you.',
  user_already_exists: 'There is already an account with this email. Log in instead.',
  weak_password: 'Please choose a longer password (at least 8 characters).',
  over_email_send_rate_limit: 'Too many emails were sent just now. Please wait a few minutes and try again.',
  over_request_rate_limit: 'Too many tries. Please wait a minute and try again.'
}[e.code] || e.message);


module.exports = ctx => {
  const { store, auth, send, bad, readBody, okEmail, siteUrl, ipOf, tokenOf, limited, people, demo } = ctx;
  return async function (route, req, res, url, me) {
  if (url.pathname.startsWith('/api/auth/') || route === 'POST /api/demo/start') {
    if (!auth) return bad(res, 'auth_off', 'Login is not set up on this server.', 404);
    const b = req.method === 'POST' ? await readBody(req, 10 * 1024) : {};
    const ip = ipOf(req);
    try {
      if (route === 'POST /api/auth/login') {
        if (limited('login:' + ip, 20, 10 * 60 * 1000)) return bad(res, 'over_request_rate_limit', authErr({ code: 'over_request_rate_limit' }), 429);
        if (!okEmail(b.email) || typeof b.password !== 'string') return bad(res, 'bad_request', 'Enter your email and password.');
        return send(res, 200, await auth.login(b.email.trim().toLowerCase(), b.password));
      }
      if (route === 'POST /api/auth/signup') {
        if (limited('signup:' + ip, 5, 60 * 60 * 1000)) return bad(res, 'over_request_rate_limit', authErr({ code: 'over_request_rate_limit' }), 429);
        if (!okEmail(b.email)) return bad(res, 'bad_request', 'Enter a valid email address.');
        if (typeof b.password !== 'string' || b.password.length < 8) return bad(res, 'weak_password', authErr({ code: 'weak_password' }));
        const em = b.email.trim().toLowerCase();
        if (!people.domainOk(em) && em !== people.OWNER && !(await store.invitesFor(em)).length) return bad(res, 'domain', `Sign-up is only for ${people.domainList()} email addresses. If a UAT manager invited you, use the link in your invite email.`, 403);
        return send(res, 200, await auth.signUp(b.email.trim().toLowerCase(), b.password, siteUrl(req)));
      }
      if (route === 'POST /api/auth/refresh') {
        if (typeof b.refresh_token !== 'string') return bad(res, 'bad_request', 'No session.');
        return send(res, 200, await auth.refresh(b.refresh_token));
      }
      if (route === 'POST /api/auth/recover') {
        if (limited('recover:' + ip, 5, 60 * 60 * 1000)) return bad(res, 'over_request_rate_limit', authErr({ code: 'over_request_rate_limit' }), 429);
        if (!okEmail(b.email)) return bad(res, 'bad_request', 'Enter a valid email address.');
        try { await auth.recover(b.email.trim().toLowerCase(), siteUrl(req)); } catch (e) { if (e.code === 'over_email_send_rate_limit') throw e; }   // same answer whether or not the account exists
        return send(res, 200, { ok: true });
      }
      if (route === 'POST /api/auth/password') {
        const t = tokenOf(req); if (!t || !(await auth.user(t))) return bad(res, 'login_needed', 'The link has expired. Ask for a new one.', 401);
        if (typeof b.password !== 'string' || b.password.length < 8) return bad(res, 'weak_password', authErr({ code: 'weak_password' }));
        await auth.setPassword(t, b.password);
        return send(res, 200, { ok: true });
      }
      if (route === 'POST /api/auth/logout') { await auth.logout(tokenOf(req)); return send(res, 200, { ok: true }); }
      if (route === 'POST /api/demo/start') {
        if (limited('demo:' + ip, 5, 60 * 60 * 1000) || limited('demo:all', 200, 60 * 60 * 1000)) return bad(res, 'over_request_rate_limit', 'Too many demo copies were made from here just now. Please try again in an hour.', 429);
        return send(res, 200, await demo.startDemo(req));
      }
    } catch (e) {
      if (e.status && e.status < 500) return bad(res, e.code || 'auth_error', authErr(e), e.status === 422 ? 400 : e.status);
      throw e;
    }
    return bad(res, 'not_found', 'Not found', 404);
  }
    return false;
  };
};
