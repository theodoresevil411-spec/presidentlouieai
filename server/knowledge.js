import { FALLACIES, INFERENCE_RULES, JARGON_TERMS } from './fallacies.js';
import { get, all, today, now, logActivity } from './db.js';
import { PACKS } from './packs.js';

const CONCEPTS = [
  ['Validity', 'An argument is valid when there is no possible case where all premises are true and the conclusion is false. Validity is about the link, not actual truth.', 'All dogs are mammals; Rex is a dog; therefore Rex is a mammal.'],
  ['Soundness', 'An argument is sound when it is valid and all its premises are actually true. Sound arguments guarantee true conclusions.', 'All humans are mortal; Socrates is human; therefore Socrates is mortal.'],
  ['Deduction', 'Reasoning where the conclusion follows with necessity from the premises. A valid deduction cannot have true premises and a false conclusion.', 'If it rains, the street is wet. It rains. Therefore the street is wet.'],
  ['Induction', 'Reasoning that makes the conclusion probable rather than certain. Inductive strength comes in degrees and can be defeated by new evidence.', 'Every observed swan is white; therefore the next swan is probably white.'],
  ['Abduction', 'Inference to the best explanation: choose the hypothesis that best explains the available evidence.', 'The floor is wet and the umbrella is open; the best explanation is recent rain.'],
  ['Burden of proof', 'The obligation to give evidence and reasons for a claim. It normally belongs to the person making the claim, not to the listener.', '"There is a ghost here. Prove me wrong" shifts the burden incorrectly.'],
  ['Justified true belief', 'The classic account of knowledge: you know P if you believe P, P is true, and you are justified in believing P.', 'You checked the locked door yourself, so you know it is locked.'],
  ['Fallibilism', 'The view that beliefs can be justified even if they are not absolutely certain. Confidence should track evidence.', 'You cannot prove with 100% certainty that the sun rises tomorrow, but the evidence justifies planning for it.'],
  ['Epistemology', 'The branch of philosophy that studies knowledge, belief, justification, and the sources and limits of knowledge.', 'What makes a belief justified: perception, reason, testimony, or memory?'],
  ['Metaphysics', 'The study of the fundamental nature of reality: existence, objects, properties, identity, time, and modality.', 'What makes a ship the same ship after every plank is replaced?'],
  ['Ontology', 'The study of what exists and the categories of existing things, such as particulars, universals, concrete, and abstract objects.', 'Does a theory of numbers commit us to the existence of abstract objects?'],
  ['Counterfactual', 'A claim about what would have happened if something had been different. Central to testing causation and modal claims.', 'If the fuse had not been pulled, the lights would have stayed on.'],
  ['Necessary and sufficient conditions', 'A necessary condition must hold for the outcome; a sufficient condition guarantees the outcome. The same factor can be one, both, or neither.', 'Oxygen is necessary for fire but not sufficient; oxygen, fuel, and heat together are sufficient.'],
  ['Speech act', 'An utterance that does something, such as asserting, promising, ordering, or asking. Meaning includes what the speaker does with words.', '"I promise to return" does not just describe; it commits the speaker.'],
  ['Use and mention', 'Using a word talks about the world; mentioning a word talks about the word itself.', 'The dog barked uses "dog"; "dog" has three letters mentions it.'],
  ['Is-ought gap', 'Descriptive claims about what is do not by themselves entail normative claims about what ought to be. A bridging value premise is needed.', 'People have always fought does not entail people ought to fight.'],
  ['Steelmanning', 'Reconstructing an opponent\'s argument in its strongest and fairest form before responding to it.', 'State the best case for a policy before showing its flaw.'],
  ['Undercutting', 'Attacking the link between premises and conclusion rather than denying a premise or the conclusion directly.', 'Even if the study is accurate, it does not establish causation.'],
  ['Undermining', 'Attacking an argument by denying or discrediting one of its premises.', 'The cited statistics were later revised downward.'],
  ['Rebuttal', 'Presenting reasons for the opposite of an argument\'s conclusion, or directly defeating the conclusion.', 'The policy reduced employment overall, so it did not improve the economy.'],
  ['Weighing', 'Comparing competing arguments by strength of support, scope of impact, and relevance to the central question.', 'Even if your exception is real, the policy affects millions, so the broader impact outweighs it.'],
];
const POWER_TERMS = [
  ['Powerscaling', 'The structured comparison of characters or entities by feats, abilities, context, and agreed rules.', 'Specify versions, canon, speed rules, and win conditions before the match.'],
  ['Attack potency', 'How much damage an attack can deal, even if focused on a small area.', 'A concentrated beam that destroys a planet has planet-level attack potency.'],
  ['Durability', 'The level of force or ability an entity can withstand without being defeated.', 'A character who survives a city-destroying blast has high durability.'],
  ['Hax', 'Special abilities that bypass ordinary strength and speed comparisons, such as time stop or reality warping.', 'A time-freeze ability can defeat a physically stronger opponent.'],
  ['Speed equalization', 'A common debate rule that makes both characters equal in speed so other abilities can be compared.', 'With speed equalized, reaction time and skill become the focus.'],
  ['Chain scaling', 'Inferring A\'s power from a sequence such as A beat B and B beat C. Valid only with careful context.', 'A beat B in speed, but that says little about A against C\'s hax.'],
  ['Outlier', 'A feat or statement that strongly conflicts with the rest of a character\'s consistent portrayal.', 'One comedic panel should not outweigh dozens of serious feats.'],
  ['Composite', 'A character combining feats and abilities from different versions, canons, or games.', 'A composite character might mix manga, anime, and game abilities.'],
  ['Canon', 'The official body of material treated as authoritative for a character or setting.', 'Anime-only filler may or may not count depending on the agreed canon.'],
  ['No Limits Fallacy', 'Claiming that a being has no limit simply because no limit has been shown.', '"He never struggled, so he can do anything" is a no-limits fallacy.'],
  ['Tier', 'A conventional label for a range of power, such as wall level or planet level. Tiers summarize feats; they do not replace them.', 'Always attach the supporting feat and the tiering system used.'],
  ['Scaling chain validity', 'The principle that each link in a powerscaling chain must be relevant: same version, comparable conditions, and a relevant ability.', 'A beating B in one form may not transfer to a different form or arena.'],
];

