import crypto from 'node:crypto';
import { FALLACIES } from './fallacies.js';
import { CURRICULUM } from './curriculum.js';
import { analyzeArgumentLocal, clamp, splitSentences } from './analysis.js';

const COLORS = { red: '#ff4d5a', blue: '#4d8dff', white: '#f4f7ff', gold: '#f2c14e', green: '#42d392', cyan: '#46d9e8', muted: '#9db1d1' };

export function sanitizeLessonRow(row, prereqs = [], progress = null, locked = false) {
  const content = typeof row.content_json === 'string' ? JSON.parse(row.content_json) : row.content;
  return {
    id: row.id, title: row.title, subtitle: row.subtitle, branch: row.branch, branchColor: row.branch_color,
    difficulty: row.difficulty, description: row.description, order: row.order_index, x: row.x, y: row.y,
    status: row.status, version: row.version, createdAt: row.created_at, updatedAt: row.updated_at,
    prereqs, locked, progress: progress ? { status: progress.status, quizScore: progress.quiz_score, teachbackScore: progress.teachback_score, applicationScore: progress.application_score, attempts: progress.attempts, startedAt: progress.started_at, masteredAt: progress.mastered_at } : { status: 'not_started', quizScore: 0, teachbackScore: 0, applicationScore: 0, attempts: 0 },
    content: {
      objectives: content.objectives || [],
      concepts: content.concepts || [],
      glossary: Array.isArray(content.glossary) ? content.glossary : [],
      steps: content.steps || [],
      quiz: (content.quiz || []).map((q) => ({ question: q.question, options: q.options })),
      teachBack: content.teachBack ? { prompt: content.teachBack.prompt } : { prompt: 'Explain the main idea in your own words.' },
      application: content.application ? { prompt: content.application.prompt } : { prompt: 'Apply this lesson to a practical example.' },
    },
  };
}

export function getAltContent(step, kind) {
  if (kind === 'analogy') return { title: 'ANALOGY', text: step.analogy, color: COLORS.gold };
  if (kind === 'example') return { title: 'IN THE REAL WORLD', text: step.example, color: COLORS.green };
  if (kind === 'redraw') return { title: "LET'S SEE IT ANOTHER WAY", text: step.simpler, color: COLORS.cyan };
  return { title: 'SIMPLER VIEW', text: step.simpler, color: COLORS.cyan };
}

export function buildOverlay(step, kind) {
  const alt = getAltContent(step, kind);
  const id = () => `ask-${crypto.randomUUID()}`;
  const panel = { id: id(), type: 'rect', x: 452, y: 330, w: 508, h: 258, color: alt.color, fill: 'rgba(5,12,24,0.96)', width: 3, radius: 16 };
  const accent = { id: id(), type: 'rect', x: 472, y: 350, w: 5, h: 216, color: alt.color, fill: alt.color, width: 1, radius: 3 };
  const title = { id: id(), type: 'text', x: 494, y: 350, text: `PROFESSOR LOUIE  ·  ${alt.title}`, color: alt.color, size: 19, width: 440, font: 'display', weight: 700 };
  const body = { id: id(), type: 'text', x: 494, y: 392, text: alt.text, color: COLORS.white, size: 21, width: 440, font: 'body', weight: 500 };
  return [panel, accent, title, body];
}

