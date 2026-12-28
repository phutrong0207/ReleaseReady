// ReleaseReady server: serves the app, keeps the AI key secret, and stores data.
// No npm packages needed: Node.js 18 or newer.
const http = require('http');
const fs = require('fs');
const path = require('path');

// Load .env (KEY=value lines) before anything reads process.env
(function loadEnv() {
  const file = path.join(__dirname, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
})();

const { createStore, CYCLE_FIELDS, okCycle } = require('./server/db');
const { authClient } = require('./server/auth');
const { testerSync, testerView } = require('./server/access');
const { jiraClient, issueFields, okProject } = require('./server/jira');
const ai = require('./server/ai');
const { checkPrompt, draftPrompt, dupPrompt } = require('./server/prompts');
const httpx = require('./server/http');
const { createPeople } = require('./server/people');
const { createDemo } = require('./server/demo');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');
const store = createStore();
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

const { send } = httpx;

const auth = authClient();   // null: login is off (no SUPABASE_SERVICE_ROLE_KEY), and the app is open as before
const jira = jiraClient();   // null: Jira is not set up (no JIRA_URL, JIRA_EMAIL, JIRA_API_TOKEN)
const JIRA_PROJECT = (process.env.JIRA_PROJECT || '').trim().toUpperCase();
const people = createPeople({ store, auth });
const demo = createDemo({ store, auth });

// Everything the routes need, in one place
const ctx = { ...httpx, store, auth, ai, jira, JIRA_PROJECT, people, demo, okCycle, CYCLE_FIELDS, testerSync, testerView, issueFields, okProject, checkPrompt, dupPrompt, draftPrompt };
const loginRoutes = require('./server/routes/login')(ctx);
// Tried in this order; each answers the routes it knows and returns false for the rest
const routes = ['cycles', 'people', 'jira', 'ai'].map(n => require('./server/routes/' + n)(ctx));

async function api(req, res, url) {
  const route = req.method + ' ' + url.pathname;
  try {
    if (route === 'GET /api/config') {
      return send(res, 200, { ai: ai.hasKey() ? 'gemini' : 'none', db: store.kind, auth: !!auth, domains: auth ? people.DOMAINS : [], jira: jira ? { site: jira.site, project: JIRA_PROJECT } : null });
    }
    if (await loginRoutes(route, req, res, url) || res.headersSent) return;
    const me = await people.who(req);   // every route below needs a logged-in person when login is on
    for (const r of routes) if (await r(route, req, res, url, me) || res.headersSent) return;
    send(res, 404, { code: 'not_found' });
  } catch (e) {
    if (res.headersSent) { console.error(e); return; }
    if (e.status === 401 || e.status === 403) return send(res, e.status, { code: e.code, message: e.message });
    console.error(e);
    send(res, 500, { code: 'server_error', message: e.message });
  }
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) return api(req, res, url);
  const file = path.normalize(path.join(PUBLIC, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname)));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(PORT, async () => {
  console.log(`ReleaseReady is running at http://localhost:${PORT}`);
  console.log(`Database: ${store.kind === 'supabase' ? 'Supabase' : 'local file (data/local-db.json)'}`);
  console.log(jira ? `Jira: on (${jira.site}${JIRA_PROJECT ? ', project ' + JIRA_PROJECT : ''})` : 'Jira: off (no JIRA_URL, JIRA_EMAIL, JIRA_API_TOKEN). Tickets can still be exported as CSV.');
  console.log(auth ? `Login: on (Supabase Auth)${people.OWNER ? ', owner ' + people.OWNER : ''}${people.DOMAINS.length ? ', sign-up for ' + people.domainList() : ''}` : 'Login: off (no SUPABASE_SERVICE_ROLE_KEY). Anyone who opens the app can use it.');
  if (ai.hasKey()) {
    const m = await ai.models();
    console.log(`AI: Gemini (comment check: ${m.check}, ticket drafts: ${m.draft})`);
  } else console.log('AI: off (no GEMINI_API_KEY). The basic rule check is used instead.');
});
