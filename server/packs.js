// Curated learning packs ("lesson plans"). Every pack points at real lessons,
// so progress is computed from the same progress rows as the Teach Map.
import { EXTRA_PACKS } from './packs-extra.js';

export const PACKS = [
  {
    id: 'powerscaler',
    category: 'Scaling',
    title: 'PowerScaler Pack',
    shortTitle: 'PowerScaler',
    tagline: 'Everything you need to scale feats, argue matchups, and write fair verdicts.',
    description: 'A complete 24-lesson plan for power scalers and fiction debaters. Start with evidence and context, learn the numbers behind feats, then master abilities, equalization, rebuttals, and full matchup verdicts. Each lesson has a whiteboard, a quiz, a teach-back, and a debate application.',
    level: 'All levels',
    hours: 4,
    icon: 'zap',
    tone: 'violet',
    featured: true,
    keywords: ['scaling', 'powerscaling', 'power scaler', 'powerscaler', 'fiction debate', 'feats', 'calcs', 'tier', 'matchup', 'verdict', 'vs battle'],
    lessons: [
      'powerscaling-foundations', 'feats-statements-and-scaling', 'canon-keys-and-composites', 'context-conditions-and-amps',
      'attack-potency-and-destruction', 'outliers-anti-feats-consistency', 'scaling-chains-and-transitivity', 'fiction-burden-of-proof',
      'energy-joules-and-tnt', 'kinetic-energy-feats', 'pixel-scaling-and-size', 'speed-travel-combat-reaction',
      'durability-stamina-and-regen', 'strength-lifting-and-range', 'tier-ladders-and-limits', 'dimensional-and-cosmology-scaling',
      'hax-and-resistances', 'ability-interaction-and-equalization', 'intelligence-skill-and-battle-iq', 'fiction-debate-formats',
      'cross-verse-rules-and-verse-equalization', 'fallacies-in-scaling', 'challenging-calcs-and-rebuttals', 'writing-matchup-verdicts',
    ],
    modules: [
      {
        id: 'read-the-feat', title: 'Read the Feat',
        blurb: 'Learn what counts as evidence, which version of a character is in play, and when a big showing is really an outlier.',
        skills: ['Label feats, statements, and interpretations', 'Fix canon, keys, and composite rules', 'Test outliers, anti-feats, and scaling chains'],
        lessons: [
          'powerscaling-foundations', 'feats-statements-and-scaling', 'canon-keys-and-composites', 'context-conditions-and-amps',
          'attack-potency-and-destruction', 'outliers-anti-feats-consistency', 'scaling-chains-and-transitivity', 'fiction-burden-of-proof',
        ],
      },
      {
        id: 'check-the-numbers', title: 'Check the Numbers',
        blurb: 'Turn dramatic scenes into checkable numbers with energy, speed, pixel scaling, and tier anchors.',
        skills: ['Convert joules and TNT units', 'Estimate kinetic energy with honest ranges', 'Measure with pixels and avoid perspective traps'],
        lessons: [
          'energy-joules-and-tnt', 'kinetic-energy-feats', 'pixel-scaling-and-size', 'speed-travel-combat-reaction',
          'durability-stamina-and-regen', 'strength-lifting-and-range', 'tier-ladders-and-limits', 'dimensional-and-cosmology-scaling',
        ],
      },
      {
        id: 'win-the-verdict', title: 'Win the Verdict',
        blurb: 'Handle special abilities, cross-verse rules, and fallacies, then write a verdict that holds up under review.',
        skills: ['Test hax by its conditions and counters', 'Apply equalization rules evenly', 'Rebutt calcs fairly and write confident verdicts'],
        lessons: [
          'hax-and-resistances', 'ability-interaction-and-equalization', 'intelligence-skill-and-battle-iq', 'fiction-debate-formats',
          'cross-verse-rules-and-verse-equalization', 'fallacies-in-scaling', 'challenging-calcs-and-rebuttals', 'writing-matchup-verdicts',
        ],
      },
    ],
    outcomes: [
      'Set version, rules, and win condition for any matchup',
      'Tell attack potency apart from destructive capacity and area',
      'Convert feats into joules, tons of TNT, and speed units',
      'Run and audit kinetic energy and pixel scaling calculations',
      'Explain outliers, chains, hax, resistances, and equalization cleanly',
      'Write a structured verdict with win paths and honest confidence',
    ],
    plan: [
      { stage: 'Days 1–2', title: 'Learn the language', focus: 'Foundations, evidence, canon, and keys', task: 'Read the first three lessons and write a one-line definition of version, rules, and win condition.', lessons: ['powerscaling-foundations', 'feats-statements-and-scaling', 'canon-keys-and-composites'] },
      { stage: 'Days 3–5', title: 'Read feats like a judge', focus: 'Context, potency, outliers, chains, and burden of proof', task: 'For each lesson, find one debate claim online and label the evidence or flaw in it.', lessons: ['context-conditions-and-amps', 'attack-potency-and-destruction', 'outliers-anti-feats-consistency', 'scaling-chains-and-transitivity', 'fiction-burden-of-proof'] },
      { stage: 'Days 6–9', title: 'Check the numbers', focus: 'Energy, kinetic energy, pixels, speed, durability, tiers, cosmology', task: 'Open the Scaling Lab and reproduce one energy result and one speed result with stated inputs.', lessons: ['energy-joules-and-tnt', 'kinetic-energy-feats', 'pixel-scaling-and-size', 'speed-travel-combat-reaction', 'durability-stamina-and-regen', 'strength-lifting-and-range', 'tier-ladders-and-limits', 'dimensional-and-cosmology-scaling'] },
      { stage: 'Days 10–12', title: 'Master abilities and debate rules', focus: 'Hax, layers, equalization, intelligence, formats, and fallacies', task: 'Rewrite one sloppy matchup opinion as a clear ruleset with two win paths.', lessons: ['hax-and-resistances', 'ability-interaction-and-equalization', 'intelligence-skill-and-battle-iq', 'fiction-debate-formats', 'cross-verse-rules-and-verse-equalization', 'fallacies-in-scaling'] },
      { stage: 'Days 13–14', title: 'Final bout', focus: 'Rebuttals and full verdict writing', task: 'Build a verdict in the Verdict Builder, copy it as Markdown, and check it against the verdict template.', lessons: ['challenging-calcs-and-rebuttals', 'writing-matchup-verdicts'] },
    ],
    checklist: [
      'I can state the version, ruleset, and win condition before arguing.',
      'I label evidence as a feat, statement, or interpretation.',
      'I keep strengths and weaknesses tied to the same key and canon.',
      'I separate attack potency from destructive capacity and area.',
      'I can convert joules, tons, kilotons, megatons, and gigatons of TNT.',
      'I state mass and speed inputs when I estimate kinetic energy.',
      'I check perspective and depth before trusting a pixel measurement.',
      'I test hax by activation, range, duration, resistances, and win condition.',
      'I can write a verdict with both win paths and a confidence level.',
    ],
    tools: [
      { label: 'Feat Calculator', to: '/powerscaling?tab=calc', note: 'Kinetic energy, TNT, speed, and pixel scaling.' },
      { label: 'Tier Ladder', to: '/powerscaling?tab=tiers', note: 'Approximate energy bands from street feats to cosmic scales.' },
      { label: 'Verdict Builder', to: '/powerscaling?tab=verdict', note: 'Compare two fighters and copy a clean Markdown verdict.' },
      { label: 'Field Guide', to: '/powerscaling?tab=guide', note: 'Searchable glossary of scaling and fiction debate terms.' },
    ],
  },
  {
    id: 'fiction-debater',
    category: 'Logic & Debate',
    title: 'Fiction Debater Pack',
    shortTitle: 'Fiction Debater',
    tagline: 'Argue fictional matchups with clean logic, solid evidence, and fair rules.',
    description: 'A 14-lesson plan that combines core argument skills with the fiction-debate essentials: evidence, canon, burden of proof, hax, equalization, fallacies, and verdict writing. Ideal if you want to debate matchups online and be taken seriously.',
    level: 'Beginner to advanced',
    hours: 2.5,
    icon: 'swords',
    tone: 'red',
    keywords: ['fiction', 'debate', 'matchup', 'vs', 'versus', 'argue', 'rebuttal', 'fallacy'],
    lessons: [
      'argument-structure', 'validity-and-soundness', 'fallacies-and-counterexamples',
      'feats-statements-and-scaling', 'canon-keys-and-composites', 'fiction-burden-of-proof', 'outliers-anti-feats-consistency', 'scaling-chains-and-transitivity',
      'durability-stamina-and-regen', 'hax-and-resistances', 'ability-interaction-and-equalization', 'fiction-debate-formats',
      'fallacies-in-scaling', 'writing-matchup-verdicts',
    ],
    modules: [
      {
        id: 'argue-cleanly', title: 'Argue Cleanly',
        blurb: 'The core logic that keeps a fiction debate from turning into noise.',
        skills: ['Reconstruct claims and premises', 'Separate validity from truth', 'Spot fallacies and answer them'],
        lessons: ['argument-structure', 'validity-and-soundness', 'fallacies-and-counterexamples'],
      },
      {
        id: 'prepare-evidence', title: 'Prepare the Evidence',
        blurb: 'Feats, statements, canon, burden of proof, outliers, and chains.',
        skills: ['Rank evidence fairly', 'Keep feats tied to the right key', 'Use scaling chains only when they hold'],
        lessons: ['feats-statements-and-scaling', 'canon-keys-and-composites', 'fiction-burden-of-proof', 'outliers-anti-feats-consistency', 'scaling-chains-and-transitivity'],
      },
      {
        id: 'survive-the-clash', title: 'Survive the Clash',
        blurb: 'Durability, hax, ability interaction, and the rules of the match.',
        skills: ['Test hax and resistances', 'Compare layers and activation speed', 'Set a fair ruleset and win condition'],
        lessons: ['durability-stamina-and-regen', 'hax-and-resistances', 'ability-interaction-and-equalization', 'fiction-debate-formats'],
      },
      {
        id: 'close-the-round', title: 'Close the Round',
        blurb: 'Name the flaws and deliver a verdict the judge can follow.',
        skills: ['Identify scaling fallacies', 'Weigh win paths and state confidence'],
        lessons: ['fallacies-in-scaling', 'writing-matchup-verdicts'],
      },
    ],
    outcomes: [
      'Open a fiction debate with a clear ruleset and win condition',
      'Answer “hax beats power” with conditions and evidence',
      'Spot no-limits claims, cherry-picking, and broken chains',
      'Write a short verdict with win paths and confidence',
    ],
    plan: [
      { stage: 'Stage 1', title: 'Logic warm-up', focus: 'Argument structure, validity, and fallacies', task: 'Rebuild one matchup argument you have seen online as numbered premises.', lessons: ['argument-structure', 'validity-and-soundness', 'fallacies-and-counterexamples'] },
      { stage: 'Stage 2', title: 'Build the evidence file', focus: 'Feats, canon, burden, outliers, chains', task: 'Pick two fictional characters and list their best feat, statement, and anti-feat with sources.', lessons: ['feats-statements-and-scaling', 'canon-keys-and-composites', 'fiction-burden-of-proof', 'outliers-anti-feats-consistency', 'scaling-chains-and-transitivity'] },
      { stage: 'Stage 3', title: 'Debate the clash', focus: 'Hax, interaction, and formats', task: 'Write a ruleset and list one win path for each fighter.', lessons: ['durability-stamina-and-regen', 'hax-and-resistances', 'ability-interaction-and-equalization', 'fiction-debate-formats'] },
      { stage: 'Stage 4', title: 'Deliver the verdict', focus: 'Fallacies and verdict writing', task: 'Write a full verdict in the Verdict Builder and mark your confidence.', lessons: ['fallacies-in-scaling', 'writing-matchup-verdicts'] },
    ],
    checklist: [
      'I state the ruleset and win condition before debating.',
      'I label feats, statements, and calculations correctly.',
      'I put the burden of proof on the person making the claim.',
      'I test hax by its conditions and the opponent’s resistances.',
      'I answer the strongest version of the opponent’s argument.',
      'I end with a clear verdict and honest confidence.',
    ],
    tools: [
      { label: 'Verdict Builder', to: '/powerscaling?tab=verdict', note: 'Draft and copy a structured matchup verdict.' },
      { label: 'Field Guide', to: '/powerscaling?tab=guide', note: 'Search scaling and debate terms.' },
      { label: 'Debate Analyzer', to: '/analyzer', note: 'Check an argument’s premises and fallacies.' },
    ],
  },
  {
    id: 'logic-sprint',
    category: 'Logic & Debate',
    title: 'Logic Sprint Pack',
    shortTitle: 'Logic Sprint',
    tagline: 'An eight-lesson sprint through arguments, validity, and formal logic.',
    description: 'A focused plan for building the core reasoning skills behind every debate: argument structure, validity, truth tables, natural deduction, and fallacies. Great first plan for new students.',
    level: 'Beginner',
    hours: 1.5,
    icon: 'scale',
    tone: 'blue',
    keywords: ['logic', 'sprint', 'beginner', 'validity', 'deduction', 'starter'],
    lessons: ['argument-structure', 'premises-and-conclusions', 'rules-of-inference', 'validity-and-soundness', 'propositional-logic', 'truth-tables', 'natural-deduction', 'fallacies-and-counterexamples'],
    modules: [
      {
        id: 'build-the-argument', title: 'Build the Argument',
        blurb: 'Find the claim, the reasons, and the rules that connect them.',
        skills: ['Reconstruct arguments fairly', 'Use basic inference rules', 'Tell validity from truth'],
        lessons: ['argument-structure', 'premises-and-conclusions', 'rules-of-inference', 'validity-and-soundness'],
      },
      {
        id: 'test-the-form', title: 'Test the Form',
        blurb: 'Put arguments into symbols, test them, and name common errors.',
        skills: ['Translate to propositional logic', 'Check with truth tables', 'Write natural deduction proofs'],
        lessons: ['propositional-logic', 'truth-tables', 'natural-deduction', 'fallacies-and-counterexamples'],
      },
    ],
    outcomes: ['Reconstruct any argument as premises and a conclusion', 'Test validity with truth tables and short proofs', 'Name common fallacies and counterexamples'],
    plan: [
      { stage: 'Days 1–2', title: 'Arguments first', focus: 'Structure, premises, and inference rules', task: 'Write one everyday argument and identify its premises and conclusion.', lessons: ['argument-structure', 'premises-and-conclusions', 'rules-of-inference'] },
      { stage: 'Days 3–4', title: 'Validity and symbols', focus: 'Validity, propositional logic, truth tables', task: 'Translate two conditional sentences into symbols.', lessons: ['validity-and-soundness', 'propositional-logic', 'truth-tables'] },
      { stage: 'Days 5–6', title: 'Proofs and pitfalls', focus: 'Natural deduction and fallacies', task: 'Complete one natural deduction proof and find a fallacy in a headline.', lessons: ['natural-deduction', 'fallacies-and-counterexamples'] },
    ],
    checklist: ['I can separate premises from conclusions.', 'I can explain validity without mentioning truth.', 'I can build a truth table for a simple argument.', 'I can name three fallacies with examples.', 'I can finish a short natural deduction proof.'],
    tools: [{ label: 'Field Guide', to: '/powerscaling?tab=guide', note: 'Search key terms.' }],
  },
  {
    id: 'epistemology',
    category: 'Philosophy',
    title: 'Epistemology Pack',
    shortTitle: 'Epistemology',
    tagline: 'A ten-lesson plan on knowledge, justification, and doubt.',
    description: 'Explore what it takes to know something. This plan covers the classic analysis of knowledge, Gettier problems, foundationalism, coherentism, reliabilism, skepticism, and modern topics such as disagreement and epistemic luck.',
    level: 'Intermediate',
    hours: 2,
    icon: 'book',
    tone: 'gold',
    keywords: ['epistemology', 'knowledge', 'justification', 'gettier', 'skepticism', 'philosophy'],
    lessons: ['knowledge-and-justification', 'gettier-problems', 'foundationalism', 'coherentism', 'evidentialism', 'reliabilism', 'skepticism', 'contextualism', 'testimony-and-disagreement', 'epistemic-luck'],
    modules: [
      {
        id: 'shape-of-knowledge', title: 'The Shape of Knowledge',
        blurb: 'Justified true belief, Gettier cases, and the main theories of justification.',
        skills: ['Define knowledge and justification', 'Explain Gettier counterexamples', 'Compare foundationalism and coherentism'],
        lessons: ['knowledge-and-justification', 'gettier-problems', 'foundationalism', 'coherentism', 'evidentialism'],
      },
      {
        id: 'challenges-and-responses', title: 'Challenges and Responses',
        blurb: 'Reliabilism, skepticism, context, testimony, and luck.',
        skills: ['Explain externalist justification', 'State the skeptic’s challenge fairly', 'Discuss disagreement and epistemic luck'],
        lessons: ['reliabilism', 'skepticism', 'contextualism', 'testimony-and-disagreement', 'epistemic-luck'],
      },
    ],
    outcomes: ['Explain the justified true belief account and its problems', 'Compare internalist and externalist theories', 'Discuss skepticism and disagreement with precision'],
    plan: [
      { stage: 'Days 1–3', title: 'What is knowledge?', focus: 'JTB, Gettier, and justification', task: 'Write a Gettier-style case of your own and explain why it fails the JTB analysis.', lessons: ['knowledge-and-justification', 'gettier-problems', 'foundationalism', 'coherentism', 'evidentialism'] },
      { stage: 'Days 4–7', title: 'Sources and limits', focus: 'Reliabilism, skepticism, context', task: 'Compare how an evidentialist and a reliabilist judge the same belief.', lessons: ['reliabilism', 'skepticism', 'contextualism', 'testimony-and-disagreement', 'epistemic-luck'] },
    ],
    checklist: ['I can state the JTB account and one objection to it.', 'I can explain the difference between internalist and externalist justification.', 'I can give a fair statement of skepticism.', 'I can explain why testimony raises epistemic questions.', 'I can define epistemic luck with an example.'],
    tools: [],
  },
  ...EXTRA_PACKS,
];

