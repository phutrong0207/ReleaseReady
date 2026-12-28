// Jira (UAT manager only): send tickets, check the Jira space, read statuses back.
module.exports = ctx => {
  const { store, send, bad, readBody, okCycle, limited, people, jira, JIRA_PROJECT, issueFields, okProject } = ctx;
  return async function (route, req, res, url, me) {
  if (route === 'POST /api/jira/push' || route === 'POST /api/jira/refresh' || route === 'POST /api/jira/sync') {
    const b = await readBody(req, 20 * 1024);
    if (!jira) return bad(res, 'jira_off', 'Jira is not set up on this server. See "Connect Jira" in the README.', 404);
    if (!okCycle(b.cycle)) return bad(res, 'bad_cycle', 'Which test cycle?');
    people.need(me, b.cycle, ['manager']);
    if (!me.open && me.user.demo) return bad(res, 'demo', 'Sending to Jira is switched off in the demo.', 403);
    try { return await jiraRoute(route, b, me, res); }
    catch (e) { if (!e.status) throw e; return bad(res, 'jira_error', 'Jira: ' + e.message, 502); }   // never pass Jira's 401 on: the app would think you were logged out
  }
  async function jiraRoute(route, b, me, res) {
    const [tickets, settings] = await Promise.all([store.rows(b.cycle, 'tickets'), store.rows(b.cycle, 'settings')]);
    const project = String(b.project || (settings.find(x => x.key === 'jiraProject') || {}).value || JIRA_PROJECT).trim().toUpperCase();

    if (route === 'POST /api/jira/sync') {   // the space's issues for the duplicate check, and the status of every linked ticket
      if (!okProject(project)) return bad(res, 'bad_project', 'Enter the Jira project key, for example UAT (capital letters, as shown in Jira).');
      if (!me.open && limited('jirasync:' + me.user.id, 120, 60 * 60 * 1000)) return bad(res, 'rate_limited', 'Jira was checked a lot this hour. Please wait a little.', 429);
      await jira.project(project);
      const issues = await jira.search(project, !!b.includeDone, 200), seen = new Set(issues.map(i => i.key));
      const keyOf = t => t.details && t.details.jira ? t.details.jira.key : t.source === 'Jira' ? t.key : null;
      const other = tickets.filter(t => keyOf(t) && !seen.has(keyOf(t))), st = other.length ? await jira.statuses(other.map(keyOf)) : {};
      const statuses = {}; other.forEach(t => { const j = st[keyOf(t)]; if (j) statuses[t.key] = j; });
      return send(res, 200, { issues, statuses, project, at: new Date().toISOString() });
    }
    if (route === 'POST /api/jira/refresh') {   // statuses from Jira, for tickets sent from here and tickets imported from Jira
      const keyOf = t => t.details && t.details.jira ? t.details.jira.key : t.source === 'Jira' ? t.key : null;
      const ours = tickets.filter(keyOf), st = ours.length ? await jira.statuses(ours.map(keyOf)) : {};
      const out = {}; ours.forEach(t => { const j = st[keyOf(t)]; if (j) out[t.key] = j; });
      return send(res, 200, { statuses: out, checked: ours.length });
    }

    if (!okProject(project)) return bad(res, 'bad_project', 'Enter the Jira project key, for example UAT or EXP (capital letters, as shown in Jira).');
    if (!Array.isArray(b.keys) || !b.keys.length || b.keys.length > 50) return bad(res, 'bad_request', 'Pick the tickets to send (up to 50 at a time).');
    if (!me.open && limited('jira:' + me.user.id, 200, 60 * 60 * 1000)) return bad(res, 'rate_limited', 'A lot of tickets were sent this hour. Please wait a little.', 429);
    await jira.project(project);
    const types = await jira.issueTypes(project);
    const cycleName = ((await store.getCycle(b.cycle)) || {}).name || '';
    // Screenshots: from the results the reports came from (feedback row -> result row)
    const [feedback, results] = await Promise.all([store.rows(b.cycle, 'feedback'), store.rows(b.cycle, 'results')]);
    const fb = new Map(feedback.map(f => [f.id, f])), rs = new Map(results.map(r => [r.id, r]));
    const pushed = [], failed = [];
    for (const key of b.keys) {
      const t = tickets.find(x => x.key === key);
      if (!t || t.source === 'Jira') { failed.push({ key, message: 'Not a ticket made in ReleaseReady.' }); continue; }
      if (t.details && t.details.jira) { pushed.push({ key, jira: t.details.jira, already: true }); continue; }
      try {
        const type = jira.pickType(types, t.type);
        if (!type) throw new Error(`The Jira project ${project} has no issue type ReleaseReady can use.`);
        const made = await jira.create(issueFields(t, { project, typeId: type.id, cycleName }));
        const info = { key: made.key, url: jira.browse(made.key), type: type.name, at: new Date().toISOString() };
        let shots = 0;
        const seen = new Set();
        for (const e of (t.evidence || [])) {
          const r = rs.get((fb.get(e.id) || {}).result_id);
          if (!r || !r.screenshot_data || seen.has(r.id) || shots >= 5 || r.screenshot_data.length > 7e6) continue;
          seen.add(r.id);
          try { if (await jira.attach(made.key, `screenshot-${String(e.tester).replace(/[^\w-]+/g, '')}-step-${String(e.step).replace(/[^\w.-]+/g, '')}.${(/^data:image\/(\w+)/.exec(r.screenshot_data) || [, 'png'])[1]}`, r.screenshot_data)) shots++; }
          catch (err) { console.error('jira attach', err.message); }
        }
        info.shots = shots;
        await store.sync(b.cycle, { upsert: { tickets: [{ ...t, details: { ...(t.details || {}), jira: info } }] }, del: {} });   // remember it, so it is never sent twice
        pushed.push({ key, jira: info });
      } catch (e) {
        failed.push({ key, message: e.message });
        if (e.status === 401 || e.status === 403) break;   // the same for every ticket: stop here
      }
    }
    return send(res, 200, { pushed, failed, project });
  }
    return false;
  };
};
