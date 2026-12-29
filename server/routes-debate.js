import crypto from 'node:crypto';
import multer from 'multer';
import { all, get, run, now, logActivity, getSetting } from './db.js';
import { authMiddleware } from './auth.js';
import { aiEnabled, getAIConfig, callAI, aiJSON, transcribeAudio, AIUnavailableError, cleanProse } from './ai.js';
import { analyzeArgumentLocal, scoreDebateLocal, clamp, SCORE_CATEGORIES } from './analysis.js';
import { generateLocal, RESPONSE_MODES, PRACTICE_OPPONENTS, OPPONENT_BY_ID, localOpening, localOpponentReply, opponentSide, liveAnalyzeLocal } from './generation.js';
import { DEFAULT_FEATURES } from './seed.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 30 * 1024 * 1024 } });

function flags() { return { ...DEFAULT_FEATURES, ...(getSetting('feature_flags', {}) || {}) }; }
function safeParse(s, fallback = {}) { try { return JSON.parse(s); } catch { return fallback; } }
const str = (v, max = 2000) => String(v ?? '').trim().slice(0, max);

function mergeAIAnalysis(local, data, engine) {
  const ai = data || {};
  const out = JSON.parse(JSON.stringify(local));
  out.engine = engine; out.aiEnhanced = true;
  if (ai.structure) {
    if (Array.isArray(ai.structure.premises) && ai.structure.premises.length) {
      const old = out.structure.premises;
      out.structure.premises = ai.structure.premises.slice(0, 8).map((p, i) => {
        const text = typeof p === 'string' ? p : str(p.text, 500);
        const base = old.find((o) => o.text === text) || {};
        return { id: `P${i + 1}`, text, hasEvidence: base.hasEvidence ?? /\d|study|data|source|because|report|survey|record/i.test(text), supported: typeof p === 'object' && p.supported !== undefined ? Boolean(p.supported) : (base.supported ?? false), supportNote: (typeof p === 'object' && p.supportNote) || base.supportNote || 'No evidence or source is cited.' };
      });
      out.unsupportedAssertions = out.structure.premises.filter((p) => !p.supported).map((p) => ({ premise: p.id, text: p.text, issue: 'This premise is asserted without adequate cited support.', fix: `Ask what evidence supports ${p.id}.` }));
    }
    if (ai.structure.conclusion) out.structure.conclusion = str(ai.structure.conclusion, 600);
  }
  for (const key of ['validity', 'soundness']) {
    if (ai[key] && typeof ai[key] === 'object') {
      const verdict = ['valid', 'invalid', 'undetermined', 'sound', 'unsound', 'sound'].includes(String(ai[key].verdict || '').toLowerCase()) ? String(ai[key].verdict).toLowerCase() : out[key].verdict;
      out[key] = { verdict, label: str(ai[key].label || out[key].label, 180), explanation: str(ai[key].explanation || out[key].explanation, 700) };
    }
  }
  const mergeList = (key, aiVal, mapper, limit = 6) => {
    if (!Array.isArray(aiVal) || !aiVal.length) return;
    const existing = out[key] || [];
    const seen = new Set(existing.map((x) => JSON.stringify(x).slice(0, 80)));
    for (const raw of aiVal.slice(0, limit)) {
      const item = mapper(raw);
      if (!item || !item._key) continue;
      if (seen.has(item._key)) continue;
      seen.add(item._key); delete item._key;
      existing.push({ ...item, source: 'ai' });
    }
    out[key] = existing.slice(0, limit + 3);
  };
  mergeList('fallacies', ai.fallacies, (f) => typeof f === 'string' ? { _key: f.toLowerCase(), name: f, category: 'General', evidence: '', why: 'Flagged by AI review.', counter: 'Ask for the premise or inference to be clarified.', location: { line: 0, excerpt: '' } } : { _key: str(f.name, 80).toLowerCase(), name: str(f.name, 80), category: str(f.category || 'General', 50), evidence: str(f.evidence, 300), why: str(f.why, 400), counter: str(f.counter, 400), location: { line: 0, excerpt: str(f.evidence, 120) } });
  mergeList('hiddenAssumptions', ai.hiddenAssumptions, (h) => typeof h === 'string' ? { _key: h.toLowerCase(), assumption: h, why: 'Unstated premise identified by AI review.', challenge: 'Is this assumption true?' } : { _key: str(h.assumption, 300).toLowerCase(), assumption: str(h.assumption, 300), why: str(h.why, 400), challenge: str(h.challenge, 400) }, 8);
  mergeList('contradictions', ai.contradictions, (c) => typeof c === 'string' ? { _key: c.toLowerCase(), statements: [c], issue: c, fix: 'Resolve the inconsistency.' } : { _key: str(c.issue, 200).toLowerCase(), statements: Array.isArray(c.statements) ? c.statements.map((s) => str(s, 200)) : [], issue: str(c.issue, 400), fix: str(c.fix, 400) }, 5);
  mergeList('ambiguities', ai.ambiguities, (a) => typeof a === 'string' ? { _key: a.toLowerCase(), term: a, issue: 'Term may be ambiguous.', question: `What exactly do you mean by "${a}"?`, senses: [] } : { _key: str(a.term, 80).toLowerCase(), term: str(a.term, 80), issue: str(a.issue, 300), question: str(a.question, 300), senses: [] }, 6);
  mergeList('burdenViolations', ai.burdenViolations, (b) => typeof b === 'string' ? { _key: b.toLowerCase(), quote: b, issue: 'Possible burden shifting.', fix: 'Return the burden to the claimant.' } : { _key: (str(b.quote, 120) + str(b.issue, 80)).toLowerCase(), quote: str(b.quote, 240), issue: str(b.issue, 300), fix: str(b.fix, 300) }, 5);
  if (ai.dna && typeof ai.dna === 'object') {
    if (ai.dna.structureType) out.dna.structureType = str(ai.dna.structureType, 120);
    if (Array.isArray(ai.dna.warrants) && ai.dna.warrants.length) out.dna.warrants = ai.dna.warrants.slice(0, 6).map((w) => str(w, 300));
    const w = Array.isArray(ai.dna.weaknesses) ? ai.dna.weaknesses.map((x) => str(x, 240)).filter(Boolean) : (Array.isArray(out.dna.weaknesses) ? out.dna.weaknesses : []);
    out.dna.weaknesses = w.slice(0, 5);
    if (ai.dna.summary) out.dna.summary = str(ai.dna.summary, 500);
  }
  if (ai.strength && typeof ai.strength === 'object' && Number.isFinite(Number(ai.strength.score))) {
    const s = clamp(Number(ai.strength.score), 1, 99);
    out.strength.score = s; out.dna.strength = s; out.strength.grade = s >= 85 ? 'A' : s >= 75 ? 'B' : s >= 62 ? 'C' : s >= 48 ? 'D' : 'F';
    if (ai.strength.summary) out.strength.summary = str(ai.strength.summary, 400);
  }
  out.dna.evidence = out.structure.premises.filter((p) => p.supported).map((p) => ({ premise: p.id, text: p.text }));
  return out;
}