export function libraryEntries() {
  const entries = [];
  for (const f of FALLACIES) {
    entries.push({ id: `fallacy-${f.id}`, category: 'Fallacies', title: f.name, subtitle: f.aka?.length ? `Also called: ${f.aka.join(', ')}` : f.category, body: f.definition, why: f.why, example: f.example, counter: f.counter, tags: [f.category, 'fallacy', ...(f.aka || [])] });
  }
  for (const r of INFERENCE_RULES) {
    entries.push({ id: `rule-${r.id}`, category: 'Inference Rules', title: r.name, subtitle: r.form, body: r.plain, example: r.example, why: r.invalidLookalike, counter: 'Check the direction of the rule before applying it.', tags: ['logic', 'rule', 'form'] });
  }
  for (const [title, body, example] of CONCEPTS) {
    entries.push({ id: `concept-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, category: 'Philosophy & Logic', title, subtitle: 'Core concept', body, example, why: 'Use precise concepts to diagnose arguments instead of trading labels.', counter: 'Ask which concept is at issue and test the argument against its definition.', tags: ['concept', 'philosophy', 'debate'] });
  }
  for (const [title, body, example] of POWER_TERMS) {
    entries.push({ id: `power-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, category: 'Powerscaling', title, subtitle: 'Powerscaling term', body, example, why: 'Powerscaling disputes are usually disputes about evidence, context, and rules.', counter: 'Ask for the feat, the version, and the assumptions behind the number.', tags: ['powerscaling', 'tier', 'feat'] });
  }
  const examples = [
    ['Modus Ponens in real life', 'P1: If the library closes at six, we cannot study there after six. P2: The library closes at six and it is after six. C: We cannot study there now. The form is valid: P → Q, P, therefore Q.', 'The conditional guarantees the conclusion once the antecedent is affirmed.'],
    ['Valid but unsound', 'P1: All mammals live on land. P2: Whales are mammals. C: Whales live on land. Valid form, but P1 is false because whales are mammals that live in water.', 'Valid form does not guarantee true premises.'],
    ['Affirming the consequent', 'P1: If the road is icy, traffic slows. P2: Traffic is slow. C: The road is icy. Invalid: construction or an accident could also slow traffic.', 'Other causes of Q defeat the inference to P.'],
    ['Straw man in a debate', 'Speaker A: "We should reduce some school testing." Speaker B: "A wants to abolish all assessment." Speaker B attacks a claim A never made.', 'Restate the actual position before replying.'],
    ['Ad hominem', 'P1: My opponent has bad taste in music. C: His budget argument is wrong.', 'Facts about a person do not refute their argument by themselves.'],
    ['Quantifier shift', 'P1: Every student has a locker. C: There is one locker that belongs to every student.', '∀x∃y does not imply ∃y∀x. The locker may vary with the student.'],
    ['No limits fallacy', 'P1: No one has shown that character X has a maximum strength. C: Character X has infinite strength.', 'Absence of a shown limit is not positive evidence of unlimited power.'],
  ];
  for (const [t, b, e] of examples) entries.push({ id: `example-${t.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, category: 'Argument Examples', title: t, subtitle: 'Worked example', body: b, example: e, why: 'Spot the pattern, then state the defect precisely.', counter: 'Explain the defect, then answer the strongest fair version of the argument.', tags: ['example', 'practice'] });
  return entries;
}

export const JARGON = JARGON_TERMS;

export function jargonTranslate(query) {
  const q = String(query || '').toLowerCase().trim();
  if (!q) return [];
  return JARGON.filter((j) => j.term.toLowerCase().includes(q) || q.includes(j.term.toLowerCase()) || j.plain.toLowerCase().includes(q)).slice(0, 8);
}

export const ACHIEVEMENTS = [
  { id: 'first-steps', title: 'First Steps at the Podium', description: 'Master your first lesson.', icon: 'medal', tier: 'bronze', metric: 'lessonsMastered', goal: 1 },
  { id: 'foundation-scholar', title: 'Foundation Scholar', description: 'Master 3 lessons.', icon: 'star', tier: 'silver', metric: 'lessonsMastered', goal: 3 },
  { id: 'logician', title: 'Order of the Logician', description: 'Master 8 lessons.', icon: 'scale', tier: 'gold', metric: 'lessonsMastered', goal: 8 },
  { id: 'dean-of-debate', title: 'Dean of Debate', description: 'Master all 18 core lessons.', icon: 'crown', tier: 'platinum', metric: 'lessonsMastered', goal: 18 },
  { id: 'quiz-ace', title: 'Quiz Ace', description: 'Pass 5 lesson quizzes at 75% or higher.', icon: 'check', tier: 'bronze', metric: 'quizPasses', goal: 5 },
  { id: 'fallacy-hunter', title: 'Fallacy Hunter', description: 'Analyze 3 arguments in the Debate Analyzer.', icon: 'search', tier: 'bronze', metric: 'debatesAnalyzed', goal: 3 },
  { id: 'rebuttal-ready', title: 'Rebuttal Ready', description: 'Generate 5 responses.', icon: 'zap', tier: 'silver', metric: 'responsesGenerated', goal: 5 },
  { id: 'speed-demon', title: 'Speed Demon', description: 'Fire 3 Speed Blitz responses.', icon: 'gauge', tier: 'silver', metric: 'speedBlitz', goal: 3 },
  { id: 'arena-rookie', title: 'Arena Rookie', description: 'Finish your first practice debate.', icon: 'swords', tier: 'bronze', metric: 'practiceFinished', goal: 1 },
  { id: 'arena-gladiator', title: 'Arena Gladiator', description: 'Finish 5 practice debates.', icon: 'shield', tier: 'gold', metric: 'practiceFinished', goal: 5 },
  { id: 'board-architect', title: 'Board Architect', description: 'Save 3 whiteboard diagrams.', icon: 'pen', tier: 'silver', metric: 'diagramsSaved', goal: 3 },
  { id: 'triple-threat', title: 'Triple Threat', description: 'Complete all daily challenges on 3 different days.', icon: 'flame', tier: 'gold', metric: 'dailyCompletions', goal: 3 },
  { id: 'powerscaler-initiate', title: 'Scaling Initiate', description: 'Master your first Powerscaling lesson.', icon: 'zap', tier: 'bronze', metric: 'powerscalingMastered', goal: 1 },
  { id: 'fiction-debater', title: 'Fiction Debater', description: 'Master 10 lessons in the Fiction Debater Pack.', icon: 'swords', tier: 'gold', metric: 'fictionDebaterMastered', goal: 10 },
  { id: 'powerscaler-graduate', title: 'PowerScaler Graduate', description: 'Master all 24 lessons in the PowerScaler Pack.', icon: 'shield', tier: 'platinum', metric: 'powerscalingMastered', goal: 24 },
  { id: 'philosophy-explorer', title: 'Philosophy Explorer', description: 'Master 5 lessons in the Philosophy Track.', icon: 'book', tier: 'silver', metric: 'philosophyMastered', goal: 5 },
  { id: 'philosophy-sage', title: 'Philosophy Sage', description: 'Master 25 lessons across the Philosophy Track.', icon: 'crown', tier: 'platinum', metric: 'philosophyMastered', goal: 25 },
];

const PHIL_BRANCHES = ['Metaphysics', 'Ethics', 'Political Philosophy', 'Philosophy of Mind', 'Philosophy of Language', 'Philosophy of Religion', 'Aesthetics', 'Philosophy of Science', 'Rhetoric'];

export function computeUserStats(userId) {
  const count = (sql, ...p) => get(sql, userId, ...p)?.n || 0;
  const lessonsMastered = count("SELECT COUNT(*) AS n FROM progress WHERE user_id = ? AND status = 'mastered'");
  const lessonsLearning = count("SELECT COUNT(*) AS n FROM progress WHERE user_id = ? AND status = 'learning'");
  const quizPasses = count("SELECT COUNT(*) AS n FROM progress WHERE user_id = ? AND quiz_score >= 75");
  const debatesAnalyzed = count("SELECT COUNT(*) AS n FROM debates WHERE user_id = ? AND kind = 'analysis'");
  const responsesGenerated = count("SELECT COUNT(*) AS n FROM debates WHERE user_id = ? AND kind = 'generation'");
  const speedBlitz = count("SELECT COUNT(*) AS n FROM debates WHERE user_id = ? AND kind = 'generation' AND result_json LIKE '%\"speedBlitz\":true%'");
  const practiceFinished = count("SELECT COUNT(*) AS n FROM practice_sessions WHERE user_id = ? AND status = 'completed'");
  const diagramsSaved = count('SELECT COUNT(*) AS n FROM diagrams WHERE user_id = ?');
  const savedItems = count('SELECT COUNT(*) AS n FROM saved_items WHERE user_id = ?');
  const dailyCompletions = count("SELECT COUNT(DISTINCT substr(created_at,1,10)) AS n FROM activity_log WHERE user_id = ? AND type = 'daily_complete'");
  const aiMessages = count('SELECT COUNT(*) AS n FROM conversations WHERE user_id = ?');
  let streak = 0;
  const doneDays = new Set(all("SELECT DISTINCT substr(created_at,1,10) AS d FROM activity_log WHERE user_id = ? AND type = 'daily_complete'", userId).map((r) => r.d));
  const d = new Date();
  for (let i = 0; i < 366; i++) {
    const key = d.toISOString().slice(0, 10);
    if (doneDays.has(key)) { streak++; d.setUTCDate(d.getUTCDate() - 1); }
    else if (i === 0) { d.setUTCDate(d.getUTCDate() - 1); }
    else break;
  }
  const totalLessons = get("SELECT COUNT(*) AS n FROM lessons WHERE status = 'published'")?.n || 18;
  const powerscalingMastered = count("SELECT COUNT(*) AS n FROM progress p JOIN lessons l ON l.id = p.lesson_id WHERE p.user_id = ? AND p.status = 'mastered' AND l.branch = 'Powerscaling'");
  const powerscalingTotal = get("SELECT COUNT(*) AS n FROM lessons WHERE status = 'published' AND branch = 'Powerscaling'")?.n || 0;
  const fictionIds = PACKS.find((p) => p.id === 'fiction-debater')?.lessons || [];
  const fictionDebaterMastered = fictionIds.length
    ? (get(`SELECT COUNT(*) AS n FROM progress WHERE user_id = ? AND status = 'mastered' AND lesson_id IN (${fictionIds.map(() => '?').join(',')})`, userId, ...fictionIds)?.n || 0)
    : 0;
  const philosophyMastered = get(`SELECT COUNT(*) AS n FROM progress p JOIN lessons l ON l.id = p.lesson_id WHERE p.user_id = ? AND p.status = 'mastered' AND l.branch IN (${PHIL_BRANCHES.map(() => '?').join(',')})`, userId, ...PHIL_BRANCHES)?.n || 0;
  return { lessonsMastered, lessonsLearning, totalLessons, quizPasses, debatesAnalyzed, responsesGenerated, speedBlitz, practiceFinished, diagramsSaved, savedItems, dailyCompletions, aiMessages, streak, powerscalingMastered, powerscalingTotal, fictionDebaterMastered, philosophyMastered };
}

export function getAchievements(userId) {
  const stats = computeUserStats(userId);
  const existing = Object.fromEntries(all('SELECT achievement_id, unlocked_at FROM achievements WHERE user_id = ?', userId).map((r) => [r.achievement_id, r.unlocked_at]));
  const out = ACHIEVEMENTS.map((a) => {
    const current = Math.min(stats[a.metric] || 0, a.goal);
    const done = current >= a.goal;
    let unlockedAt = existing[a.id] || null;
    if (done && !unlockedAt) {
      unlockedAt = now();
      try {
        dbModule.run('INSERT OR IGNORE INTO achievements(user_id, achievement_id, unlocked_at) VALUES (?, ?, ?)', userId, a.id, unlockedAt);
        logActivity(userId, 'achievement_unlocked', a.title);
      } catch { /* ignore */ }
    }
    return { ...a, unlocked: Boolean(unlockedAt), unlockedAt, current, progress: Math.round((current / a.goal) * 100) };
  });
  return { achievements: out, stats, unlockedCount: out.filter((a) => a.unlocked).length, total: out.length };
}

// small indirection keeps imports tidy and avoids top-level circulars in tests
import * as dbModule from './db.js';
function requireDb() { return dbModule; }

const CHALLENGE_POOL = [
  { id: 'analyze-one', title: 'Put an argument on the table', description: 'Run one argument through the Debate Analyzer.', goal: 1, types: ['debate_analyzed'], reward: 30 },
  { id: 'fire-a-rebuttal', title: 'Sharpen your pen', description: 'Generate one rebuttal in the Response Generator.', goal: 1, types: ['response_generated'], reward: 25 },
  { id: 'blitz-drill', title: 'Speed Blitz drill', description: 'Generate one Speed Blitz response.', goal: 1, types: ['speed_blitz'], reward: 30 },
  { id: 'teach-it-back', title: 'Teach the professor', description: 'Pass one Teach Back or Application response in a lesson.', goal: 1, types: ['teachback_passed', 'application_passed'], reward: 35 },
  { id: 'quiz-pass', title: 'Quiz champion', description: 'Pass one lesson quiz at 75% or higher.', goal: 1, types: ['quiz_passed'], reward: 25 },
  { id: 'arena-spar', title: 'Sparring rounds', description: 'Send two replies in the Practice Arena.', goal: 2, types: ['practice_round'], reward: 30 },
  { id: 'map-the-board', title: 'Map it out', description: 'Save one diagram or argument.', goal: 1, types: ['diagram_saved', 'argument_saved'], reward: 25 },
  { id: 'finish-a-bout', title: 'Finish the bout', description: 'Complete and judge one Practice Arena debate.', goal: 1, types: ['practice_finished'], reward: 40 },
];

export function getDailyChallenges(userId) {
  const day = today();
  const dayNum = Math.floor(new Date(`${day}T00:00:00Z`).getTime() / 86400000);
  const chosen = [];
  for (let i = 0; i < 3; i++) chosen.push(CHALLENGE_POOL[(dayNum + i * 3) % CHALLENGE_POOL.length]);
  const rows = all("SELECT type, COUNT(*) AS n FROM activity_log WHERE user_id = ? AND substr(created_at,1,10) = ? GROUP BY type", userId, day);
  const counts = Object.fromEntries(rows.map((r) => [r.type, r.n]));
  const list = chosen.map((c) => {
    const have = c.types.reduce((n, t) => n + (counts[t] || 0), 0);
    const progress = Math.min(have, c.goal);
    return { id: c.id, title: c.title, description: c.description, progress, goal: c.goal, done: progress >= c.goal, reward: c.reward };
  });
  const allDone = list.every((c) => c.done);
  let newlyCompleted = false;
  if (allDone) {
    const already = get("SELECT 1 AS x FROM activity_log WHERE user_id = ? AND type = 'daily_complete' AND substr(created_at,1,10) = ?", userId, day);
    if (!already) { logActivity(userId, 'daily_complete', day); newlyCompleted = true; }
  }
  return { date: day, challenges: list, allDone, newlyCompleted, streak: computeUserStats(userId).streak };
}
