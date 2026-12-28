// Who is asking, and what they may do: the login token, their role in each test cycle, invites and sign-up rules.
const { tokenOf } = require('./http');

function createPeople({ store, auth }) {
  const OWNER = (process.env.OWNER_EMAIL || '').trim().toLowerCase();
  // ALLOWED_DOMAINS (e.g. "pfizer.com,pfizer.co.uk"): only these emails can sign up and add test cycles.
  // People invited from other emails can still join the test cycles they are invited to. Empty: anyone can.
  const DOMAINS = (process.env.ALLOWED_DOMAINS || '').split(',').map(d => d.trim().toLowerCase().replace(/^@/, '')).filter(Boolean);
  const domainOk = email => !DOMAINS.length || DOMAINS.includes(String(email).split('@').pop());
  const canCreate = user => !!user && (user.demo || user.email === OWNER || domainOk(user.email));
  const domainList = () => DOMAINS.map(d => '@' + d).join(' or ');
  // Each trip to the database takes a few hundred milliseconds from Render, so who is in which test cycle
  // is remembered for 15 seconds. Any change to memberships (invite claimed, person removed, test cycle
  // deleted) forgets everything at once, so a removed person is locked out straight away.
  const memCache = new Map();
  ['putMember', 'dropMember', 'deleteCycle'].forEach(k => { const f = store[k]; store[k] = async (...a) => { try { return await f(...a); } finally { memCache.clear(); } }; });
  async function memberships(userId) {
    const hit = memCache.get(userId);
    if (hit && hit.until > Date.now()) return hit.mem;
    const mem = new Map((await store.membersOf(userId)).map(m => [m.cycle, m]));
    memCache.set(userId, { mem, until: Date.now() + 15 * 1000 });
    if (memCache.size > 2000) memCache.delete(memCache.keys().next().value);
    return mem;
  }
  // The person making this request and their test cycles. Throws 401 if not logged in.
  async function who(req) {
    if (!auth) return { open: true, user: null, mem: new Map() };
    const user = await auth.user(tokenOf(req));
    if (!user) { const e = new Error('Please log in.'); e.status = 401; e.code = 'login_needed'; throw e; }
    return { user, mem: await memberships(user.id) };
  }
  const roleIn = (me, cycle) => me.open ? 'manager' : ((me.mem.get(cycle) || {}).role || null);
  function need(me, cycle, roles = ['manager', 'tester']) {
    const r = roleIn(me, cycle);
    if (!roles.includes(r)) { const e = new Error(r ? 'Only the UAT manager of this test cycle can do that.' : 'You are not part of this test cycle.'); e.status = 403; e.code = 'not_allowed'; throw e; }
    return r;
  }
  // Waiting invitations become memberships when someone logs in with that (confirmed) email.
  // The owner (OWNER_EMAIL) becomes UAT manager of the test cycles made before login existed.
  const lastClaim = new Map();
  const ownerDone = new Set();   // the owner's old test cycles only need claiming once per server start
  async function claim(user) {
    if (!user.confirmed || !user.email) return;
    for (const i of await store.invitesFor(user.email)) {
      await store.putMember({ cycle: i.cycle, user_id: user.id, email: user.email, role: i.role, tester: i.tester || null });
      await store.dropInvite(i.cycle, i.email);
    }
    if (OWNER && user.email === OWNER && !ownerDone.has(user.id)) {
      ownerDone.add(user.id);
      const taken = new Set(await store.memberCycles());
      for (const id of await store.allCycleIds()) if (!taken.has(id)) await store.putMember({ cycle: id, user_id: user.id, email: user.email, role: 'manager', tester: null });
    }
  }


  return { OWNER, DOMAINS, domainOk, canCreate, domainList, memberships, who, roleIn, need, claim, lastClaim };
}

module.exports = { createPeople };