function mergeAIScore(local, data, engine) {
  const ai = data || {};
  const out = JSON.parse(JSON.stringify(local));
  out.engine = engine; out.aiEnhanced = true;
  const aiCats = ai.categories;
  if (aiCats) {
    const lookup = {};
    if (Array.isArray(aiCats)) for (const c of aiCats) { const hit = SCORE_CATEGORIES.find((x) => x.key === c.key || x.label.toLowerCase() === String(c.label || '').toLowerCase()); if (hit) lookup[hit.key] = c; }
    else if (typeof aiCats === 'object') for (const k of Object.keys(aiCats)) { const hit = SCORE_CATEGORIES.find((x) => x.key === k || x.label.toLowerCase() === k.toLowerCase().replace(/\s+/g, '')); if (hit) lookup[hit.key] = aiCats[k]; }
    for (const c of out.categories) {
      const got = lookup[c.key];
      if (got) {
        const sc = typeof got === 'number' ? got : Number(got.score);
        if (Number.isFinite(sc)) c.score = clamp(sc, 0, 100);
        if (got && typeof got === 'object' && got.reason) c.reason = str(got.reason, 400);
      }
    }
  }
  if (Number.isFinite(Number(ai.overall))) out.overall = clamp(Number(ai.overall), 0, 100);
  out.grade = out.overall >= 88 ? 'A' : out.overall >= 78 ? 'B' : out.overall >= 66 ? 'C' : out.overall >= 52 ? 'D' : 'F';
  if (ai.verdict) out.verdict = str(ai.verdict, 400);
  const normalizeItems = (arr, fallback) => {
    if (!Array.isArray(arr) || !arr.length) return fallback;
    return arr.slice(0, 4).map((x) => typeof x === 'string' ? { category: 'Judge note', score: 0, note: str(x, 300) } : { category: str(x.category || 'Judge note', 80), score: Number(x.score) || 0, note: str(x.note || x.reason || x.why || '', 320) });
  };
  out.strengths = normalizeItems(ai.strengths, out.strengths);
  out.weaknesses = normalizeItems(ai.weaknesses, out.weaknesses);
  if (Array.isArray(ai.recommendations) && ai.recommendations.length) {
    out.recommendations = ai.recommendations.slice(0, 5).map((x) => typeof x === 'string' ? { category: 'Priority fix', tip: str(x, 400) } : { category: str(x.category || 'Priority fix', 80), tip: str(x.tip || x.recommendation || '', 400) });
  }
  const sorted = [...out.categories].sort((a, b) => b.score - a.score);
  if (!ai.strengths?.length) out.strengths = sorted.filter((c) => c.score >= 62).slice(0, 3).map((c) => ({ category: c.label, score: c.score, note: c.reason }));
  if (!out.strengths.length) out.strengths = [{ category: sorted[0].label, score: sorted[0].score, note: sorted[0].reason }];
  const low = [...sorted].reverse().slice(0, 4);
  if (!out.recommendations?.length) out.recommendations = low.map((c) => ({ category: c.label, tip: 'Strengthen this area in your next round.' }));
  out.summary = `${out.verdict} Weighted overall score: ${out.overall}/100 (${out.grade}).`;
  return out;
}

