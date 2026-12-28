// The AI functions (any logged-in person): comment check, duplicate check, ticket drafts.
// HTTP status for each kind of AI error
const aiStatus = e => ({ ai_off: 503, ai_auth: 503, rate_limited: 429, invalid_json: 502, refused: 422, empty_completion: 502, busy: 503, timeout: 504 }[e.code] || 502);

module.exports = ctx => {
  const { ai, send, readBody, bad, limited, checkPrompt, dupPrompt, draftPrompt } = ctx;
  return async function (route, req, res, url, me) {
  if (route === 'POST /api/check-comment' || route === 'POST /api/dup-check' || route === 'POST /api/draft-ticket') {
    if (!me.open && limited('ai:' + me.user.id, 120, 60 * 60 * 1000)) return bad(res, 'rate_limited', 'Too many AI requests this hour. Please wait a little.', 429);
    const kind = { '/api/check-comment': ['check', checkPrompt, 200], '/api/dup-check': ['draft', dupPrompt, 300], '/api/draft-ticket': ['draft', draftPrompt, 500] }[url.pathname];
    const b = await readBody(req, kind[2] * 1024);
    const ctl = new AbortController();
    res.on('close', () => { if (!res.writableEnded) ctl.abort(); });   // the browser left: stop asking Gemini (not req 'close', which fires as soon as the body is read)
    try { return send(res, 200, await ai.askJSON(kind[1](b), kind[0], ctl.signal)); }
    catch (e) { return send(res, aiStatus(e), { code: e.name === 'AbortError' ? 'cancelled' : (e.code || 'upstream_error'), message: e.message }); }
  }
    return false;
  };
};
