// Send UAT tickets to Jira Cloud, and read their status back, with Jira's REST API (version 3).
// Turned on by three settings on the server: JIRA_URL, JIRA_EMAIL and JIRA_API_TOKEN.
// The token never reaches the browser: the browser asks this server, and this server asks Jira.

const PRIORITIES = ['High', 'Medium', 'Low'];
const b64 = s => typeof Buffer !== 'undefined' ? Buffer.from(s).toString('base64') : btoa(s);

function jiraClient() {
  const url = (process.env.JIRA_URL || '').trim().replace(/\/+$/, ''), email = process.env.JIRA_EMAIL, token = process.env.JIRA_API_TOKEN;
  if (!url || !email || !token) return null;
  const authH = 'Basic ' + b64(`${email}:${token}`);

  async function call(method, p, body, extra = {}) {
    const form = typeof FormData !== 'undefined' && body instanceof FormData;
    const res = await fetch(url + p, {
      method,
      headers: { Authorization: authH, Accept: 'application/json', ...(body && !form ? { 'Content-Type': 'application/json' } : {}), ...extra },
      body: form ? body : body ? JSON.stringify(body) : undefined
    });
    const text = await res.text(); let j = {};
    try { j = text ? JSON.parse(text) : {}; } catch (e) { /* not JSON */ }
    if (!res.ok) {
      const msgs = [...(j.errorMessages || []), ...Object.entries(j.errors || {}).map(([k, v]) => `${k}: ${v}`)];
      const e = new Error(msgs.join(' ') || { 401: 'Jira did not accept the email and API token.', 403: 'The Jira account is not allowed to do that.', 404: 'Not found in Jira.' }[res.status] || `Jira error ${res.status}`);
      e.status = res.status; e.fields = Object.keys(j.errors || {});
      throw e;
    }
    return j;
  }

  // Jira projects have their own issue types. Use the closest one to what the ticket asks for.
  function pickType(types, wanted) {
    const names = types.filter(t => !t.subtask && t.name !== 'Epic');
    const find = n => names.find(t => t.name.toLowerCase() === n.toLowerCase());
    const order = wanted === 'Improvement' ? ['Improvement', 'Story', 'Task'] : ['Bug', 'Task'];
    return order.map(find).find(Boolean) || names[0];
  }

  return {
    site: url.replace(/^https?:\/\//, ''),
    browse: key => `${url}/browse/${encodeURIComponent(key)}`,

    async project(key) {
      try { return await call('GET', `/rest/api/3/project/${encodeURIComponent(key)}`); }
      catch (e) { if (e.status === 404) e.message = `There is no Jira project "${key}", or the Jira account cannot see it.`; throw e; }
    },
    async issueTypes(key) {
      const j = await call('GET', `/rest/api/3/issue/createmeta/${encodeURIComponent(key)}/issuetypes?maxResults=50`);
      return j.issueTypes || j.values || [];
    },
    pickType,

    // Make one issue. If the project's screen has no priority or labels field, try again without them.
    async create(fields) {
      try { return await call('POST', '/rest/api/3/issue', { fields }); }
      catch (e) {
        const drop = (e.fields || []).filter(f => f === 'priority' || f === 'labels');
        if (e.status !== 400 || !drop.length) throw e;
        const f2 = { ...fields }; drop.forEach(f => delete f2[f]);
        return call('POST', '/rest/api/3/issue', { fields: f2 });
      }
    },

    // A screenshot saved in ReleaseReady is a data: URL. Jira wants a file upload.
    async attach(issueKey, name, dataUrl) {
      const m = /^data:([^;,]+);base64,(.*)$/.exec(dataUrl || ''); if (!m) return false;
      const bin = typeof Buffer !== 'undefined' ? Buffer.from(m[2], 'base64') : Uint8Array.from(atob(m[2]), c => c.charCodeAt(0));
      const fd = new FormData(); fd.append('file', new Blob([bin], { type: m[1] }), name);
      await call('POST', `/rest/api/3/issue/${encodeURIComponent(issueKey)}/attachments`, fd, { 'X-Atlassian-Token': 'no-check' });
      return true;
    },

    // Issues of a project (newest changes first), for the duplicate check. Not Done ones unless includeDone.
    async search(project, includeDone, max = 200) {
      const jql = `project = "${project.replace(/"/g, '')}"${includeDone ? '' : ' AND statusCategory != Done'} ORDER BY updated DESC`;
      const out = []; let token = null;
      for (;;) {
        const j = await call('POST', '/rest/api/3/search/jql', { jql, maxResults: Math.min(100, max - out.length), fields: ['summary', 'issuetype', 'priority', 'status', 'description', 'labels', 'parent', 'components', 'updated'], ...(token ? { nextPageToken: token } : {}) });
        out.push(...(j.issues || []));
        token = j.nextPageToken;
        if (!token || j.isLast || out.length >= max || !(j.issues || []).length) break;
      }
      return out.slice(0, max).map(is => {
        const f = is.fields || {}, cat = ((f.status || {}).statusCategory || {}).key, text = adfText(f.description).trim();
        const rr = /Created from ReleaseReady \(UAT\), test cycle "([^"]*)", ticket ([A-Z][A-Z0-9_]*-\d+)\./.exec(text);
        return {
          key: is.key, url: `${url}/browse/${encodeURIComponent(is.key)}`,
          summary: f.summary || '', type: (f.issuetype || {}).name || '', priority: (f.priority || {}).name || '',
          status: cat === 'done' ? 'Done' : cat === 'indeterminate' ? 'In progress' : 'To do', statusName: (f.status || {}).name || '',
          description: text.replace(/\n*Created from ReleaseReady \(UAT\)[^\n]*$/, '').slice(0, 4000),
          labels: f.labels || [], epic: (f.parent && f.parent.fields && f.parent.fields.summary) || ((f.components || [])[0] || {}).name || '',
          updated: f.updated || '', fromRR: rr ? { cycleName: rr[1], key: rr[2] } : null
        };
      });
    },

    // Status of each issue, as ReleaseReady's three statuses
    async statuses(keys) {
      const out = {};
      for (let i = 0; i < keys.length; i += 50) {
        const part = keys.slice(i, i + 50);
        const j = await call('POST', '/rest/api/3/search/jql', { jql: `key in (${part.map(k => `"${k.replace(/"/g, '')}"`).join(',')})`, fields: ['status'], maxResults: 100 });
        (j.issues || []).forEach(is => {
          const cat = ((is.fields && is.fields.status && is.fields.status.statusCategory) || {}).key;
          out[is.key] = { status: cat === 'done' ? 'Done' : cat === 'indeterminate' ? 'In progress' : 'To do', name: ((is.fields || {}).status || {}).name || '' };
        });
      }
      return out;
    }
  };
}

