// Test cycles and their data: the list, saving, notifications, loading and saving a cycle (filtered for testers).
module.exports = ctx => {
  const { store, send, bad, readBody, okCycle, CYCLE_FIELDS, testerSync, testerView, people, auth } = ctx;
  return async function (route, req, res, url, me) {
  if (route === 'GET /api/me') {
    if (me.open) return send(res, 200, { user: null });
    people.lastClaim.set(me.user.id, Date.now()); await people.claim(me.user);
    return send(res, 200, { user: { id: me.user.id, email: me.user.email, demo: me.user.demo, canCreate: people.canCreate(me.user) } });
  }
  if (route === 'GET /api/cycles') {
    if (me.open) return send(res, 200, { cycles: await store.listCycles() });
    // New invites are picked up at most once a minute here (and always in /api/me, which the app calls after logging in)
    if (Date.now() - (people.lastClaim.get(me.user.id) || 0) > 60 * 1000) { people.lastClaim.set(me.user.id, Date.now()); await people.claim(me.user); me.mem = await people.memberships(me.user.id); }
    const mem = me.mem;
    const cycles = (await store.listCycles([...mem.keys()])).map(c => ({ ...c, role: mem.get(c.id).role, me: mem.get(c.id).tester || null }));
    return send(res, 200, { cycles });
  }
  if (route === 'POST /api/cycles/save') {
    const b = await readBody(req, 100 * 1024), c = {};
    if (!b.cycle || !okCycle(b.cycle.id)) return bad(res, 'bad_cycle', 'A test cycle needs a valid id.');
    CYCLE_FIELDS.forEach(k => { if (k in b.cycle) c[k] = b.cycle[k]; });
    if (!me.open) {
      const r = people.roleIn(me, c.id);
      if (!r) {   // a new test cycle: whoever makes it is its UAT manager
        if (await store.getCycle(c.id)) return bad(res, 'not_allowed', 'You are not part of this test cycle.', 403);
        if (!people.canCreate(me.user)) return bad(res, 'domain', `Only ${people.domainList()} accounts can add test cycles.`, 403);
        await store.saveCycle(c);
        await store.putMember({ cycle: c.id, user_id: me.user.id, email: me.user.email, role: 'manager', tester: null });
        return send(res, 200, { ok: true });
      }
      if (r === 'tester') { await store.saveCycle({ id: c.id, ...(c.stats ? { stats: c.stats } : {}) }); return send(res, 200, { ok: true }); }   // testers only refresh the numbers
    }
    await store.saveCycle(c);
    return send(res, 200, { ok: true });
  }
  if (route === 'GET /api/notes') {
    if (me.open) {
      const to = url.searchParams.get('to'); if (!to) return bad(res, 'bad_request', 'Whose notifications?');
      return send(res, 200, { notes: await store.notes(to) });
    }
    // view=all: everything for me, in each test cycle as my role there.
    // view=manager: notes for the UAT manager in the test cycles I manage.
    // view=tester: notes for me in the test cycles I test, plus (as=name) a preview of one tester in the cycles I manage.
    const view = url.searchParams.get('view'), as = url.searchParams.get('as'), pairs = [];
    me.mem.forEach(m => {
      if ((view === 'manager' || view === 'all') && m.role === 'manager') pairs.push({ cycle: m.cycle, to: 'manager' });
      if ((view === 'tester' || view === 'all') && m.role === 'tester' && m.tester) pairs.push({ cycle: m.cycle, to: m.tester });
      if (view === 'tester' && m.role === 'manager' && as) pairs.push({ cycle: m.cycle, to: as });
    });
    return send(res, 200, { notes: pairs.length ? await store.notesFor(pairs) : [] });
  }
  if (route === 'POST /api/notes/read') {
    const b = await readBody(req, 200 * 1024);
    let items = (b.items || []).filter(i => i && okCycle(i.cycle) && typeof i.id === 'string');
    if (!me.open) {
      const ok = [];
      for (const c of [...new Set(items.map(i => i.cycle))]) {
        const r = people.roleIn(me, c); if (!r) continue;
        if (r === 'manager') { ok.push(...items.filter(i => i.cycle === c)); continue; }
        const mine = new Set((await store.rows(c, 'notifications')).filter(n => n.recipient === me.mem.get(c).tester).map(n => n.id));
        ok.push(...items.filter(i => i.cycle === c && mine.has(i.id)));
      }
      items = ok;
    }
    if (items.length) await store.markRead(items);
    return send(res, 200, { ok: true });
  }
  if (route === 'GET /api/data') {
    const cycle = url.searchParams.get('cycle');
    if (!okCycle(cycle)) return bad(res, 'bad_cycle', 'Which test cycle?');
    const r = people.need(me, cycle), tables = await store.loadAll(cycle);
    return send(res, 200, { tables: r === 'tester' ? testerView(tables, me.mem.get(cycle).tester) : tables });
  }
  if (route === 'POST /api/data/sync') {
    const b = await readBody(req);
    if (!okCycle(b.cycle)) return bad(res, 'bad_cycle', 'Which test cycle?');
    const r = people.need(me, b.cycle);
    if (r === 'tester') {
      const t = await testerSync(me.mem.get(b.cycle).tester, b.upsert || {}, b.delete || {}, table => store.rows(b.cycle, table));
      await store.sync(b.cycle, { upsert: t.upsert, del: t.del });
      return send(res, 200, { ok: true, dropped: t.dropped });
    }
    await store.sync(b.cycle, { upsert: b.upsert || {}, del: b.delete || {} });
    return send(res, 200, { ok: true });
  }
  if (route === 'POST /api/data/reset') {
    if (me.open) { await store.reset(); return send(res, 200, { ok: true }); }
    const mine = [...me.mem.values()].filter(m => m.role === 'manager').map(m => m.cycle);   // only the test cycles you manage
    for (const c of mine) await store.deleteCycle(c);
    if (me.user.demo) { try { await auth.deleteUser(me.user.id); } catch (e) { console.error('demo user', e.message); } }   // the demo starts again with a new account
    return send(res, 200, { ok: true, deleted: mine.length });
  }
    return false;
  };
};
