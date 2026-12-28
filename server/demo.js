// "Try the demo": each visitor gets a demo account and their own copy of the sample test cycles (demo-seed.json).
// Copies older than DEMO_DAYS days are deleted, with their demo accounts.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { TABLES } = require('./db');

function createDemo({ store, auth }) {
  const DEMO_SEED = JSON.parse(fs.readFileSync(path.join(__dirname, 'demo-seed.json'), 'utf8'));
  const DEMO_DAYS = 7;
  const demoId = () => 'demo-' + Date.now().toString(36) + '-' + crypto.randomBytes(3).toString('hex');
  let lastSweep = 0;
  async function sweepDemos() {   // demo copies older than DEMO_DAYS days are deleted, with their demo accounts
    if (Date.now() - lastSweep < 60 * 60 * 1000) return; lastSweep = Date.now();
    const old = (await store.membersLike('demo-')).filter(m => { const t = parseInt(m.cycle.split('-')[1], 36); return t && Date.now() - t > DEMO_DAYS * 864e5; });
    const users = [...new Set(old.map(m => m.user_id))], cycles = new Set(old.map(m => m.cycle));
    for (const u of users) (await store.membersOf(u)).forEach(m => { if (m.role === 'manager') cycles.add(m.cycle); });   // and test cycles the demo account added
    for (const c of cycles) await store.deleteCycle(c);
    for (const u of users) { try { await auth.deleteUser(u); } catch (e) { console.error('demo user', e.message); } }
    if (cycles.size) console.log(`Deleted ${cycles.size} old demo test cycles.`);
  }
  async function startDemo(req) {
    const key = demoId(), email = `rr-${key}@example.com`, password = crypto.randomBytes(18).toString('base64url');
    const user = await auth.createUser(email, password, { rr_demo: true });
    const s = await auth.login(email, password);
    for (const [n, c] of DEMO_SEED.cycles.entries()) {
      const id = `${key}-${n + 1}`, { people, ...cy } = c; void people;
      await store.saveCycle({ ...cy, id, created: new Date().toISOString() });
      const t = DEMO_SEED.tables[c.id] || {}, upsert = {};
      Object.keys(TABLES).forEach(k => { if ((t[k] || []).length) upsert[k] = t[k]; });
      await store.sync(id, { upsert, del: {} });
      await store.putMember({ cycle: id, user_id: user.id, email, role: 'manager', tester: null });
    }
    sweepDemos().catch(e => console.error('demo sweep', e.message));
    void req; return s;
  }


  return { startDemo, sweepDemos };
}

module.exports = { createDemo };
