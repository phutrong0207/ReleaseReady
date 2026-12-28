// Who can open a test cycle (UAT manager only): the list, invites, removing people.
module.exports = ctx => {
  const { store, auth, send, bad, readBody, okCycle, okEmail, siteUrl, limited, people } = ctx;
  return async function (route, req, res, url, me) {
  if (route === 'GET /api/access') {
    const cycle = url.searchParams.get('cycle'); if (!okCycle(cycle)) return bad(res, 'bad_cycle', 'Which test cycle?');
    if (me.open) return send(res, 200, { members: [], invites: [], auth: false });
    people.need(me, cycle, ['manager']);
    const [members, invites] = await Promise.all([store.cycleMembers(cycle), store.cycleInvites(cycle)]);
    return send(res, 200, { members: members.map(m => ({ user_id: m.user_id, email: m.email, role: m.role, tester: m.tester, you: m.user_id === me.user.id })), invites: invites.map(i => ({ email: i.email, role: i.role, tester: i.tester })) });
  }
  if (route === 'POST /api/access/invite') {
    const b = await readBody(req, 10 * 1024), email = String(b.email || '').trim().toLowerCase();
    if (me.open) return bad(res, 'auth_off', 'Login is not set up on this server.', 404);
    if (!okCycle(b.cycle)) return bad(res, 'bad_cycle', 'Which test cycle?');
    people.need(me, b.cycle, ['manager']);
    if (me.user.demo) return bad(res, 'demo', 'Invites are switched off in the demo. Use "View as" to see the tester side.', 403);
    if (!okEmail(email)) return bad(res, 'bad_request', 'Enter a valid email address.');
    if (!['manager', 'tester'].includes(b.role)) return bad(res, 'bad_request', 'Pick a role.');
    // A tester is invited with the name they will have in this test cycle. A new name is added to the test script.
    let tester = b.role === 'tester' ? String(b.tester || '').trim().replace(/\s+/g, ' ') : null;
    if (b.role === 'tester') {
      if (!tester || tester.length > 40 || tester.includes('|') || tester.toLowerCase() === 'manager') return bad(res, 'bad_request', 'Enter a name for the tester (up to 40 characters, no | sign).');
      const rows = await store.rows(b.cycle, 'testers'), same = rows.find(t => t.name.toLowerCase() === tester.toLowerCase());
      if (same) tester = same.name;   // an existing tester in the script, written the way the script has it
      const [ms, is] = await Promise.all([store.cycleMembers(b.cycle), store.cycleInvites(b.cycle)]);
      if (ms.some(m => m.tester === tester && m.email !== email) || is.some(i => i.tester === tester && i.email !== email)) return bad(res, 'taken', `Someone else is already ${tester} in this test cycle. Pick another name, or remove them first.`);
      if (!same) await store.sync(b.cycle, { upsert: { testers: [{ id: tester, name: tester, position: rows.length }] }, del: {} });
    }
    const already = (await store.cycleMembers(b.cycle)).find(m => m.email === email);
    if (already) {
      if (already.user_id === me.user.id) return bad(res, 'bad_request', 'That is you.');
      await store.putMember({ ...already, role: b.role, tester });
      return send(res, 200, { ok: true, joined: true, tester });
    }
    if (limited('invite:' + me.user.id, 30, 60 * 60 * 1000)) return bad(res, 'over_email_send_rate_limit', 'You have sent a lot of invites this hour. Please try again later.', 429);
    await store.putInvite({ cycle: b.cycle, email, role: b.role, tester });
    let emailed = true;
    try { await auth.invite(email, siteUrl(req)); }
    catch (e) { if (e.status === 422 || e.code === 'email_exists' || e.code === 'user_already_exists') emailed = false; else if (e.code === 'over_email_send_rate_limit') emailed = 'later'; else throw e; }
    return send(res, 200, { ok: true, emailed, tester });
  }
  if (route === 'POST /api/access/remove') {
    const b = await readBody(req, 10 * 1024);
    if (me.open) return bad(res, 'auth_off', 'Login is not set up on this server.', 404);
    if (!okCycle(b.cycle)) return bad(res, 'bad_cycle', 'Which test cycle?');
    people.need(me, b.cycle, ['manager']);
    if (b.email) await store.dropInvite(b.cycle, String(b.email).toLowerCase());
    if (b.user_id) {
      const ms = await store.cycleMembers(b.cycle), m = ms.find(x => x.user_id === b.user_id);
      if (m && m.role === 'manager' && ms.filter(x => x.role === 'manager').length < 2) return bad(res, 'last_manager', 'A test cycle needs at least one UAT manager.');
      if (m) await store.dropMember(b.cycle, b.user_id);
    }
    return send(res, 200, { ok: true });
  }
    return false;
  };
};