/* ---------- The issue description, in Atlassian Document Format ---------- */
// Jira's description back to plain text (for the duplicate check)
function adfText(n) {
  if (!n) return '';
  if (typeof n === 'string') return n;
  if (n.type === 'text') return n.text || '';
  if (n.type === 'hardBreak') return '\n';
  const inner = (n.content || []).map(adfText).join('');
  return ['paragraph', 'heading', 'listItem', 'codeBlock', 'blockquote', 'rule'].includes(n.type) ? inner + '\n' : inner;
}

const textNode = t => ({ type: 'text', text: t });
function para(t) {   // keeps line breaks
  const lines = String(t || '').split('\n'), content = [];
  lines.forEach((l, i) => { if (i) content.push({ type: 'hardBreak' }); if (l) content.push(textNode(l)); });
  return { type: 'paragraph', content };
}
const heading = t => ({ type: 'heading', attrs: { level: 3 }, content: [textNode(t)] });
const bullets = items => ({ type: 'bulletList', content: items.map(t => ({ type: 'listItem', content: [para(t)] })) });

function describe(t, cycleName) {
  const d = t.details || {}, idea = d.kind === 'idea', out = [];
  const add = (h, v) => { if (String(v || '').trim()) out.push(heading(h), para(v)); };
  if (String(d.description || '').trim()) out.push(para(d.description));
  add(idea ? 'Where to see it' : 'Steps to reproduce', d.steps);
  add(idea ? 'How it works today' : 'Expected result', idea ? d.actual : d.expected);
  add(idea ? 'Suggested change' : 'Actual result', idea ? d.expected : d.actual);
  add('Environment', d.env);
  add('Why this priority', d.why);
  if (d.gaps && d.gaps.length) out.push(heading('Not clear yet'), bullets(d.gaps));
  const ev = t.evidence || [];
  if (ev.length) out.push(heading('What the UAT testers said (their own words)'), bullets(ev.map(e => `${e.tester}, step ${e.step}: "${e.text}"`)));
  out.push({ type: 'rule' }, para(`Created from ReleaseReady (UAT), test cycle "${cycleName || ''}", ticket ${t.key}.`));
  return { type: 'doc', version: 1, content: out };
}

// Jira labels cannot have spaces
const labelsOf = d => [...new Set(String((d && d.labels) || '').split(',').map(s => s.trim().replace(/\s+/g, '-')).filter(Boolean).concat(['uat', 'releaseready']))].slice(0, 20);

function issueFields(t, { project, typeId, cycleName }) {
  const d = t.details || {};
  return {
    project: { key: project },
    summary: String(t.summary || 'UAT report').slice(0, 250),
    issuetype: { id: typeId },
    description: describe(t, cycleName),
    labels: labelsOf(d),
    ...(PRIORITIES.includes(t.priority) ? { priority: { name: t.priority } } : {})
  };
}

const okProject = k => typeof k === 'string' && /^[A-Z][A-Z0-9_]{1,19}$/.test(k);

module.exports = { jiraClient, issueFields, describe, okProject, adfText };
