/* ReleaseReady · main.js
   Start: read the server settings, handle links from emails, then log in or open the home screen. */
'use strict';

async function boot() {
  S.boot = 'loading'; render();
  try { CFG = await api('/api/config'); } catch (e) { S.boot = 'error'; S.bootErr = e.message; render(); return; }
  if (CFG.auth) {
    // Links in Supabase emails come back here with the session (or an error) after the #
    const h = new URLSearchParams(location.hash.slice(1));
    if (h.get('access_token') || h.get('error_description')) {
      history.replaceState(null, '', location.pathname + location.search);
      if (h.get('error_description')) { saveSes(null); S.boot = 'auth'; S.auth = { mode: 'login', err: `${h.get('error_description')}. Ask for a new link.` }; render(); return; }
      saveSes({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_at: +h.get('expires_at') || Math.floor(Date.now() / 1000) + (+h.get('expires_in') || 3600) });
      const type = h.get('type');
      if (type === 'recovery' || type === 'invite') { S.boot = 'auth'; S.auth = { mode: 'setpw', kind: type }; render(); return; }
    }
    if (!SES) { S.boot = 'auth'; S.auth = S.auth || { mode: 'login' }; render(); return; }
  }
  await afterLogin();
}
boot();
