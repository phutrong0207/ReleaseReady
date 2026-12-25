// Who may change what. The server checks this on every request, whatever the browser sends.
// A UAT manager may change anything in their own test cycles.
// A tester may only add or change their own results, comments, chat messages and notifications.

const own = (me, id) => typeof id === 'string' && id.startsWith(me + '|');   // result and comment ids start with "tester name|"
const byId = (rows, key) => { const m = new Map(); (rows || []).forEach(r => m.set(r[key], r)); return m; };

// Keep only the parts of a tester's save that are theirs. Everything else is dropped (and counted).
// existing(table) loads the rows the database already has for this test cycle.
async function testerSync(me, upsert, del, existing) {
  const up = {}, dl = {}; let dropped = 0;
  const keep = (t, rows) => { if (rows.length) up[t] = rows; };
  const keepDel = (t, ids) => { if (ids.length) dl[t] = ids; };
  const list = (o, t) => Array.isArray(o[t]) ? o[t] : [];
  const filter = (arr, ok) => arr.filter(x => { const y = ok(x); if (!y) dropped++; return y; });

  keep('results', filter(list(upsert, 'results'), r => r.tester === me && own(me, r.id)));
  keep('feedback', filter(list(upsert, 'feedback'), r => r.tester === me && own(me, r.id) && own(me, r.result_id)));
  keepDel('results', filter(list(del, 'results'), id => own(me, id)));
  keepDel('feedback', filter(list(del, 'feedback'), id => own(me, id)));
  keepDel('decisions', filter(list(del, 'decisions'), id => own(me, id)));   // a deleted comment takes its decisions with it

  // Messages under their own comments. They may not change what the UAT manager wrote.
  const msgUp = list(upsert, 'messages'), msgDel = list(del, 'messages');
  if (msgUp.length || msgDel.length) {
    const old = byId(await existing('messages'), 'id');
    const mgr = r => { const o = old.get(r.id); return o && o.sender === 'manager'; };
    keep('messages', filter(msgUp, r => own(me, r.feedback_id) && (mgr(r) ? r.sender === 'manager' && r.body === old.get(r.id).body : r.sender === 'tester')));
    keepDel('messages', filter(msgDel, id => old.has(id) && own(me, old.get(id).feedback_id)));
  }
  // Chat messages: only new ones, sent by them
  const chUp = list(upsert, 'chat_messages');
  if (chUp.length) {
    const old = byId(await existing('chat_messages'), 'id');
    keep('chat_messages', filter(chUp, r => r.sender === me && (!old.has(r.id) || old.get(r.id).sender === me)));
  }
  // Notifications: new ones they send, and "read" on their own
  const nUp = list(upsert, 'notifications');
  if (nUp.length) {
    const old = byId(await existing('notifications'), 'id'), rows = [];
    nUp.forEach(r => {
      const o = old.get(r.id);
      if (!o) rows.push(r);
      else if (o.recipient === me) { if (!!r.is_read !== !!o.is_read) rows.push({ ...o, is_read: !!r.is_read }); }
      else dropped++;
    });
    keep('notifications', rows);
  }
  // Settings: their own "completed" mark, and the two counters
  const sUp = list(upsert, 'settings');
  if (sUp.length) {
    const old = byId(await existing('settings'), 'key'), rows = [];
    sUp.forEach(r => {
      if (r.key === 'completed') {
        const v = { ...((old.get('completed') || {}).value || {}) }, mine = (r.value || {})[me];
        if (mine) v[me] = true; else delete v[me];
        rows.push({ key: 'completed', value: v });
      } else if (r.key === 'seq' || r.key === 'npos') {
        rows.push({ key: r.key, value: Math.max(Number(r.value) || 0, Number((old.get(r.key) || {}).value) || 0) });
      } else dropped++;
    });
    keep('settings', rows);
  }
  ['testers', 'steps', 'decisions', 'group_decisions', 'tickets', 'drafts'].forEach(t => { dropped += list(upsert, t).length; });
  ['testers', 'steps', 'group_decisions', 'tickets', 'drafts', 'notifications', 'chat_messages', 'settings'].forEach(t => { dropped += list(del, t).length; });
  return { upsert: up, del: dl, dropped };
}

// A tester sees the whole test cycle, except notifications meant for other people.
function testerView(tables, me) {
  return { ...tables, notifications: (tables.notifications || []).filter(n => n.recipient === me) };
}

module.exports = { testerSync, testerView, own };