export function findPack(id) {
  return PACKS.find((p) => p.id === id) || null;
}

// Combine static pack definitions with live lesson summaries and the user's progress.
export function buildPackPayload(pack, summaries) {
  const byId = new Map(summaries.map((s) => [s.id, s]));
  const packIndexById = new Map(pack.lessons.map((id, i) => [id, i + 1]));
  const lessonItems = pack.lessons.map((id) => byId.get(id)).filter(Boolean).map((s) => ({ ...s, packIndex: packIndexById.get(s.id) || 0 }));
  const total = lessonItems.length;
  const mastered = lessonItems.filter((l) => l.progress?.status === 'mastered').length;
  const learning = lessonItems.filter((l) => l.progress?.status === 'learning').length;
  const started = lessonItems.some((l) => l.progress?.status && l.progress.status !== 'not_started');
  const nextRaw = lessonItems.find((l) => l.progress?.status !== 'mastered' && !l.locked)
    || lessonItems.find((l) => l.progress?.status !== 'mastered')
    || lessonItems[0] || null;
  const brief = (l) => (l ? { id: l.id, title: l.title, packIndex: l.packIndex, locked: Boolean(l.locked), status: l.progress?.status || 'not_started', difficulty: l.difficulty } : null);
  const modules = pack.modules.map((m, i) => {
    const items = m.lessons.map((id) => byId.get(id)).filter(Boolean).map((s) => {
      const pi = packIndexById.get(s.id) || 0;
      return { id: s.id, title: s.title, subtitle: s.subtitle, difficulty: s.difficulty, branch: s.branch, branchColor: s.branchColor, duration: s.duration, stepsCount: s.stepsCount, packIndex: pi, locked: Boolean(s.locked), status: s.progress?.status || 'not_started', progress: s.progress };
    });
    const done = items.filter((l) => l.status === 'mastered').length;
    return { id: m.id, index: i + 1, title: m.title, blurb: m.blurb, skills: m.skills || [], total: items.length, mastered: done, percent: items.length ? Math.round((done / items.length) * 100) : 0, lessons: items };
  });
  // Glossary flashcards collected from the lessons in this pack (unique by term).
  const seenTerms = new Set();
  const terms = [];
  for (const l of lessonItems) {
    for (const g of (l.glossary || [])) {
      if (!g || !g.term || seenTerms.has(g.term.toLowerCase())) continue;
      seenTerms.add(g.term.toLowerCase());
      terms.push({ term: g.term, plain: g.plain, lessonId: l.id, lessonTitle: l.title });
    }
  }
  const plan = (pack.plan || []).map((p, i) => ({
    index: i + 1, stage: p.stage, title: p.title, focus: p.focus, task: p.task,
    lessons: (p.lessons || []).map((id) => brief(byId.get(id))).filter(Boolean),
  }));
  return {
    id: pack.id, title: pack.title, shortTitle: pack.shortTitle || pack.title, tagline: pack.tagline, description: pack.description,
    level: pack.level, hours: pack.hours, icon: pack.icon || 'book', tone: pack.tone || 'blue', featured: Boolean(pack.featured),
    category: pack.category || 'General', thinkers: pack.thinkers || [], drills: pack.drills || [], terms: terms.slice(0, 60),
    keywords: pack.keywords || [],
    total, mastered, learning, started, percent: total ? Math.round((mastered / total) * 100) : 0, isComplete: total > 0 && mastered === total,
    nextLesson: brief(nextRaw), firstLessonId: lessonItems[0]?.id || null,
    lessons: lessonItems.map((l) => ({ ...l, brief: undefined })), modules, outcomes: pack.outcomes || [], plan, checklist: pack.checklist || [], tools: pack.tools || [],
  };
}
