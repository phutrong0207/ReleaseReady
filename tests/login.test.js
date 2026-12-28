const { B, M } = require('./urls');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
async function call(path, body, tok, method) { const r = await fetch(B + path, { method: method || (body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) }; }
async function user(email) { let r = await call('/api/auth/signup', { email, password: 'password123' }); await fetch(M + '/mock/confirm?email=' + email); r = await call('/api/auth/login', { email, password: 'password123' }); return r.j.access_token; }
(async () => {
  ok((await call('/api/config')).j.auth === true, 'config says login is on');
  ok((await call('/api/cycles')).s === 401, 'no token -> 401');
  ok((await call('/api/cycles', null, 'madeup')).s === 401, 'fake token -> 401');
  const r0 = await call('/api/auth/signup', { email: 'x@test.dev', password: 'short' }); ok(r0.s === 400, 'short password refused');
  const s1 = await call('/api/auth/signup', { email: 'new@test.dev', password: 'password123' }); ok(s1.j.confirm === true, 'signup asks to confirm email');
  const l1 = await call('/api/auth/login', { email: 'new@test.dev', password: 'password123' }); ok(l1.s === 400 && /confirm/.test(l1.j.message), 'unconfirmed login refused: ' + l1.j.message);
  const bad = await call('/api/auth/login', { email: 'new@test.dev', password: 'wrong' }); ok(/do not match/.test(bad.j.message), 'wrong password message');
  const owner = await user('owner@test.dev');
  const oc = await call('/api/cycles', null, owner); ok(oc.j.cycles.length === 3 && oc.j.cycles.every(c => c.role === 'manager'), 'owner claims 3 old cycles');
  const cy = oc.j.cycles[0].id;
  const stranger = await user('stranger@test.dev');
  ok((await call('/api/cycles', null, stranger)).j.cycles.length === 0, 'stranger sees no cycles');
  ok((await call('/api/data?cycle=' + cy, null, stranger)).s === 403, 'stranger cannot read a cycle');
  ok((await call('/api/data/sync', { cycle: cy, upsert: { steps: [{ id: 'x', scenario: 'a', action: 'b', expected: 'c' }] } }, stranger)).s === 403, 'stranger cannot write');
  ok((await call('/api/cycles/save', { cycle: { id: cy, name: 'hacked' } }, stranger)).s === 403, 'stranger cannot rename a cycle');
  ok((await call('/api/data/reset', {}, stranger)).j.deleted === 0, 'stranger reset deletes nothing');
  ok((await call('/api/access?cycle=' + cy, null, stranger)).s === 403, 'stranger cannot see access list');
  // invite Alex
  const inv = await call('/api/access/invite', { cycle: cy, email: 'alex@test.dev', role: 'tester', tester: 'Alex' }, owner); ok(inv.j.ok && inv.j.emailed === true, 'invite emailed');
  ok((await call('/api/access/invite', { cycle: cy, email: 'other@test.dev', role: 'tester', tester: 'Alex' }, owner)).j.code === 'taken', 'same tester name twice refused');
  ok((await call('/api/access/invite', { cycle: cy, email: 'z@test.dev', role: 'tester', tester: 'Bad|name' }, owner)).s === 400, 'bad tester name refused');
  const ni = await call('/api/access/invite', { cycle: cy, email: 'nina@test.dev', role: 'tester', tester: '  Nina  ' }, owner); ok(ni.j.ok && ni.j.tester === 'Nina', 'new name invite ok');
  const t2 = (await call('/api/data?cycle=' + cy, null, owner)).j.tables.testers; ok(t2.some(t => t.id === 'Nina' && t.name === 'Nina'), 'new tester added to the script');
  ok((await call('/api/access/invite', { cycle: cy, email: 'other2@test.dev', role: 'tester', tester: 'nina' }, owner)).j.code === 'taken', 'same name, other case, refused');
  // Alex accepts: gets a session from the invite link and sets a password
  const link = await (await fetch(M + '/mock/link?email=alex@test.dev')).json();
  ok((await call('/api/auth/password', { password: 'alexpass1' }, link.access_token)).j.ok, 'invited user sets password');
  const alex = (await call('/api/auth/login', { email: 'alex@test.dev', password: 'alexpass1' })).j.access_token;
  const ac = await call('/api/cycles', null, alex); ok(ac.j.cycles.length === 1 && ac.j.cycles[0].role === 'tester' && ac.j.cycles[0].me === 'Alex', 'Alex sees 1 cycle as tester Alex');
  const acc = await call('/api/access?cycle=' + cy, null, owner); ok(acc.j.members.length === 2 && !acc.j.invites.some(i => i.email === 'alex@test.dev'), 'invite became a member');
  const d = (await call('/api/data?cycle=' + cy, null, alex)).j.tables; ok(d.notifications.every(n => n.recipient === 'Alex'), 'Alex only sees own notifications');
  // tester sync
  const before = (await call('/api/data?cycle=' + cy, null, owner)).j.tables;
  const sync = await call('/api/data/sync', { cycle: cy, upsert: {
    results: [{ id: 'Alex|9', tester: 'Alex', step: '9', result: 'pass' }, { id: 'Sam|9', tester: 'Sam', step: '9', result: 'fail' }],
    feedback: [{ id: 'Alex|9|0', result_id: 'Alex|9', tester: 'Alex', step: '9', category: 'bug', body: 'mine' }, { id: 'Priya|1|0', result_id: 'Priya|1', tester: 'Priya', step: '1', category: 'bug', body: 'HACKED' }],
    steps: [{ id: '1', scenario: 'x', action: 'HACKED', expected: 'y' }], tickets: [{ key: 'X-1', summary: 'HACKED' }],
    chat_messages: [{ id: 'ch1', problem_id: 'p', sender: 'Alex', body: 'hi' }, { id: 'ch2', problem_id: 'p', sender: 'Sam', body: 'fake' }],
    notifications: [{ id: 'nnew', recipient: 'manager', kind: 'feedback', body: 'Alex says hi' }],
    settings: [{ key: 'completed', value: { Alex: true, Sam: false } }, { key: 'appName', value: 'HACKED' }, { key: 'seq', value: 1 }]
  }, delete: { results: ['Priya|1'], steps: ['1'], tickets: ['T-1'] } }, alex);
  ok(sync.s === 200, 'tester sync accepted, dropped ' + sync.j.dropped);
  const after = (await call('/api/data?cycle=' + cy, null, owner)).j.tables;
  const has = (t, k, v) => after[t].some(r => r[k] === v);
  ok(has('results', 'id', 'Alex|9') && !has('results', 'id', 'Sam|9'), 'only own result saved');
  ok(has('feedback', 'body', 'mine') && !has('feedback', 'body', 'HACKED'), 'only own comment saved');
  ok(!after.steps.some(s => s.action === 'HACKED') && after.steps.length === before.steps.length, 'steps untouched');
  ok(after.tickets.length === before.tickets.length && !has('tickets', 'summary', 'HACKED'), 'tickets untouched');
  ok(after.results.length === before.results.length + 1, 'Priya result not deleted');
  ok(has('chat_messages', 'id', 'ch1') && !has('chat_messages', 'id', 'ch2'), 'only own chat message');
  ok(has('notifications', 'id', 'nnew'), 'tester can send a notification');
  const st = Object.fromEntries(after.settings.map(r => [r.key, r.value]));
  const oldSt = Object.fromEntries(before.settings.map(r => [r.key, r.value]));
  ok(st.completed.Alex === true && st.completed.Sam === oldSt.completed.Sam && st.appName === oldSt.appName && st.seq === oldSt.seq, 'settings: own completed only, counters never go down');
  ok((await call('/api/cycles/save', { cycle: { id: cy, name: 'renamed by tester', stats: { testers: 9 } } }, alex)).s === 200, 'tester cycle save ok');
  const c2 = (await call('/api/cycles', null, owner)).j.cycles.find(c => c.id === cy); ok(c2.name !== 'renamed by tester' && c2.stats.testers === 9, 'tester only changes stats');
  ok((await call('/api/access?cycle=' + cy, null, alex)).s === 403, 'tester cannot see access list');
  ok((await call('/api/access/invite', { cycle: cy, email: 'q@test.dev', role: 'manager' }, alex)).s === 403, 'tester cannot invite');
  // notes
  const mn = await call('/api/notes?view=manager', null, owner); ok(mn.j.notes.some(n => n.id === 'nnew'), 'manager gets the note');
  ok((await call('/api/notes?view=manager', null, alex)).j.notes.length === 0, 'tester gets no manager notes');
  ok((await call('/api/notes/read', { items: [{ cycle: cy, id: 'nnew' }] }, alex)).s === 200, 'tester read call returns ok');
  const mn2 = await call('/api/notes?view=manager', null, owner); ok(mn2.j.notes.find(n => n.id === 'nnew').is_read !== true, 'tester cannot mark the manager\'s note read');
  // new cycle by Alex: Alex becomes its manager
  ok((await call('/api/cycles/save', { cycle: { id: 'alexcycle', name: 'Mine' } }, alex)).s === 200, 'tester makes own cycle');
  ok((await call('/api/cycles', null, alex)).j.cycles.find(c => c.id === 'alexcycle').role === 'manager', 'and manages it');
  ok((await call('/api/cycles/save', { cycle: { id: cy, name: 'x' } }, stranger)).s === 403, 'cannot take over an existing id');
  // remove + last manager
  ok((await call('/api/access/remove', { cycle: cy, user_id: acc.j.members.find(m => m.you).user_id }, owner)).j.code === 'last_manager', 'cannot remove the last manager');
  ok((await call('/api/access/remove', { cycle: cy, user_id: acc.j.members.find(m => !m.you).user_id }, owner)).j.ok, 'remove Alex');
  ok((await call('/api/data?cycle=' + cy, null, alex)).s === 403, 'removed Alex locked out');
  // company emails only
  const gm = await call('/api/auth/signup', { email: 'someone@gmail.com', password: 'password123' }); ok(gm.s === 403 && /only for @test.dev/.test(gm.j.message), 'gmail sign-up refused');
  await call('/api/access/invite', { cycle: cy, email: 'ext@gmail.com', role: 'tester', tester: 'Extra' }, owner);
  const xl = await (await fetch(M + '/mock/link?email=ext@gmail.com')).json();
  await call('/api/auth/password', { password: 'extpass12' }, xl.access_token);
  const ext = (await call('/api/auth/login', { email: 'ext@gmail.com', password: 'extpass12' })).j.access_token;
  const em = await call('/api/me', null, ext); ok(em.j.user.canCreate === false, 'invited outsider cannot add cycles (me)');
  ok((await call('/api/cycles', null, ext)).j.cycles.length === 1, 'invited outsider sees the cycle');
  ok((await call('/api/cycles/save', { cycle: { id: 'extcycle', name: 'x' } }, ext)).j.code === 'domain', 'invited outsider cannot add cycles (server)');
  ok((await call('/api/me', null, owner)).j.user.canCreate === true, 'owner can add cycles');
  ok((await call('/api/notes?view=all', null, owner)).j.notes.length >= 1, 'view=all notes');
  // demo
  const demo = await call('/api/demo/start', {}); ok(!!demo.j.access_token, 'demo start');
  const dc = (await call('/api/cycles', null, demo.j.access_token)).j.cycles; ok(dc.length === 3 && dc.every(c => c.id.startsWith('demo-') && c.role === 'manager'), 'demo gets 3 own copies');
  const dd = (await call('/api/data?cycle=' + dc[0].id, null, demo.j.access_token)).j.tables; ok(dd.feedback.length === 8, 'demo copy has the sample data');
  ok((await call('/api/data?cycle=' + cy, null, demo.j.access_token)).s === 403, 'demo cannot read real cycles');
  ok((await call('/api/access/invite', { cycle: dc[0].id, email: 'spam@test.dev', role: 'manager' }, demo.j.access_token)).j.code === 'demo', 'demo cannot send invites');
  ok((await call('/api/check-comment', { text: 'x' })).s === 401, 'AI route needs login');
  // logout + refresh
  const lr = await call('/api/auth/login', { email: 'owner@test.dev', password: 'password123' });
  const rf = await call('/api/auth/refresh', { refresh_token: lr.j.refresh_token }); ok(!!rf.j.access_token, 'refresh works');
  await call('/api/auth/logout', {}, rf.j.access_token); ok((await call('/api/cycles', null, rf.j.access_token)).s === 401, 'logged out token refused');
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exitCode = fails ? 1 : 0;
})();
