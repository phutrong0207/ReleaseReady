/* ReleaseReady · util.js
   Small helpers used everywhere: escaping text for HTML, times and dates, ids, sorting Jira keys. */
'use strict';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wc = t => (t || '').trim().split(/\s+/).filter(Boolean).length;
const nowTime = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const stamp = () => new Date().toISOString();
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const ENV = (() => {
  const ua = navigator.userAgent; let b = 'Browser', m;
  if ((m = ua.match(/Edg\/(\d+)/))) b = 'Edge ' + m[1];
  else if ((m = ua.match(/OPR\/(\d+)/))) b = 'Opera ' + m[1];
  else if ((m = ua.match(/Firefox\/(\d+)/))) b = 'Firefox ' + m[1];
  else if ((m = ua.match(/Chrome\/(\d+)/))) b = 'Chrome ' + m[1];
  else if ((m = ua.match(/Version\/(\d+).*Safari/))) b = 'Safari ' + m[1];
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown OS';
  return b + ' · ' + os;
})();
const fmtDate = at => at && /T/.test(at) ? fmtDay(at) : '';
const fmtTime = at => { if (!at || !/T/.test(at)) return at || ''; const d = new Date(at); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const fmtDay = at => { if (!at || !/T/.test(at)) return ''; return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
const agoText = iso => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString(); };
const plural = (n, w, ws) => `${n} ${n === 1 ? w : (ws || w + 's')}`;
const normSum = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Tickets imported from Jira remember their space. When the test cycle uses another Jira space, tickets imported from the old one are
// hidden and left out of the duplicate check (unless a comment is already linked to one). Tickets made here are always in use.
// Jira keys in a fixed order: by space, then by number (RU-2 before RU-10). Without this, imported tickets, which have no
// position of their own, came back from the database in a different order after every save.
function keyCmp(a, b) {
  const [, pa = '', na = '0'] = /^(.*?)-?(\d*)$/.exec(String(a)) || [], [, pb = '', nb = '0'] = /^(.*?)-?(\d*)$/.exec(String(b)) || [];
  return pa.localeCompare(pb) || (+na || 0) - (+nb || 0);
}
