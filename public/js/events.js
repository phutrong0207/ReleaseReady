/* ReleaseReady · events.js
   Listening to the page: clicks, typing, keys and form changes call the actions. */
'use strict';

document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-a]'); if (!el || ['SELECT', 'TEXTAREA', 'INPUT'].includes(el.tagName)) return;
  const f = A[el.dataset.a]; if (!f) return;
  if (cycleDone() && !VIEW_OK.has(el.dataset.a)) { readOnlyNote(); return; }
  const ap = APPROVES[el.dataset.a];
  if (ap && ap(el.dataset)) {
    const ids = thinIds(el.dataset.a, el.dataset);
    if (ids.length && !el.dataset.sure) { S.confirm = { a: el.dataset.a, data: { ...el.dataset }, ids }; render(); return; }
    S.confirm = null;
  }
  const r = await f(el); if (r !== 'keep') render();
});
document.addEventListener('keydown', ev => {
  const el = ev.target;
  if (ev.key === 'Escape' && S.zoom) { S.zoom = null; render(); return; }
  if (ev.key === 'Escape' && S.access) { S.access = null; render(); return; }
  if (ev.key === 'Enter' && !ev.shiftKey && el.id === 'pn-input') { ev.preventDefault(); panelSend(); render(); return; }
});
document.addEventListener('submit', ev => { if (ev.target.dataset && ev.target.dataset.form === 'auth') { ev.preventDefault(); authSubmit(); } });
document.addEventListener('focusout', () => { if (S.renderLater) setTimeout(() => { if (!typing()) { S.renderLater = false; render(); } }, 50); });
document.addEventListener('change', async ev => {
  const el = ev.target, a = el.dataset.a;
  if (cycleDone() && ['tStatus', 'sel', 'shotFile', 'pimg', 'edit', 'jiraFile'].includes(a)) { readOnlyNote(); render(); return; }
  if (a === 'sel') { S.sel[el.dataset.k] = el.checked; (S.selTouched = S.selTouched || {})[el.dataset.k] = true; render(); }
  if (a === 'suN') { const n = Math.max(1, Math.min(20, parseInt(el.value, 10) || 1)); S.setup.n = n; S.setup.names = Array.from({ length: n }, (_, i) => S.setup.names[i] || ''); render(); }
  if (a === 'pimg' && el.files && el.files[0]) { const k = el.dataset.k; try { S.panelImg[k] = await resizeImage(el.files[0], 900, 0.7); S.focusInput = 'pn-input'; } catch (e) { toast('That file could not be read as a picture.'); } render(); }
  if (a === 'shotFile' && el.files && el.files[0]) { try { S.ui[el.dataset.k].shot = await resizeImage(el.files[0]); } catch (e) { toast('That file could not be read as an image.'); } render(); }
  if (a === 'tStatus') { const t = S.tickets.find(t => t.key === el.dataset.v); if (!t) return; const who = setTicketStatus(t, el.value); if (who.length) toast(t.key + ' is ' + el.value.toLowerCase() + '. ' + who.join(', ') + ' told'); render(); }
  if (a === 'jiraProj') { S.jiraProject = el.value.trim().toUpperCase(); jiraAuto = 0; S.jiraSync = null; schedulePersist(); }
  if (a === 'jiraDone') { S.jiraDone = el.checked; jiraAuto = 0; schedulePersist(); render(); }
  if (a === 'jiraFile' && el.files && el.files[0]) { try { const r = jiraImport(await el.files[0].text()); if (r.err) toast(r.err); else { toast(`${r.added} Jira ticket${r.added !== 1 ? 's' : ''} imported${r.updated ? `, ${r.updated} updated` : ''}`); schedulePersist(); } } catch (e) { toast('That file could not be read.'); } el.value = ''; render(); }
  if (a === 'edit' && el.tagName === 'SELECT') { S.drafts[S.open][el.dataset.k] = el.value; renderCheck(); schedulePersist(); }
});
document.addEventListener('input', ev => {
  const el = ev.target, a = el.dataset.a;
  if (a === 'cmt') { const k = el.dataset.k, f = el.dataset.f, u = f === 'p' ? S.ui[k] : f === 'e' ? S.ue[k] : S.ux[k]; if (!u) return; u.text = el.value;
    const h = document.getElementById(`h-${f}-${k}`); if (h) { h.innerHTML = helperHTML(f, k); h.classList.toggle('need', !canSave(f, k)); const b = document.getElementById(`sv-${f}-${k}`); if (b) b.outerHTML = saveBtn(f, k); } }
  if (a === 'edit') { S.drafts[S.open][el.dataset.k] = el.value; renderCheck(); schedulePersist(); }
  if (a === 'pdraft') S.panelDraft[el.dataset.k] = el.value;
  if (a === 'suApp') S.setup.app = el.value;
  if (a === 'suCname') S.setup.cname = el.value;
  if (a === 'suName') S.setup.names[+el.dataset.i] = el.value;
  if (a === 'acRole' && S.access) { S.access.role = el.value; S.access.email = (document.getElementById('ac-email') || {}).value || ''; const n = document.getElementById('ac-name'); if (n) S.access.name = n.value; render(); }
});
