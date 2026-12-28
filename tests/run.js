// Runs the tests: npm test
// For each test file it starts a fresh fake Supabase Auth, a fresh fake Jira, and the real server with a copy of
// seed-db.json (3 sample test cycles) in a temporary file, runs the file, then stops everything.
// No accounts, keys or internet needed: nothing leaves the computer.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PORTS = { app: 3911, auth: 9911, jira: 9912 };
const URL = p => `http://localhost:${p}`;
const files = fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js')).filter(f => !process.argv[2] || f.includes(process.argv[2]));

const start = (file, env, cwd = __dirname) => spawn(process.execPath, [file], { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
async function ready(url) {
  for (let i = 0; i < 50; i++) { try { await fetch(url); return; } catch { await new Promise(r => setTimeout(r, 100)); } }
  throw new Error('Did not start: ' + url);
}

(async () => {
  let failed = 0;
  for (const f of files) {
    const data = path.join(os.tmpdir(), `releaseready-test-${process.pid}-${f}.json`);
    fs.copyFileSync(path.join(__dirname, 'seed-db.json'), data);
    const procs = [
      start('fake-supabase-auth.js', { PORT: PORTS.auth }),
      start('fake-jira.js', { PORT: PORTS.jira }),
      start('server.js', {
        PORT: PORTS.app, DB: 'local', DATA_FILE: data,
        SUPABASE_URL: URL(PORTS.auth), AUTH_URL: URL(PORTS.auth), SUPABASE_SERVICE_ROLE_KEY: 'service', SUPABASE_KEY: 'publ',
        OWNER_EMAIL: 'owner@test.dev', ALLOWED_DOMAINS: 'test.dev',
        JIRA_URL: URL(PORTS.jira), JIRA_EMAIL: 'me@test.dev', JIRA_API_TOKEN: 'jiratoken', JIRA_PROJECT: 'UAT',
        GEMINI_API_KEY: '', PUBLIC_URL: ''
      }, ROOT)
    ];
    let log = ''; procs[2].stdout.on('data', d => { log += d; }); procs[2].stderr.on('data', d => { log += d; });
    try {
      await Promise.all([ready(URL(PORTS.auth) + '/mock/log'), ready(URL(PORTS.jira) + '/mock/issues'), ready(URL(PORTS.app) + '/api/config')]);
      const code = await new Promise(res => {
        const t = spawn(process.execPath, [path.join(__dirname, f)], { env: { ...process.env, TEST_APP: URL(PORTS.app), TEST_AUTH: URL(PORTS.auth), TEST_JIRA: URL(PORTS.jira) }, stdio: 'inherit' });
        t.on('exit', res);
      });
      if (code) { failed++; console.log(`\n${f} FAILED. Server log:\n${log}`); } else console.log(`${f}: passed\n`);
    } catch (e) { failed++; console.log(f, e.message, log); }
    procs.forEach(p => p.kill());
    fs.rmSync(data, { force: true });
    await new Promise(r => setTimeout(r, 200));
  }
  console.log(failed ? `${failed} test file(s) failed` : `All ${files.length} test files passed`);
  process.exit(failed ? 1 : 0);
})();