export function localProfessorAnswer({ question = '', lesson, step, kind = null }) {
  const stepTitle = step?.title || 'this idea';
  const narration = step?.narration || '';
  const simpler = step?.simpler || narration || lesson?.description || 'Let us break the idea into smaller steps.';
  const analogy = step?.analogy || 'Think of it as a tool with one clear job: keep reasoning honest.';
  const example = step?.example || lesson?.description || 'Try it on the next argument you hear.';
  const q = String(question || '').toLowerCase().trim();

  if (kind && ['simpler', 'analogy', 'example', 'redraw'].includes(kind)) {
    const alt = getAltContent(step || {}, kind);
    const intro = kind === 'analogy' ? 'Here is an analogy that makes it click.' : kind === 'example' ? 'Let us make it concrete with a real-world case.' : kind === 'redraw' ? 'Let us redraw this idea in a simpler way.' : 'Let me say that differently, with fewer moving parts.';
    return { answer: `${intro} ${alt.text}`, engine: 'local', overlay: step ? buildOverlay(step, kind) : null, overlayKind: kind, followUps: ['Give me another analogy', 'Show a practical example', 'Test me on this step'] };
  }
  if (!q) {
    return { answer: `We are on "${stepTitle}". ${simpler} Ask me about any line, symbol, or arrow on the board.`, engine: 'local', overlay: null, overlayKind: null, followUps: ['Explain this more simply', 'Give me an analogy', 'Show a practical example'] };
  }
  const wantsSimple = /\b(?:don'?t|do not|still don'?t|didn'?t) (?:understand|get)|confus|too hard|too complex|explain (?:it )?(?:again|simpler|slowly)|what\??$/.test(q);
  if (wantsSimple) {
    return { answer: `No problem — that is a professor's favorite sentence. Here is the simpler version: ${simpler} ${analogy}`, engine: 'local', overlay: step ? buildOverlay(step, 'simpler') : null, overlayKind: 'simpler', followUps: ['Give me an analogy', 'Show a practical example', 'Repeat the board'] };
  }
  if (/\b(?:analogy|like what|similar to|metaphor)\b/.test(q)) {
    return { answer: `Here is the analogy: ${analogy}`, engine: 'local', overlay: step ? buildOverlay(step, 'analogy') : null, overlayKind: 'analogy', followUps: ['Explain more simply', 'Show a real example', 'Ask me a quiz question'] };
  }
  if (/\b(?:example|real world|real life|practical|application)\b/.test(q)) {
    return { answer: `Use it like this: ${example}`, engine: 'local', overlay: step ? buildOverlay(step, 'example') : null, overlayKind: 'example', followUps: ['Explain the theory again', 'Give me an analogy', 'Show me another example'] };
  }
  if (/\b(?:what does|meaning of|what is|define|mean)\b/.test(q)) {
    return { answer: `On this board, "${stepTitle}" is doing a specific job. ${simpler} The key sentence to hold onto is: ${narration}`, engine: 'local', overlay: step ? buildOverlay(step, 'simpler') : null, overlayKind: 'simpler', followUps: ['Give me an example', 'Why does it work?', 'What mistake should I avoid?'] };
  }
  if (/\b(?:why|how does it work|reason)\b/.test(q)) {
    return { answer: `Here is the "why": ${simpler} Think of it this way — ${analogy}`, engine: 'local', overlay: step ? buildOverlay(step, 'analogy') : null, overlayKind: 'analogy', followUps: ['Show a real example', 'What is the opposite mistake?', 'Test me on this'] };
  }
  if (/\b(?:valid|sound)\b/.test(q)) {
    return { answer: `Remember the split: validity asks whether the conclusion must follow if the premises are true; soundness adds that the premises are actually true. In "${stepTitle}", ${simpler}`, engine: 'local', overlay: step ? buildOverlay(step, 'simpler') : null, overlayKind: 'simpler', followUps: ['Show an example of validity', 'Give me a counterexample', 'Explain the conditional again'] };
  }
  if (/\b(?:fallacy|fallacies|mistake|trap|avoid)\b/.test(q)) {
    return { answer: `Good instinct. With "${stepTitle}", the trap is using the pattern without checking the premises or the link. ${simpler} In practice: ${example}`, engine: 'local', overlay: step ? buildOverlay(step, 'example') : null, overlayKind: 'example', followUps: ['Name common fallacies', 'Test my understanding', 'Explain it more simply'] };
  }
  // Generic but grounded answer using the current board step.
  return { answer: `Good question. Let us tie it back to the board — "${stepTitle}". ${simpler} Put it to work: ${example} If you want, I can explain it more simply, give an analogy, or draw a different version.`, engine: 'local', overlay: step ? buildOverlay(step, 'simpler') : null, overlayKind: 'simpler', followUps: ['Explain it more simply', 'Give me an analogy', 'Show a practical example'] };
}

export function evaluateOpenResponse(spec = {}, answer = '') {
  const text = String(answer || '').trim();
  const lower = text.toLowerCase();
  const words = lower.split(/\s+/).filter((w) => /[a-z0-9]/.test(w));
  const keywords = Array.isArray(spec.keywords) ? spec.keywords.map((k) => String(k).toLowerCase()) : [];
  const unique = [...new Set(keywords)];
  const matched = unique.filter((k) => lower.includes(k));
  const missing = unique.filter((k) => !lower.includes(k));
  const coverage = unique.length ? matched.length / unique.length : (words.length >= 8 ? 1 : 0);
  const connectors = (lower.match(/\b(?:because|therefore|since|so|follows|which means|if|then|premise|conclusion|reason|support|assume|assumption|example|evidence)\b/g) || []).length;
  let score = 18 + coverage * 58;
  if (words.length >= 10) score += 6;
  if (words.length >= 24) score += 8;
  if (words.length >= 45) score += 4;
  if (words.length < 6) score -= 18;
  if (connectors >= 2) score += 5;
  if (connectors >= 4) score += 3;
  score = clamp(score, 0, 100);
  const passed = score >= 60;
  let feedback;
  if (passed && score >= 85) feedback = `Excellent. You covered ${matched.length} of ${unique.length} key ideas and explained them in your own words.`;
  else if (passed) feedback = `Good work. You included ${matched.length} of ${unique.length} key ideas. ${missing.length ? `To make it stronger, also mention: ${missing.slice(0, 3).join(', ')}.` : 'Add one concrete example to make the explanation even stronger.'}`;
  else if (words.length < 6) feedback = 'Your answer is too brief to show understanding. Explain the idea in at least 2–3 full sentences, using your own example.';
  else feedback = `Not quite yet. You covered ${matched.length} of ${unique.length} key ideas. ${missing.length ? `Include these ideas: ${missing.slice(0, 4).join(', ')}.` : ''} ${connectors < 2 ? 'Connect your ideas with words like "because", "therefore", or "for example".' : ''}`.trim();
  return { score, passed, matched, missing, wordCount: words.length, feedback };
}

const FALLACY_NAMES = FALLACIES.map((f) => ({ f, name: f.name.toLowerCase(), idHyphen: f.id.replace(/-/g, ' '), idPlain: f.id }));

// ---------------------------------------------------------------------------
// Curriculum-aware local assistant.
// The hosted site often runs with no remote AI key, so this index lets the
// built-in Louie answer real course questions from the 227 lessons and 800+
// glossary terms instead of giving generic advice.
// ---------------------------------------------------------------------------
function normalizeText(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

const QUERY_STOP = new Set(('what whats what s is are was were the a an of to in on at for and or but with about from by as it this that these those do does did can could should would will explain define definition meaning mean means tell me my i you your please simple simply more again really exactly know learn taught where when who why how which').split(' '));
const TERM_STOP = new Set(('the a an of to in on at for and or but with about from by as it this that').split(' '));

function stemToken(word) {
  let w = String(word || '');
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  return w;
}

function queryTokenSet(text) {
  const set = new Set();
  for (const w of normalizeText(text).split(' ')) {
    if (!w || w.length < 2 || QUERY_STOP.has(w)) continue;
    set.add(w);
    set.add(stemToken(w));
  }
  return set;
}

const CURRICULUM_INDEX = (() => {
  const lessons = CURRICULUM.map((l) => {
    const c = l.content || {};
    const glossary = (c.glossary || []).filter((g) => g?.term && g?.plain);
    return {
      id: l.id, title: l.title, branch: l.branch || 'General', track: l.track || 'main', order: l.order || 0,
      prereqs: Array.isArray(l.prereqs) ? l.prereqs : [], description: l.description || '',
      concepts: c.concepts || [], glossary, objectives: c.objectives || [],
    };
  });
  const terms = [];
  for (const lesson of lessons) {
    for (const g of lesson.glossary) {
      const norm = normalizeText(g.term);
      terms.push({ term: g.term, plain: g.plain, lesson, norm, tokens: norm.split(' ').filter(Boolean) });
    }
  }
  return { lessons, terms };
})();

export function findGlossaryMatches(question) {
  const qn = normalizeText(question);
  const qTokens = queryTokenSet(question);
  const scored = [];
  for (const t of CURRICULUM_INDEX.terms) {
    if (!t.norm) continue;
    let score = 0;
    if (qn === t.norm) score = 125;
    else if (` ${qn} `.includes(` ${t.norm} `)) {
      // Prefer the term that appears first (the subject) over a context word
      // such as "metaphysics" in "What is grounding in metaphysics?".
      const pos = Math.max(0, qn.indexOf(t.norm));
      score = 118 - Math.min(35, pos * 1.1) + Math.min(6, t.norm.length * 0.15);
    } else {
      const meaningful = t.tokens.filter((w) => !TERM_STOP.has(w));
      if (!meaningful.length) continue;
      const hit = meaningful.filter((w) => qTokens.has(w) || qTokens.has(stemToken(w))).length;
      if (!hit) continue;
      score = (hit / meaningful.length) * 55 + hit * 5;
      if (hit === meaningful.length) score += 12;
    }
    if (score >= 35) scored.push({ ...t, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.term.length - b.term.length);
}

export function findLessonMatch(question) {
  const qn = normalizeText(question);
  const qTokens = queryTokenSet(question);
  let best = null;
  for (const l of CURRICULUM_INDEX.lessons) {
    const main = normalizeText(String(l.title || '').split(':')[0]);
    const mainTokens = [...new Set(main.split(' ').filter((w) => w.length > 2 && !TERM_STOP.has(w)))];
    if (!mainTokens.length) continue;
    const hit = mainTokens.filter((w) => qTokens.has(w) || qTokens.has(stemToken(w))).length;
    if (!hit) continue;
    let score = (hit / mainTokens.length) * 60 + hit * 4;
    if (` ${qn} `.includes(` ${main} `)) score += 30;
    for (const c of l.concepts) {
      const cn = normalizeText(c);
      if (cn.length > 3 && ` ${qn} `.includes(` ${cn} `)) score += 22;
    }
    if (!best || score > best.score) best = { lesson: l, score };
  }
  return best && best.score >= 30 ? best : null;
}

function nextLessonAfter(lesson) {
  const sameTrack = CURRICULUM_INDEX.lessons.filter((l) => l.track === lesson.track).sort((a, b) => a.order - b.order);
  const direct = sameTrack.find((l) => l.prereqs.includes(lesson.id));
  if (direct) return direct;
  const idx = sameTrack.findIndex((l) => l.id === lesson.id);
  return idx >= 0 ? sameTrack[idx + 1] || null : null;
}

function findFallacy(q) {
  const qn = normalizeText(q);
  const asksAboutFallacy = /\b(?:fallacy|fallacies|fallacious|fallacy)\b/.test(qn);
  const raw = q.replace(/\b(?:what(?:'s| is| are)?|the|a|an|fallacy|fallacies|fallacious|define|explain|tell me about|meaning of|examples? of|please|argument|arguments|how do i spot|how to spot|how do i avoid)\b/gi, ' ');
  const cleaned = normalizeText(raw);
  const scored = [];
  for (const { f } of FALLACY_NAMES) {
    const fname = normalizeText(f.name);
    const idPlain = normalizeText(f.id.replace(/-/g, ' '));
    const bare = fname.replace(/\bfallacy\b/g, '').trim();
    let score = 0;
    if (cleaned && (cleaned === bare || cleaned === idPlain)) score = 100;
    else if (cleaned && (` ${cleaned} `.includes(` ${bare} `) || ` ${cleaned} `.includes(` ${idPlain} `))) score = 80 + bare.length;
    else if (bare && qn.includes(bare)) score = 70 + bare.length;
    else if (asksAboutFallacy && bare) {
      const qTokens = queryTokenSet(cleaned || qn);
      const bareTokens = bare.split(' ').filter((w) => w.length > 2);
      if (bareTokens.length && bareTokens.every((w) => qTokens.has(w) || qTokens.has(stemToken(w)))) score = 65;
    }
    if (score > 0) scored.push({ f, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.f || null;
}

function lessonLinks(lesson, context = {}, includeMap = true) {
  const unlocked = Array.isArray(context?.unlockedIds) ? context.unlockedIds : null;
  const locked = unlocked ? !unlocked.includes(lesson.id) : false;
  if (locked) return { locked: true, links: [{ label: 'Unlock on Teach Map', to: '/teachmap', state: { focusLesson: lesson.id } }] };
  const links = [{ label: 'Open lesson', to: `/learn/${lesson.id}` }];
  if (includeMap) links.push({ label: 'Teach Map', to: '/teachmap', state: { focusLesson: lesson.id } });
  return { locked: false, links };
}

function personalProgressLinks(context = {}) {
  const links = [];
  if (context?.nextLesson?.id) links.push({ label: 'Open next lesson', to: `/learn/${context.nextLesson.id}` });
  links.push({ label: 'Teach Map', to: '/teachmap' });
  return links;
}

function lessonOverview(l, context = {}) {
  const ref = lessonLinks(l, context);
  const aim = l.objectives?.[0] ? ` First objective: ${l.objectives[0]}.` : '';
  const where = ref.locked ? 'It unlocks later on its path, so view it on the Teach Map.' : 'Open it in Learn or find it on the Teach Map.';
  return {
    answer: `"${l.title}" is a ${l.branch} lesson${l.track === 'main' ? '' : ` in the ${l.track === 'metaphysics' ? 'Metaphysics Deep Dive' : l.track === 'powerscaling' ? 'PowerScaler' : 'Philosophy'} track`}. ${l.description || ''}${aim} ${where}`.replace(/\s+/g, ' ').trim(),
    engine: 'local',
    links: ref.links,
  };
}

function personalProgressAnswer(context = {}) {
  const parts = [];
  const c = context || {};
  if (c.nextLesson?.title) {
    parts.push(`Your next lesson is "${c.nextLesson.title}"${c.nextLesson.branch ? ` (${c.nextLesson.branch})` : ''}. ${c.nextLesson.description || ''} Open it in Learn and press Play Louie to continue.`);
  }
  if (Number.isFinite(c.mastered) && Number.isFinite(c.totalLessons)) {
    parts.push(`You have mastered ${c.mastered} of ${c.totalLessons} lessons.`);
  }
  if (c.rankTier) parts.push(`Your Skill Quiz rank is ${c.rankTier}${c.rankScore != null ? ` (${c.rankScore}%)` : ''}.`);
  if (Number.isFinite(c.streak)) parts.push(`Your study streak is ${c.streak} ${c.streak === 1 ? 'day' : 'days'}.`);
  return parts.length ? parts.join(' ').replace(/\s+/g, ' ').trim() : '';
}

export function localAssistantReply(message, history = [], context = {}) {
  const text = String(message || '').trim();
  const q = text.toLowerCase();
  if (!text) return { answer: 'I am listening. Ask me about logic, debate, or your current lesson.', engine: 'local' };
  if (/^(?:hi|hello|hey|good (?:morning|evening|afternoon)|howdy)\b/.test(q)) {
    return { answer: 'Good to see you at the podium. I am President Louie, your debate professor. Bring me a claim, a question, or a muddled argument, and we will make it sharper.', engine: 'local' };
  }
  if (/\b(?:what can you do|help|features|commands)\b/.test(q) && !/\b(?:owner|admin)\b/.test(q)) {
    return { answer: 'I teach 227 lessons across logic, philosophy, rhetoric, PowerScaler, and the new Metaphysics Deep Dive track on a live whiteboard. I can also analyze arguments, generate rebuttals, run practice debates against eight opponents, score speeches, explain any key term from the course, and test arguments for validity. Try the Big 100 for 100 cool ideas, Logic Lab for truth tables, the Teach Map to pick a lesson, Review Hub for flashcards, Rapid Fire for a quiz sprint, or Debate Analyzer for a pasted argument.', engine: 'local', links: [{ label: 'Big 100', to: '/big100' }, { label: 'Logic Lab', to: '/logic-lab' }, { label: 'Teach Map', to: '/teachmap' }, { label: 'Rapid Fire', to: '/rapid-fire' }] };
  }

  // Logic Lab: truth tables, validity checks, and counterexamples.
  if (/\b(?:truth table|truth tables|logic lab|validity check(?:er)?|counterexample|tautology|contradiction)\b/.test(q)) {
    return {
      answer: 'Open Logic Lab. Type a formula such as P -> P or ~(P & Q) <-> (~P | ~Q) to build a truth table and see if it is a tautology, a contradiction, or contingent. In the Validity Checker, enter premises and a conclusion: it finds a counterexample row whenever the argument is invalid. Use single letters P, Q, R for claims, with ~, &, |, ->, <->, or the words not, and, or, implies, iff.',
      engine: 'local',
      links: [{ label: 'Open Logic Lab', to: '/logic-lab' }, { label: 'Logical forms in the Big 100', to: '/big100' }],
    };
  }
  if (/\b(?:big 100|100 cool|100 things|name that idea)\b/.test(q)) {
    return {
      answer: 'The Big 100 holds one hundred ideas across logic, fallacies, rhetoric, debate tactics, philosophy, biases, study methods, thought experiments, Latin terms, and speaking skills. Open a card for a short example and a way to try it, mark cards as explored, and use the eight-question quiz to test yourself.',
      engine: 'local',
      links: [{ label: 'Open the Big 100', to: '/big100' }],
    };
  }

  // Personal questions use the student's real progress when the server passes it in.
  if (/\b(?:my next lesson|my progress|my rank|my streak|how am i doing|how many lessons (?:have i|did i|do i)|what(?:'s| is) my next)\b/.test(q)) {
    const personal = personalProgressAnswer(context);
    if (personal) return { answer: personal, engine: 'local', links: personalProgressLinks(context) };
  }

  // Practical speaking and debating advice.
  if (/\b(?:tip|tips|advice|how (?:do|can|should) i|help me)\b/.test(q) && /\b(?:start|starting|open|opening|begin|speech|speak|case)\b/.test(q)) {
    return { answer: 'Use a three-step opening in about 20 seconds. First, state your claim in one clear sentence. Second, give your strongest reason and label it as a premise. Third, name the one question the judge should decide. For example: "School uniforms should be required. Because uniforms reduce visible status gaps, students can focus more on learning. The key question is whether that gain is worth the cost to student choice." Want a drill? Open the Response Generator or Practice Arena.', engine: 'local', links: [{ label: 'Response Generator', to: '/generator' }, { label: 'Practice Arena', to: '/practice' }] };
  }
  if (/\b(?:how (?:do|can|should) i|tip|tips|advice)\b/.test(q) && /\b(?:rebut|rebuttal|respond|counterargument|counter argument)\b/.test(q)) {
    return { answer: 'Use the four-step rebuttal. 1) Restate their claim fairly, so the judge knows you understood it. 2) Name the exact premise or link you reject. 3) Give one reason, counterexample, or piece of evidence against it. 4) Connect that answer back to your own case. Keep it to two or three sentences in a live round.', engine: 'local', links: [{ label: 'Response Generator', to: '/generator' }, { label: 'Practice Arena', to: '/practice' }] };
  }
  if (/\b(?:how (?:do|can|should) i|best way to|study plan|how to)\b/.test(q) && /\b(?:improve|get better|practice|study|learn|start)\b/.test(q) && !/\b(?:open|opening|speech)\b/.test(q)) {
    return { answer: 'Use a 15-minute study loop. 1) Open your next Teach Map lesson and read one board step, then explain it back in your own words. 2) Review five cards in Review Hub, especially the ones you did not know. 3) Finish with one Rapid Fire round or one Practice Arena reply. Take the Skill Quiz every week or two to track your T-rank, and use Debate Analyzer to find weak premises in your own case.', engine: 'local', links: [{ label: 'Teach Map', to: '/teachmap' }, { label: 'Review Hub', to: '/review' }, { label: 'Rapid Fire', to: '/rapid-fire' }] };
  }

  // "What should I learn after X?" — walk the prerequisite chain or course order.
  const asksNext = /\b(?:what (?:should|do) i learn|what to learn|learn next|learn after|what comes (?:after|next)|which lesson (?:is next|comes next|should i)|where (?:do|should) i start|what(?:'s| is) my next lesson)\b/.test(q);
  if (asksNext) {
    const topicMatch = q.match(/\b(?:after|about|on|following)\s+(.+?)(?:\?|!|\.|$)/);
    const topic = (topicMatch ? topicMatch[1] : '').replace(/\b(?:next|please|now)\b/g, '').trim();
    if (topic) {
      const byTitle = findLessonMatch(topic);
      const term = findGlossaryMatches(topic)[0];
      const lessonHit = (byTitle && byTitle.score >= 45) ? byTitle : (term ? { lesson: term.lesson } : null);
      if (lessonHit) {
        const next = nextLessonAfter(lessonHit.lesson);
        if (next) {
          const ref = lessonLinks(next, context);
          const where = ref.locked ? 'Follow it on the Teach Map to unlock it.' : 'Open it in Learn or follow the chain on the Teach Map.';
          return { answer: `After "${lessonHit.lesson.title}" (${lessonHit.lesson.branch}), the next lesson is "${next.title}". ${next.description || ''} ${where}`.replace(/\s+/g, ' ').trim(), engine: 'local', links: ref.links };
        }
        return { answer: `"${lessonHit.lesson.title}" is the last lesson in its path. Pick another track on the Teach Map, or take the Skill Quiz to see what to strengthen next.`, engine: 'local', links: [{ label: 'Teach Map', to: '/teachmap' }, { label: 'Skill Quiz', to: '/skill-quiz' }] };
      }
    }
    if (!topic && context?.nextLesson?.title) {
      return { answer: personalProgressAnswer(context), engine: 'local', links: personalProgressLinks(context) };
    }
    return { answer: 'The academy has four paths: the Main Path (126 lessons, from argument structure to advanced logic), PowerScaler (24 lessons), Philosophy (45 lessons), and the Metaphysics Deep Dive (32 lessons in order). For a guided route, open the Teach Map and continue the next unlocked lesson. For a quick check of your level, take the Skill Quiz; for daily practice, use Review Hub and Rapid Fire.', engine: 'local', links: [{ label: 'Teach Map', to: '/teachmap' }, { label: 'Skill Quiz', to: '/skill-quiz' }, { label: 'Rapid Fire', to: '/rapid-fire' }] };
  }

  // Fallacy questions (with loose name matching: "straw man" matches "Straw Man Fallacy").
  if (text.length < 240) {
    const fallacy = findFallacy(q);
    if (fallacy) {
      return { answer: `${fallacy.name}: ${fallacy.definition} Example: ${fallacy.example} Your counter-move: ${fallacy.counter}`, engine: 'local', links: [{ label: 'Analyze an argument', to: '/analyzer' }, { label: 'Review Hub', to: '/review' }] };
    }
  }

  // Compare two course terms.
  if (/\bvalid(?:ity)?\b/.test(q) && /\bsound(?:ness)?\b/.test(q)) {
    return { answer: 'Validity is about form: an argument is valid when the conclusion must be true if the premises are true. Soundness adds truth: a sound argument is valid and all its premises are actually true. Every sound argument is valid, but a valid argument can be unsound when a premise is false or unsupported. Ask two separate questions: does the conclusion follow, and are the premises true?', engine: 'local' };
  }
  if (/\b(?:difference between|compare|versus| vs\.? )\b/.test(q)) {
    const matches = findGlossaryMatches(q);
    const picked = [];
    const seen = new Set();
    for (const m of matches) {
      if (seen.has(m.norm)) continue;
      seen.add(m.norm);
      picked.push(m);
      if (picked.length === 2) break;
    }
    if (picked.length >= 2) {
      const [a, b] = picked;
      return { answer: `${a.term}: ${a.plain} ${b.term}: ${b.plain} ${a.term} comes from "${a.lesson.title}"; ${b.term} comes from "${b.lesson.title}". Compare how each one works in a short example to keep them apart.`, engine: 'local' };
    }
  }

  if (text.length < 220 && /\b(?:modus ponens|modus tollens|valid|validity|sound|soundness|burden of proof|fallacy|syllogism|quantifier|possible world)\b/.test(q)) {
    const shortAnswers = [
      [/\bmodus ponens\b/, 'Modus Ponens: P → Q, P, therefore Q. Affirm the antecedent and the conclusion follows. Its invalid lookalike is affirming the consequent: P → Q, Q, therefore P.'],
      [/\bmodus tollens\b/, 'Modus Tollens: P → Q, not Q, therefore not P. Deny the consequent and you must deny the antecedent.'],
      [/\bsound(?:ness)?\b/, 'Soundness has two requirements: the form must be valid, and every premise must actually be true. Valid but unsound arguments are common.'],
      [/\bvalid(?:ity)?\b/, 'Validity means the conclusion must be true if the premises are true. It is about the link, not whether the premises are facts. Soundness adds that the premises really are true.'],
      [/\bburden of proof\b/, 'The claimant carries the burden of proof. If someone says "prove me wrong", return the burden: they made the claim, so they owe the evidence.'],
    ];
    for (const [re, answer] of shortAnswers) if (re.test(q)) return { answer, engine: 'local' };
    for (const { f, name, idHyphen, idPlain } of FALLACY_NAMES) if (q.includes(name) || q.includes(idHyphen) || q.includes(idPlain)) return { answer: `${f.name}: ${f.definition} Example: ${f.example} Your counter-move: ${f.counter}`, engine: 'local' };
  }

  // Ground definitions and topic questions in the real curriculum glossary.
  const asksKnowledge = /\b(?:what|who|which|define|definition|meaning|explain|tell me about|why|when|where)\b/.test(q) || text.length <= 70;
  if (asksKnowledge) {
    const terms = findGlossaryMatches(text);
    const lessonHit = findLessonMatch(text);
    const topTerm = terms[0];
    // A strong whole-lesson title match beats a weak one-word glossary hit
    // (for example "properties and relations" matches only "Property" and "Relation").
    const preferLesson = lessonHit && (!topTerm || (topTerm.score < 85 && lessonHit.score > topTerm.score + 10));
    if (preferLesson) return lessonOverview(lessonHit.lesson, context);
    if (topTerm) {
      const t = topTerm;
      const ref = lessonLinks(t.lesson, context);
      const where = ref.locked ? 'It unlocks later in its path, so view its place on the Teach Map.' : 'Open it in Learn for the full step-by-step lesson.';
      return { answer: `${t.term} (${t.lesson.branch}): ${t.plain} You can see it on the board in "${t.lesson.title}" — ${where}`, engine: 'local', links: ref.links };
    }
    if (lessonHit) return lessonOverview(lessonHit.lesson, context);
  }

  const analysis = analyzeArgumentLocal(text);
  if (analysis.structure.premises.length >= 2 || analysis.structure.indicators.length > 0 || /\b(?:therefore|because|since|thus|hence)\b/.test(q)) {
    const top = analysis.fallacies[0];
    const weak = analysis.unsupportedAssertions[0];
    return {
      answer: `Let us examine that argument. Conclusion: "${analysis.structure.conclusion}". Premises: ${analysis.structure.premises.map((p) => `${p.id} ${p.text}`).join('; ') || 'none stated'}. ${top ? `Watch for ${top.name}: ${top.why}` : (weak ? `${weak.premise} lacks cited support.` : 'No major pattern problem was detected, so verify each premise.')} Validity: ${analysis.validity.label}.`,
      engine: 'local',
      links: [{ label: 'Open in Debate Analyzer', to: '/analyzer' }],
    };
  }
  return {
    answer: 'Let us make that precise. Tell me the exact claim at issue, the reason or evidence offered for it, and the strongest objection. I can then test the premises, check the inference, and name any fallacy. For a quick lookup, ask "What is [term]?" and I will pull the definition from the academy. For practice, try a lesson on the Teach Map or one round in Practice Arena.',
    engine: 'local',
    links: [{ label: 'Teach Map', to: '/teachmap' }, { label: 'Practice Arena', to: '/practice' }, { label: 'Debate Analyzer', to: '/analyzer' }],
  };
}

export function lessonPromptContext(lesson, step, question, kind) {
  const steps = lesson?.content?.steps || [];
  const outline = steps.map((s, i) => `${i + 1}. ${s.title}: ${s.narration}`).join('\n');
  return `Lesson: ${lesson?.title || 'Debate'}\nLesson objectives: ${(lesson?.content?.objectives || []).join('; ')}\nBoard outline:\n${outline}\n\nCurrent board step (${step?.title || 'none'}):\nNarration: ${step?.narration || ''}\nSimpler explanation: ${step?.simpler || ''}\nAnalogy: ${step?.analogy || ''}\nPractical example: ${step?.example || ''}\n\nStudent request type: ${kind || 'question'}\nStudent says: ${question}\n\nAnswer as President Louie in 2-5 sentences. Be accurate, warm, confident, and lightly witty. Stay focused on the current step. If you offer a simpler explanation, make it genuinely different from the narration. Do not use markdown headings.`;
}

export function loadLessonFull(row) {
  try { return { ...row, content: typeof row.content_json === 'string' ? JSON.parse(row.content_json) : row.content_json }; } catch { return { ...row, content: {} }; }
}
