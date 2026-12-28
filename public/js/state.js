/* ReleaseReady · state.js
   The working state of the open test cycle (S), the list of test cycles (CY), and small readers of the state. */
'use strict';

let CFG = { ai: 'none', db: 'local', auth: false };
let ME = null;   // the person who is logged in: { id, email, demo }
let CY = { list: [], cur: null, me: null, notes: [], openG: {} };   // every test cycle, the open one, the tester who is logged in, and their notifications
const curCycle = () => CY.list.find(c => c.id === CY.cur) || null;
const cycleDone = () => S.boot === 'ready' && (curCycle() || {}).status === 'completed';
let S;
function freshState() {
  return {
    boot: 'loading', setup: { n: 3, names: ['', '', ''], app: '', cname: '', err: '' },
    // saved
    appName: '', testers: [], script: [], res: {}, notes: [], completed: {}, groups: {},
    sel: {}, mem: {}, known: {}, knownT: {}, idea: {}, checked: {}, sent: {}, fix: {},
    drafts: {}, ptk: {}, tickets: [], nextKey: 1, seq: 0, npos: 0, sumSent: {}, appr: {}, chats: {}, ended: null,
    // view only
    role: 'manager', me: null, ttab: 'script', sec: 1, mtester: null, focus: null, openTh: {}, ui: {}, ux: {},
    ai: {}, aiOff: false, drafting: {}, pending: {}, open: null, openTicket: null, hideGuide: {}, openStep: null,
    confirmReset: false, saveState: 'saved', renderLater: false, confirm: null, openChat: {}, focusInput: null, panel: null, panelDraft: {}, panelImg: {}, zoom: null, ue: {}, confirmEnd: false, f3: 'all', hide3: {}, htab: null, inboxOpen: false
  };
}
S = freshState();
const testers = () => S.testers.map(t => t.name);
const step = s => S.script.find(x => x.step === s) || { step: s, scen: 'Removed step', screen: '', act: 'Removed step', exp: '', who: [] };
const assigned = t => S.script.filter(s => s.who.includes(t));
const isDone = (t, s) => !!(S.res[t + '|' + s] && S.res[t + '|' + s].saved);
const appName = () => S.appName || 'the app being tested';
const epics = () => [...new Set(S.script.map(s => s.scen)), 'UX improvements'];
