// A small fake of Jira Cloud (REST API v3) for the tests, with two spaces (UAT and KAN) and a few issues.
const http = require('http');
const adf = t => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });
const issues = {
  'UAT-2': { fields: { summary: 'Monthly report chart is blank: only the title shows, no bars', issuetype: { name: 'Bug' }, priority: { name: 'High' }, description: adf('Exported from ReleaseReady as CSV'), labels: ['uat'] }, status: 'indeterminate', sname: 'In Review', attachments: [] },
  'UAT-3': { fields: { summary: 'Sign in takes about 10 seconds before the dashboard opens', issuetype: { name: 'Bug' }, priority: { name: 'Medium' }, description: adf('Found by the dev team. Login API is slow.'), labels: [], parent: { fields: { summary: 'Login' } } }, status: 'new', sname: 'To Do', attachments: [] },
  'KAN-1': { fields: { summary: 'Payment history filter by month', issuetype: { name: 'Story' }, priority: { name: 'Low' }, description: null, labels: [] }, status: 'new', sname: 'To Do', attachments: [] },
  'UAT-4': { fields: { summary: 'Old crash on the settings screen', issuetype: { name: 'Bug' }, priority: { name: 'Low' }, description: null, labels: [] }, status: 'done', sname: 'Done', attachments: [] }
};
let n = 10; const log = [];
const AUTH = 'Basic ' + Buffer.from('me@test.dev:jiratoken').toString('base64');
http.createServer((req, res) => {
  const chunks = []; req.on('data', c => chunks.push(c)); req.on('end', () => {
    const url = new URL(req.url, 'http://x'), p = url.pathname, raw = Buffer.concat(chunks);
    const out = (s, j) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
    if (p === '/mock/issues') return out(200, issues);
    if (p === '/mock/set') { const i = issues[url.searchParams.get('key')]; i.status = url.searchParams.get('cat'); i.sname = url.searchParams.get('name'); return out(200, {}); }
    if (req.headers.authorization !== AUTH) return out(401, { errorMessages: ['Client must be authenticated to access this resource.'] });
    log.push(req.method + ' ' + p);
    if (p === '/rest/api/3/project/UAT' || p === '/rest/api/3/project/KAN') return out(200, { key: p.split('/').pop(), name: 'project' });
    if (p.startsWith('/rest/api/3/project/')) return out(404, { errorMessages: ['No project could be found with key'] });
    if (/^\/rest\/api\/3\/issue\/createmeta\/(UAT|KAN)\/issuetypes$/.test(p)) return out(200, { issueTypes: [{ id: '1', name: 'Task' }, { id: '2', name: 'Bug' }, { id: '3', name: 'Story' }, { id: '4', name: 'Epic' }, { id: '5', name: 'Sub-task', subtask: true }] });
    if (p === '/rest/api/3/issue' && req.method === 'POST') {
      const f = JSON.parse(raw).fields;
      if (f.priority) return out(400, { errors: { priority: "Field 'priority' cannot be set. It is not on the appropriate screen, or unknown." } });
      if (f.labels && f.labels.some(l => / /.test(l))) return out(400, { errors: { labels: 'spaces' } });
      if (!f.description || f.description.type !== 'doc') return out(400, { errors: { description: 'must be ADF' } });
      const key = f.project.key + '-' + (++n); issues[key] = { fields: f, status: 'new', sname: 'To Do', attachments: [] }; return out(201, { id: String(n), key, self: 'x' });
    }
    const am = /^\/rest\/api\/3\/issue\/([^/]+)\/attachments$/.exec(p);
    if (am) { if (req.headers['x-atlassian-token'] !== 'no-check') return out(403, {}); const fn = /filename="([^"]+)"/.exec(raw.toString('latin1')); issues[am[1]].attachments.push({ name: fn && fn[1], bytes: raw.length }); return out(200, [{ filename: fn && fn[1] }]); }
    if (p === '/rest/api/3/search/jql' && /^project/.test(JSON.parse(raw).jql)) {
      const b = JSON.parse(raw), proj = /project = "([^"]+)"/.exec(b.jql)[1], open = /statusCategory != Done/.test(b.jql);
      const list = Object.entries(issues).filter(([k, i]) => k.startsWith(proj + '-') && (!open || i.status !== 'done')).map(([k, i]) => ({ key: k, fields: { ...i.fields, status: { name: i.sname, statusCategory: { key: i.status } } } }));
      return out(200, { issues: list.slice(0, b.maxResults), isLast: true });
    }
    if (p === '/rest/api/3/search/jql') { const keys = [...JSON.parse(raw).jql.matchAll(/"([^"]+)"/g)].map(m => m[1]); return out(200, { issues: keys.filter(k => issues[k] || k.startsWith('EXP')).map(k => ({ key: k, fields: { status: { name: issues[k] ? issues[k].sname : 'In Review', statusCategory: { key: issues[k] ? issues[k].status : 'indeterminate' } } } })) }); }
    out(404, { errorMessages: ['nope ' + p] });
  });
}).listen(Number(process.env.PORT) || 9998);
