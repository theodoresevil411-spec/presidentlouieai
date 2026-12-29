import crypto from 'node:crypto';
import { FALLACIES } from './fallacies.js';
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

export function localAssistantReply(message, history = []) {
  const text = String(message || '').trim();
  const q = text.toLowerCase();
  if (!text) return { answer: 'I am listening. Ask me about logic, debate, or your current lesson.', engine: 'local' };
  if (/^(?:hi|hello|hey|good (?:morning|evening|afternoon)|howdy)\b/.test(q)) {
    return { answer: 'Good to see you at the podium. I am President Louie, your debate professor. Bring me a claim, a question, or a muddled argument, and we will make it sharper.', engine: 'local' };
  }
  if (/\b(?:what can you do|help|features|commands)\b/.test(q) && !/\b(?:owner|admin)\b/.test(q)) {
    return { answer: 'I teach a full logic and philosophy curriculum plus the PowerScaler Pack on a live whiteboard, analyze arguments, generate rebuttals, run practice debates against eight opponents, score your performance, and keep your Teach Map progress. Open Learn to start a lesson, or paste an argument into Debate Analyzer.', engine: 'local' };
  }
  if (/\b(?:modus ponens|modus tollens|valid|sound|burden of proof|fallacy|syllogism|quantifier|possible world)\b/.test(q) && text.length < 220) {
    const shortAnswers = [
      [/\bmodus ponens\b/, 'Modus Ponens: P → Q, P, therefore Q. Affirm the antecedent and the conclusion follows. Its invalid lookalike is affirming the consequent: P → Q, Q, therefore P.'],
      [/\bmodus tollens\b/, 'Modus Tollens: P → Q, not Q, therefore not P. Deny the consequent and you must deny the antecedent.'],
      [/\bsound\b/, 'Soundness has two requirements: the form must be valid, and every premise must actually be true. Valid but unsound arguments are common.'],
      [/\bvalid\b/, 'Validity means the conclusion must be true if the premises are true. It is about the link, not whether the premises are facts.'],
      [/\bburden of proof\b/, 'The claimant carries the burden of proof. If someone says "prove me wrong", return the burden: they made the claim, so they owe the evidence.'],
    ];
    for (const [re, answer] of shortAnswers) if (re.test(q)) return { answer, engine: 'local' };
    for (const { f, name, idHyphen, idPlain } of FALLACY_NAMES) if (q.includes(name) || q.includes(idHyphen) || q.includes(idPlain)) return { answer: `${f.name}: ${f.definition} Example: ${f.example} Your counter-move: ${f.counter}`, engine: 'local' };
  }
  const analysis = analyzeArgumentLocal(text);
  if (analysis.structure.premises.length >= 2 || analysis.structure.indicators.length > 0 || /\b(?:therefore|because|since|thus|hence)\b/.test(q)) {
    const top = analysis.fallacies[0];
    const weak = analysis.unsupportedAssertions[0];
    return {
      answer: `Let us examine that argument. Conclusion: "${analysis.structure.conclusion}". Premises: ${analysis.structure.premises.map((p) => `${p.id} ${p.text}`).join('; ') || 'none stated'}. ${top ? `Watch for ${top.name}: ${top.why}` : (weak ? `${weak.premise} lacks cited support.` : 'No major pattern problem was detected, so verify each premise.')} Validity: ${analysis.validity.label}.`,
      engine: 'local',
    };
  }
  return {
    answer: `Here is how I would approach that. First, define the key term in one sentence. Second, state the claim you want to defend. Third, give one premise that supports it and one objection to answer. On "${text.slice(0, 120)}", start by asking: what exactly is being claimed, and what evidence would count for or against it?`,
    engine: 'local',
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