export function registerDebateRoutes(app) {
  app.post('/api/transcribe', authMiddleware, (req, res) => {
    upload.single('audio')(req, res, async (err) => {
      if (err) return res.status(400).json({ error: err.message || 'Audio upload failed.' });
      try {
        if (!req.file?.buffer?.length) return res.status(400).json({ error: 'No audio file received.' });
        const out = await transcribeAudio({ buffer: req.file.buffer, filename: req.file.originalname || 'audio.wav', mimetype: req.file.mimetype || 'audio/wav', userId: req.user.id });
        res.json({ text: out.text || '', engine: out.engine, note: out.text ? '' : 'No speech was recognized in this audio chunk.' });
      } catch (e2) {
        if (e2 instanceof AIUnavailableError) return res.status(503).json({ error: e2.message });
        req.logError?.('transcribe', e2);
        res.status(500).json({ error: 'Transcription failed.' });
      }
    });
  });

  app.post('/api/debate/analyze', authMiddleware, async (req, res) => {
    try {
      const text = str(req.body?.text, 12000);
      const mode = ['full', 'premises', 'fallacies', 'dna', 'strength'].includes(req.body?.mode) ? req.body.mode : 'full';
      if (text.length < 15) return res.status(400).json({ error: 'Paste at least 15 characters of an argument to analyze.' });
      const local = analyzeArgumentLocal(text);
      local.mode = mode;
      let analysis = local, engine = 'local';
      if (aiEnabled() && mode === 'full' && req.body?.useAI !== false) {
        try {
          const cfg = getAIConfig();
          const system = `${cfg.prompts.analyzer}\nReturn ONLY valid JSON. Be fair, precise, and do not invent facts not implied by the text. If validity cannot be determined from the text, use "undetermined".`;
          const prompt = `Analyze this argument:\n"""${text}"""\n\nReturn JSON with this shape: {"structure":{"premises":[{"text":"...","supported":true}],"conclusion":"..."},"validity":{"verdict":"valid|invalid|undetermined","label":"...","explanation":"..."},"soundness":{"verdict":"sound|unsound|undetermined","label":"...","explanation":"..."},"hiddenAssumptions":[{"assumption":"...","why":"...","challenge":"..."}],"contradictions":[{"issue":"...","fix":"..."}],"fallacies":[{"name":"...","category":"...","evidence":"...","why":"...","counter":"..."}],"ambiguities":[{"term":"...","issue":"...","question":"..."}],"burdenViolations":[{"quote":"...","issue":"...","fix":"..."}],"dna":{"structureType":"...","warrants":["..."],"weaknesses":["..."],"summary":"..."},"strength":{"score":0,"summary":"..."}}`;
          const ai = await aiJSON({ task: 'analyze', system, prompt, userId: req.user.id, maxTokens: 1250, timeoutMs: 65000 });
          analysis = mergeAIAnalysis(local, ai.data, ai.engine);
          engine = ai.engine;
        } catch { engine = 'local'; }
      }
      const id = crypto.randomUUID();
      const title = str(req.body?.title, 80) || text.replace(/\s+/g, ' ').slice(0, 64) + (text.length > 64 ? '…' : '');
      run('INSERT INTO debates(id, user_id, kind, title, topic, input_text, result_json, score, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, req.user.id, 'analysis', title, str(req.body?.topic, 120), text, JSON.stringify(analysis), analysis.strength.score, now());
      logActivity(req.user.id, 'debate_analyzed', `${title} · ${analysis.strength.grade} (${analysis.strength.score})`);
      res.json({ id, analysis, engine, localEngine: 'local' });
    } catch (err) { req.logError?.('analyze', err); res.status(500).json({ error: 'Analysis failed.' }); }
  });

  app.post('/api/debate/generate', authMiddleware, async (req, res) => {
    try {
      const f = flags();
      if (f.responseGenerator === false) return res.status(403).json({ error: 'The Response Generator is turned off by the owner.' });
      const text = str(req.body?.text, 10000);
      const mode = RESPONSE_MODES.some((m) => m.id === req.body?.mode) ? req.body.mode : 'concise';
      const speedBlitz = Boolean(req.body?.speedBlitz);
      if (text.length < 10) return res.status(400).json({ error: 'Paste an argument or claim to rebut.' });
      const local = generateLocal({ text, mode, speedBlitz });
      let result = local, engine = 'local';
      if (aiEnabled() && req.body?.useAI !== false) {
        try {
          const cfg = getAIConfig();
          const modeInfo = RESPONSE_MODES.find((m) => m.id === mode);
          const system = `${cfg.prompts.generator}\nWrite for the selected format "${modeInfo?.label}". Cite only what the input gives. Separate claims clearly. Prefer plain, forceful, precise English.`;
          const prompt = `${speedBlitz ? 'SPEED BLITZ: give ultra-short, highly targeted lines only. Use at most 28 words per section and only 1-3 sections.' : 'Give a complete response.'}\nFormat: ${modeInfo?.label}.${mode === 'rebunk' ? ' The input is a rebuttal or opposing argument. Concede what is fair, then rebuild the strongest case.' : ''}\nInput:\n"""${text}"""\n\nLocal draft for reference:\n${local.sections.map((s) => `${s.title}: ${s.content}`).join('\n')}\n\nReturn ONLY JSON: {"title":"...","sections":[{"title":"...","content":"..."}]}`;
          const ai = await aiJSON({ task: 'generate', system, prompt, userId: req.user.id, maxTokens: speedBlitz ? 260 : 750, timeoutMs: 55000 });
          if (Array.isArray(ai.data.sections) && ai.data.sections.length) {
            result = { ...local, engine: ai.engine, title: str(ai.data.title, 100) || local.title, sections: ai.data.sections.slice(0, 12).map((s) => ({ title: str(s.title || 'Response', 100), content: str(s.content || s.text || '', 2500) })).filter((s) => s.content) };
            if (!result.sections.length) result = local;
            engine = ai.engine;
          }
        } catch { engine = 'local'; }
      }
      const id = crypto.randomUUID();
      const title = `${RESPONSE_MODES.find((m) => m.id === mode)?.label || 'Rebuttal'}${speedBlitz ? ' · Blitz' : ''}: ${text.replace(/\s+/g, ' ').slice(0, 42)}…`;
      run('INSERT INTO debates(id, user_id, kind, title, topic, input_text, result_json, score, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, req.user.id, 'generation', title, mode, text, JSON.stringify(result), null, now());
      logActivity(req.user.id, 'response_generated', `${mode}${speedBlitz ? ' · speed blitz' : ''}`);
      if (speedBlitz) logActivity(req.user.id, 'speed_blitz', mode);
      res.json({ id, result, engine });
    } catch (err) { req.logError?.('generate', err); res.status(500).json({ error: 'Response generation failed.' }); }
  });

  app.post('/api/debate/score', authMiddleware, async (req, res) => {
    try {
      const text = str(req.body?.text, 16000);
      const topic = str(req.body?.topic, 200);
      const opponentText = str(req.body?.opponentText, 8000);
      if (text.length < 25) return res.status(400).json({ error: 'Paste at least 25 characters of your debate case or speech.' });
      const local = scoreDebateLocal({ text, topic, opponentText });
      let result = local, engine = 'local';
      if (aiEnabled() && req.body?.useAI !== false) {
        try {
          const cfg = getAIConfig();
          const system = `${cfg.prompts.scoring}\nReturn ONLY valid JSON. Score each category 0-100 using the full range. Be specific and evidence-based.`;
          const prompt = `Topic: ${topic || '(not given)'}\nOpponent material:\n"""${opponentText || '(none supplied)'}"""\n\nDebater's speech to judge:\n"""${text}"""\n\nReturn JSON: {"overall":0,"verdict":"...","categories":{"logicalStructure":{"score":0,"reason":"..."},"validity":{"score":0,"reason":"..."},"premiseJustification":{"score":0,"reason":"..."},"evidence":{"score":0,"reason":"..."},"rebuttals":{"score":0,"reason":"..."},"consistency":{"score":0,"reason":"..."},"clarity":{"score":0,"reason":"..."},"responsiveness":{"score":0,"reason":"..."},"burdenManagement":{"score":0,"reason":"..."},"philosophicalDepth":{"score":0,"reason":"..."}},"strengths":[{"category":"...","score":0,"note":"..."}],"weaknesses":[{"category":"...","score":0,"note":"..."}],"recommendations":[{"category":"...","tip":"..."}]}`;
          const ai = await aiJSON({ task: 'score', system, prompt, userId: req.user.id, maxTokens: 1050, timeoutMs: 65000 });
          result = mergeAIScore(local, ai.data, ai.engine);
          engine = ai.engine;
        } catch { engine = 'local'; }
      }
      const id = crypto.randomUUID();
      const title = `Scorecard: ${(topic || text.replace(/\s+/g, ' ')).slice(0, 52)}`;
      run('INSERT INTO debates(id, user_id, kind, title, topic, input_text, result_json, score, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, req.user.id, 'scoring', title, topic, text, JSON.stringify(result), result.overall, now());
      logActivity(req.user.id, 'debate_scored', `${result.overall}/100 (${result.grade})`);
      res.json({ id, result, engine });
    } catch (err) { req.logError?.('score', err); res.status(500).json({ error: 'Scoring failed.' }); }
  });

  app.post('/api/live/analyze', authMiddleware, (req, res) => {
    try {
      if (flags().liveListener === false) return res.status(403).json({ error: 'Live Debate Listener is turned off by the owner.' });
      const text = str(req.body?.text, 2500);
      if (text.length < 6) return res.status(400).json({ error: 'Not enough text to analyze.' });
      const result = liveAnalyzeLocal(text);
      res.json({ result });
    } catch (err) { req.logError?.('live', err); res.status(500).json({ error: 'Live analysis failed.' }); }
  });

  app.get('/api/practice/opponents', authMiddleware, (req, res) => {
    if (flags().practiceArena === false) return res.status(403).json({ error: 'Practice Arena is turned off by the owner.' });
    res.json({ opponents: PRACTICE_OPPONENTS });
  });

  app.get('/api/practice/sessions', authMiddleware, (req, res) => {
    const rows = all('SELECT id, opponent, topic, side, difficulty, status, score_json, created_at, updated_at FROM practice_sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 15', req.user.id);
    res.json({ sessions: rows.map((r) => ({ id: r.id, opponent: r.opponent, topic: r.topic, side: r.side, difficulty: r.difficulty, status: r.status, score: safeParse(r.score_json, {}), createdAt: r.created_at, updatedAt: r.updated_at })) });
  });

  app.post('/api/practice/start', authMiddleware, async (req, res) => {
    try {
      if (flags().practiceArena === false) return res.status(403).json({ error: 'Practice Arena is turned off by the owner.' });
      const opponent = OPPONENT_BY_ID[req.body?.opponent];
      if (!opponent) return res.status(400).json({ error: 'Choose a valid practice opponent.' });
      const topic = str(req.body?.topic, 160);
      if (topic.length < 4) return res.status(400).json({ error: 'Enter a debate topic.' });
      const side = req.body?.side === 'Against' ? 'Against' : 'For';
      const difficulty = ['beginner', 'intermediate', 'advanced'].includes(req.body?.difficulty) ? req.body.difficulty : 'beginner';
      let opening = localOpening(opponent, topic, side, difficulty);
      let engine = 'local';
      if (aiEnabled()) {
        try {
          const cfg = getAIConfig();
          const system = `${cfg.prompts.opponent}\nOpponent: ${opponent.name} — ${opponent.title}. Style: ${opponent.description} You argue ${opponentSide(side)} the user's side on the topic. Difficulty: ${difficulty}. Stay firm but civil; never insult the user. Output only your spoken argument (2-4 sentences), with no stage directions or labels.`;
          const ai = await callAI({ task: 'practice_opening', system: system + ' Never insult the user or call them dishonest. No stage directions, no parentheses describing actions, no markdown.', prompt: `Topic: "${topic}". The user argues ${side}; you argue ${opponentSide(side)}. Open the debate with your first argument and one pointed question. Difficulty: ${difficulty}.`, userId: req.user.id, maxTokens: 230, timeoutMs: 40000, temperature: 0.6 });
          opening = cleanProse(ai.text) || opening; engine = ai.engine;
        } catch { engine = 'local'; }
      }
      const id = crypto.randomUUID();
      const rounds = [{ role: 'opponent', content: opening, engine, at: now() }];
      run('INSERT INTO practice_sessions(id, user_id, opponent, topic, side, difficulty, rounds_json, status, score_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, req.user.id, opponent.id, topic, side, difficulty, JSON.stringify(rounds), 'active', '{}', now(), now());
      logActivity(req.user.id, 'practice_started', `${opponent.name} · ${topic}`);
      res.status(201).json({ session: { id, opponent: opponent.id, topic, side, difficulty, rounds, status: 'active', score: null, createdAt: now() } });
    } catch (err) { req.logError?.('practice', err); res.status(500).json({ error: 'Could not start practice session.' }); }
  });

  app.post('/api/practice/:id/reply', authMiddleware, async (req, res) => {
    try {
      const s = get('SELECT * FROM practice_sessions WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
      if (!s) return res.status(404).json({ error: 'Practice session not found.' });
      if (s.status !== 'active') return res.status(400).json({ error: 'This practice session is already finished.' });
      const message = str(req.body?.message, 4000);
      if (message.length < 4) return res.status(400).json({ error: 'Write a reply before sending.' });
      const rounds = safeParse(s.rounds_json, []);
      rounds.push({ role: 'user', content: message, at: now() });
      logActivity(req.user.id, 'practice_round', OPPONENT_BY_ID[s.opponent]?.name || s.opponent);
      const userRounds = rounds.filter((r) => r.role === 'user').length;
      const opponent = OPPONENT_BY_ID[s.opponent] || PRACTICE_OPPONENTS[0];
      let reply = localOpponentReply(opponent, message, { topic: s.topic, round: userRounds, difficulty: s.difficulty }).content;
      let engine = 'local';
      if (aiEnabled()) {
        try {
          const cfg = getAIConfig();
          const system = `${cfg.prompts.opponent}\nOpponent: ${opponent.name} — ${opponent.title}. Style: ${opponent.description} The user argues ${s.side}; you argue ${opponentSide(s.side)}. Difficulty: ${s.difficulty}. Respond directly to the user's latest argument in 2-4 sentences. Use one precise objection and end with one hard question. Civil, sharp, in character. Attack arguments, never the person: do not use insults such as stupid, dishonest, or simplistic. No stage directions, no parentheses describing actions, no markdown. Output only your spoken reply.`;
          const history = rounds.slice(0, -1).slice(-8).map((r) => ({ role: r.role === 'assistant' || r.role === 'opponent' ? 'assistant' : 'user', content: r.content }));
          const ai = await callAI({ task: 'practice_reply', system, prompt: `Topic: "${s.topic}". Round ${userRounds}. User's latest argument:\n"""${message}"""\n\nReply as ${opponent.name} with one precise objection and one question.`, history, userId: req.user.id, maxTokens: 260, timeoutMs: 45000, temperature: 0.6 });
          reply = cleanProse(ai.text) || reply; engine = ai.engine;
        } catch { engine = 'local'; }
      }
      rounds.push({ role: 'opponent', content: reply, engine, at: now() });
      run('UPDATE practice_sessions SET rounds_json = ?, updated_at = ? WHERE id = ?', JSON.stringify(rounds), now(), s.id);
      res.json({ reply: { role: 'opponent', content: reply, engine, at: now() }, rounds, engine });
    } catch (err) { req.logError?.('practice', err); res.status(500).json({ error: 'Opponent could not reply.' }); }
  });

  app.post('/api/practice/:id/finish', authMiddleware, async (req, res) => {
    try {
      const s = get('SELECT * FROM practice_sessions WHERE id = ? AND user_id = ?', req.params.id, req.user.id);
      if (!s) return res.status(404).json({ error: 'Practice session not found.' });
      if (s.status === 'completed') return res.json({ session: { ...s, rounds: safeParse(s.rounds_json, []), score: safeParse(s.score_json, {}) }, score: safeParse(s.score_json, {}) });
      const rounds = safeParse(s.rounds_json, []);
      const userText = rounds.filter((r) => r.role === 'user').map((r) => r.content).join('\n');
      if (userText.trim().length < 20) return res.status(400).json({ error: 'Send at least one substantial reply before judging.' });
      const opponentText = rounds.filter((r) => r.role === 'opponent').map((r) => r.content).join('\n');
      const local = scoreDebateLocal({ text: userText, topic: s.topic, opponentText });
      let score = local, engine = 'local';
      if (aiEnabled()) {
        try {
          const cfg = getAIConfig();
          const system = `${cfg.prompts.scoring}\nReturn ONLY valid JSON. Judge with full 0-100 range.`;
          const prompt = `Topic: "${s.topic}". Opponent (${OPPONENT_BY_ID[s.opponent]?.name || s.opponent}) arguments:\n${opponentText}\n\nUser's (${s.side}) replies to judge:\n${userText}\n\nReturn JSON: {"overall":0,"verdict":"...","categories":{"logicalStructure":{"score":0,"reason":"..."},"validity":{"score":0,"reason":"..."},"premiseJustification":{"score":0,"reason":"..."},"evidence":{"score":0,"reason":"..."},"rebuttals":{"score":0,"reason":"..."},"consistency":{"score":0,"reason":"..."},"clarity":{"score":0,"reason":"..."},"responsiveness":{"score":0,"reason":"..."},"burdenManagement":{"score":0,"reason":"..."},"philosophicalDepth":{"score":0,"reason":"..."}},"strengths":[{"category":"...","score":0,"note":"..."}],"weaknesses":[{"category":"...","score":0,"note":"..."}],"recommendations":[{"category":"...","tip":"..."}]}`;
          const ai = await aiJSON({ task: 'practice_score', system, prompt, userId: req.user.id, maxTokens: 1000, timeoutMs: 65000 });
          score = mergeAIScore(local, ai.data, ai.engine); engine = ai.engine;
        } catch { engine = 'local'; }
      }
      run("UPDATE practice_sessions SET status = 'completed', score_json = ?, updated_at = ? WHERE id = ?", JSON.stringify(score), now(), s.id);
      const opp = OPPONENT_BY_ID[s.opponent];
      run('INSERT INTO debates(id, user_id, kind, title, topic, input_text, result_json, score, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', crypto.randomUUID(), req.user.id, 'practice', `Practice vs ${opp?.name || s.opponent}`, s.topic, userText, JSON.stringify({ ...score, opponent: s.opponent, rounds }), score.overall, now());
      logActivity(req.user.id, 'practice_finished', `${opp?.name || s.opponent} · ${score.overall}/100`);
      res.json({ score, session: { id: s.id, opponent: s.opponent, topic: s.topic, side: s.side, difficulty: s.difficulty, rounds, status: 'completed', score } });
    } catch (err) { req.logError?.('practice', err); res.status(500).json({ error: 'Could not score practice session.' }); }
  });
}

export { safeParse, flags, mergeAIScore };
