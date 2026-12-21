/**
 * Rpyp — Cloudflare Worker
 *
 * Serves the static app and proxies every AI request to Google Gemini.
 * The API key lives only in the Worker secret GEMINI_API_KEY and is never
 * sent to the browser, never written to storage and never returned.
 *
 * Bindings
 *   GEMINI_API_KEY  (secret)   required for AI features
 *   GEMINI_MODEL    (var)      optional, defaults to gemini-3.8-flash
 *   ASSETS          (assets)   the static site
 */

const DEFAULT_MODEL = 'gemini-3.8-flash';
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const MAX_BODY_BYTES = 4 * 1024 * 1024; // 4 MB — a question with images
const ALLOWED_MODES = ['analysis', 'question', 'compare', 'trend'];

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type'
};

function json(obj, status = 200) {
  const h = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
  Object.assign(h, CORS);
  return new Response(JSON.stringify(obj), { status, headers: h });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/ai/health') {
      return json({
        ok: true,
        ai: !!env.GEMINI_API_KEY,
        model: env.GEMINI_MODEL || DEFAULT_MODEL
      });
    }
    if (url.pathname === '/api/ai') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      return handleAI(request, env, ctx);
    }
    return env.ASSETS.fetch(request);
  }
};

/* ---------------- prompt construction ---------------- */

const RULES = `Rules you must follow:
- Use ONLY the numbers and facts in the data below. Never invent scores, ranks, questions, answers or statistics.
- Never change or question the official answer key. The scoring is already final.
- If the data is not enough to support a claim, say plainly that it cannot be concluded.
- Write plain text. No markdown tables, no emoji. Short sentences.`;

function attemptDigest(a) {
  const r = a.result || {};
  const subs = Object.keys(r.subjects || {}).map(k => {
    const s = r.subjects[k];
    return {
      subject: s.name, score: s.score, max: s.max, correct: s.correct, incorrect: s.incorrect,
      unattempted: s.unattempted, attempted: s.attempted, accuracy: +(+s.accuracy).toFixed(1),
      time_seconds: Math.round((s.timeMs || 0) / 1000)
    };
  });
  return {
    paper: a.paperIdentity,
    total: {
      score: r.score, max: r.maxMarks, correct: r.correct, incorrect: r.incorrect,
      unattempted: r.unattempted, attempted: r.attempted,
      accuracy: +(+r.accuracy).toFixed(1),
      attempt_percent: r.attemptPercent ? +r.attemptPercent.toFixed(1) : null,
      time_seconds: Math.round((r.timeSpentMs || 0) / 1000)
    },
    subjects: subs,
    questions: (a.questions || []).slice(0, 120)
  };
}

function buildParts(mode, data) {
  if (mode === 'analysis') {
    return [{
      text: `You are an exam-performance analyst for JEE Main (India). A student has just finished one real past paper.\n${RULES}\n\nReturn exactly these sections, in plain text:\n1. What the numbers say (2-3 sentences)\n2. Subject-wise read (one line per subject)\n3. Weaknesses (specific, tied to the numbers)\n4. Strategy for the next attempt (3-5 concrete points)\n5. What this data cannot tell you\n\nKeep it under 260 words.\n\nATTEMPT DATA:\n${JSON.stringify(data, null, 1)}`
    }];
  }
  if (mode === 'compare') {
    return [{
      text: `You are an exam-performance analyst for JEE Main (India). The student has attempted the same paper more than once.\n${RULES}\n\nCompare the attempts: what improved, what got worse, what looks like a stable habit. End with two concrete things to change. Under 220 words.\n\nATTEMPTS:\n${JSON.stringify(data, null, 1)}`
    }];
  }
  if (mode === 'trend') {
    return [{
      text: `You are an exam-performance analyst for JEE Main (India). Below are all the student's attempts, newest first.\n${RULES}\n\nDescribe the trend across attempts: direction of scores, which subject moves most, consistency, and the single biggest lever for the next paper. Under 220 words.\n\nATTEMPTS:\n${JSON.stringify(data, null, 1)}`
    }];
  }
  // mode === 'question'
  const parts = [{
    text: `You are a JEE Main teacher. The images below show one question from a real JEE Main paper and its options. The official correct option is (${data.answer}).\n${RULES}\n\nExplain, in under 160 words: why (${data.answer}) is correct, and what is wrong with the other options. Do not change the answer. Plain text, no markdown.\n\nQuestion number: ${data.n}. Subject: ${data.subject}.`
  }];
  (data.images || []).forEach(im => {
    if (im && im.data) parts.push({ inline_data: { mime_type: im.mime || 'image/png', data: im.data } });
  });
  return parts;
}

/* ---------------- handler ---------------- */

async function handleAI(request, env, ctx) {
  if (!env.GEMINI_API_KEY) {
    return json({
      error: 'ai_not_configured',
      message: 'The Gemini API key is not set on the server. Add GEMINI_API_KEY as a Worker secret, then reload.'
    }, 503);
  }

  const len = +(request.headers.get('content-length') || 0);
  if (len > MAX_BODY_BYTES) return json({ error: 'payload_too_large' }, 413);

  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'bad_json' }, 400); }

  const mode = body && body.mode;
  if (ALLOWED_MODES.indexOf(mode) < 0) return json({ error: 'bad_mode' }, 400);
  if (!body.data || typeof body.data !== 'object') return json({ error: 'bad_data' }, 400);

  const parts = buildParts(mode, body.data);
  const model = env.GEMINI_MODEL || DEFAULT_MODEL;

  const payload = {
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.35, maxOutputTokens: 1024 }
  };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  let res;
  try {
    res = await fetch(`${GEMINI_BASE}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY
      },
      body: JSON.stringify(payload),
      signal: ctrl.signal
    });
  } catch (e) {
    clearTimeout(timer);
    return json({ error: 'upstream_unreachable', message: 'Could not reach Gemini.' }, 502);
  }
  clearTimeout(timer);

  const raw = await res.text();
  if (!res.ok) {
    let msg = raw;
    try { const j = JSON.parse(raw); msg = (j.error && (j.error.message || j.error.status)) || raw; } catch (e) { }
    return json({ error: 'gemini_error', status: res.status, message: String(msg).slice(0, 400) }, res.status === 429 ? 429 : 502);
  }

  let text = '';
  try {
    const j = JSON.parse(raw);
    const cands = j.candidates || [];
    if (cands[0] && cands[0].content && cands[0].content.parts) {
      text = cands[0].content.parts.map(p => p.text || '').join('').trim();
    }
    if (!text && j.promptFeedback && j.promptFeedback.blockReason) {
      return json({ error: 'blocked', message: 'The model declined this request (' + j.promptFeedback.blockReason + ').' }, 200);
    }
  } catch (e) {
    return json({ error: 'bad_upstream_response' }, 502);
  }

  return json({ text, model });
}
