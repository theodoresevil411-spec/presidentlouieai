import argumentStructure from './lesson-argument-structure.js';
import premisesConclusions from './lesson-premises-conclusions.js';
import inferenceRules from './lesson-inference-rules.js';
import logic01 from './lessons-logic-01.js';
import logic02 from './lessons-logic-02.js';
import logic03 from './lessons-logic-03.js';
import logic04 from './lessons-logic-04.js';
import logic05 from './lessons-logic-05.js';
import logic06 from './lessons-logic-06.js';
import logic07 from './lessons-logic-07.js';
import logic08 from './lessons-logic-08.js';
import logic09 from './lessons-logic-09.js';
import logic10 from './lessons-logic-10.js';
import logic11 from './lessons-logic-11.js';
import logic12 from './lessons-logic-12.js';
import logic13 from './lessons-logic-13.js';
import logic14 from './lessons-logic-14.js';
import logic15 from './lessons-logic-15.js';
import logic16 from './lessons-logic-16.js';
import logic17 from './lessons-logic-17.js';
import logic18 from './lessons-logic-18.js';
import logic19 from './lessons-logic-19.js';
import infinity01 from './lessons-infinity-01.js';
import infinity02 from './lessons-infinity-02.js';
import infinity03 from './lessons-infinity-03.js';
import infinity04 from './lessons-infinity-04.js';
import infinity05 from './lessons-infinity-05.js';
import infinity06 from './lessons-infinity-06.js';
import infinity07 from './lessons-infinity-07.js';
import powerscaling01 from './lessons-powerscaling-01.js';
import powerscaling02 from './lessons-powerscaling-02.js';
import powerscaling03 from './lessons-powerscaling-03.js';
import metaphysicsLessons from './lessons-metaphysics.js';
import ethicsLessons from './lessons-ethics.js';
import politicalLessons from './lessons-political.js';
import mindLessons from './lessons-mind.js';
import languageLessons from './lessons-language.js';
import religionLessons from './lessons-religion.js';
import aestheticsLessons from './lessons-aesthetics.js';
import scienceLessons from './lessons-science.js';
import rhetoricLessons from './lessons-rhetoric.js';
import METAPHYSICS_DEEP from './lessons-metaphysics-deep.js';

// Teach Map order: one main path from simple to hardest.
// 1-11 Beginner: argument basics and first formal logic.
// 12-68 Intermediate: logical concepts, propositional methods, predicates, modal and applied logic, and core epistemology.
// 69-126 Advanced: predicate extensions, metatheory, proof systems, model theory, limits, nonclassical logic, pluralism, and advanced epistemology.
const MAIN_CURRICULUM = [
  ...argumentStructure, // 1: argument structure
  ...premisesConclusions, // 2: premises and conclusions
  ...inferenceRules, // 3: rules of inference
  logic01[0], // 4: propositions and sentences
  logic01[1], // 5: inference and entailment
  logic02[0], // 6: deduction
  logic02[1], // 7: induction
  logic02[2], // 8: abduction
  logic03[0], // 9: validity and soundness
  logic10[0], // 10: propositional logic
  logic10[1], // 11: truth tables
  logic04[0], // 12: necessary and sufficient conditions
  logic04[1], // 13: logical form
  logic03[2], // 14: truth and validity
  logic03[1], // 15: consistency and satisfiability
  logic04[2], // 16: syntax and semantics
  logic05[0], // 17: use and mention
  logic05[1], // 18: object language and metalanguage
  logic05[2], // 19: logical constants
  logic06[0], // 20: bivalence and excluded middle
  logic06[1], // 21: noncontradiction and explosion
  logic06[2], // 22: logical equivalence
  logic10[2], // 23: normal forms
  logic11[0], // 24: Boolean algebra
  logic11[1], // 25: functional completeness
  logic11[2], // 26: natural deduction
  logic12[0], // 27: semantic tableaux
  logic12[1], // 28: predicate logic
  logic12[2], // 29: quantifiers and relations
  logic07[1], // 30: fallacies and counterexamples
  logic07[2], // 31: informal logic
  logic08[0], // 32: inductive strength
  logic08[1], // 33: defeasible reasoning
  // Intermediate · Modal and applied logic (34-50)
  infinity01[0], // 34: modal logic
  infinity01[1], // 35: Kripke semantics
  infinity01[2], // 36: T, S4 and S5
  infinity01[3], // 37: quantified modal logic
  infinity01[4], // 38: counterpart theory
  infinity01[5], // 39: temporal logic
  infinity01[6], // 40: tense logic
  infinity01[7], // 41: deontic logic
  infinity01[8], // 42: epistemic logic
  infinity01[9], // 43: doxastic logic
  infinity02[0], // 44: dynamic logic
  infinity02[1], // 45: public announcement logic
  infinity02[2], // 46: conditional logics
  infinity02[3], // 47: counterfactual logics
  infinity02[4], // 48: nonmonotonic logic
  infinity02[5], // 49: default logic
  infinity02[6], // 50: defeasible logics
  // Intermediate · Core epistemology (51-68)
  infinity05[0], // 51: knowledge and justification
  infinity05[1], // 52: Gettier problems
  infinity05[2], // 53: foundationalism
  infinity05[3], // 54: coherentism
  infinity05[4], // 55: evidentialism
  infinity05[5], // 56: reliabilism
  infinity05[6], // 57: internalism and externalism
  infinity05[7], // 58: skepticism
  infinity05[8], // 59: contextualism
  infinity06[0], // 60: invariantism
  infinity06[1], // 61: defeaters
  infinity06[2], // 62: testimony and disagreement
  infinity06[3], // 63: a priori and a posteriori
  infinity06[4], // 64: analytic and synthetic
  infinity06[5], // 65: perception and knowledge
  infinity06[6], // 66: memory and knowledge
  infinity06[7], // 67: introspection
  infinity06[8], // 68: epistemic luck
  // Advanced · Predicate extensions and metatheory (69-91)
  logic13[0], // 69: identity and descriptions
  logic13[1], // 70: many-sorted logic
  logic13[2], // 71: second-order logic
  logic14[0], // 72: higher-order logic
  logic09[1], // 73: logical consequence
  logic07[0], // 74: countermodels and counterexamples
  logic14[1], // 75: Hilbert systems
  logic14[2], // 76: sequent calculus
  logic15[0], // 77: resolution and unification
  logic15[1], // 78: automated theorem proving
  logic15[2], // 79: proof theory
  logic16[0], // 80: cut elimination
  logic16[1], // 81: interpolation theorems
  logic16[2], // 82: soundness theorems
  logic17[0], // 83: completeness theorems
  logic17[1], // 84: model theory
  logic17[2], // 85: compactness
  logic18[0], // 86: Lowenheim-Skolem
  logic18[1], // 87: finite model theory
  logic18[2], // 88: computability theory
  logic19[0], // 89: decidability and undecidability
  logic19[1], // 90: Godel incompleteness
  logic19[2], // 91: Tarski undefinability
  // Advanced · Nonclassical and applied logic (92-110)
  infinity03[0], // 92: intuitionistic logic
  infinity03[1], // 93: constructive reasoning
  infinity03[2], // 94: many-valued logic
  infinity03[3], // 95: fuzzy logic
  infinity03[4], // 96: relevance logic
  infinity03[5], // 97: paraconsistent logic
  infinity03[6], // 98: dialetheism
  infinity03[7], // 99: free logic
  infinity03[8], // 100: substructural logics
  infinity03[9], // 101: linear logic
  infinity04[0], // 102: connexive logic
  infinity04[1], // 103: modal mu-calculus
  infinity04[2], // 104: description logics
  infinity04[3], // 105: hybrid logic
  infinity04[4], // 106: justification logic
  infinity04[5], // 107: probabilistic logic
  infinity04[6], // 108: quantum logic
  infinity04[7], // 109: team semantics
  infinity04[8], // 110: dependence logic
  // Advanced · Pluralism and philosophy of logic (111-113)
  logic08[2], // 111: logical pluralism
  logic09[0], // 112: logical monism
  logic09[2], // 113: philosophy of logic
  // Advanced · Epistemology (114-126)
  infinity07[0], // 114: infinitism
  infinity07[1], // 115: virtue epistemology
  infinity07[2], // 116: pragmatic encroachment
  infinity07[3], // 117: closure and transmission
  infinity07[4], // 118: sensitivity and safety
  infinity07[5], // 119: peer disagreement
  infinity07[6], // 120: social epistemology
  infinity07[7], // 121: epistemic injustice
  infinity07[8], // 122: epistemic normativity
  infinity07[9], // 123: epistemic permissivism
  infinity07[10], // 124: naturalized epistemology
  infinity07[11], // 125: Sellars and the Given
  infinity07[12], // 126: hinge epistemology
];

// Optional PowerScaler track (orders 127-150): 24 lessons in 3 modules of 8.
// It has its own prerequisite chain, starting fresh with the first lesson unlocked.
const POWERS_CURRICULUM = [
  ...powerscaling01, // 127-134: Read the Feat
  ...powerscaling02, // 135-142: Check the Numbers
  ...powerscaling03, // 143-150: Win the Verdict
];

// Optional Philosophy track (orders 151-195): 9 subjects x 5 lessons, all open from the start.
const PHIL_CURRICULUM = [
  ...metaphysicsLessons,
  ...ethicsLessons,
  ...politicalLessons,
  ...mindLessons,
  ...languageLessons,
  ...religionLessons,
  ...aestheticsLessons,
  ...scienceLessons,
  ...rhetoricLessons,
];

// Optional Metaphysics Deep Dive track (orders 196-227): 32 lessons in one ordered path.
// Lesson 1 is open; each lesson unlocks the next, from foundations to frontier topics.
const DEEP_CURRICULUM = METAPHYSICS_DEEP;

const MAP_COLUMNS_START_X = 500;
const MAP_TOP_Y = 48;
const MAP_COL_STEP = 210;
const MAP_ROW_STEP = 136;
const MAP_ROWS = 9;
const TRACK_ROWS = 4;
const DEEP_ROWS = 4;
const TRACK_START_X = 60;
const TRACK_START_Y = 48;
const PHIL_ROWS = 5;

// Main path (orders 3-126) is a winding 14 x 9 grid. Even columns run top to bottom;
// odd columns run bottom to top so each arrow is short.
// The optional track sits in its own winding 6 x 4 grid, starting at the top left.
export const CURRICULUM_VERSION = 11;
const mainLessons = MAIN_CURRICULUM.map((lesson, index) => {
  if (index < 2) return { ...lesson, track: 'main', trackIndex: null, order: index + 1 };
  const slot = index - 2;
  const col = Math.floor(slot / MAP_ROWS);
  const rowInCol = slot % MAP_ROWS;
  const row = col % 2 === 0 ? rowInCol : MAP_ROWS - 1 - rowInCol;
  const prev = MAIN_CURRICULUM[index - 1];
  return {
    ...lesson,
    track: 'main',
    trackIndex: null,
    order: index + 1,
    x: MAP_COLUMNS_START_X + col * MAP_COL_STEP,
    y: MAP_TOP_Y + row * MAP_ROW_STEP,
    prereqs: [prev.id],
  };
});
const trackLessons = POWERS_CURRICULUM.map((lesson, index) => {
  const col = Math.floor(index / TRACK_ROWS);
  const rowInCol = index % TRACK_ROWS;
  const row = col % 2 === 0 ? rowInCol : TRACK_ROWS - 1 - rowInCol;
  const prev = POWERS_CURRICULUM[index - 1];
  return {
    ...lesson,
    track: 'powerscaling',
    trackIndex: index + 1,
    order: MAIN_CURRICULUM.length + index + 1,
    x: TRACK_START_X + col * MAP_COL_STEP,
    y: TRACK_START_Y + row * MAP_ROW_STEP,
    prereqs: index ? [prev.id] : [],
  };
});
const philLessons = PHIL_CURRICULUM.map((lesson, index) => {
  const col = Math.floor(index / PHIL_ROWS);
  const rowInCol = index % PHIL_ROWS;
  const row = col % 2 === 0 ? rowInCol : PHIL_ROWS - 1 - rowInCol;
  return {
    ...lesson,
    track: 'philosophy',
    trackIndex: index + 1,
    order: MAIN_CURRICULUM.length + POWERS_CURRICULUM.length + index + 1,
    x: TRACK_START_X + col * MAP_COL_STEP,
    y: TRACK_START_Y + row * MAP_ROW_STEP,
    prereqs: [],
  };
});
const deepLessons = DEEP_CURRICULUM.map((lesson, index) => {
  const col = Math.floor(index / DEEP_ROWS);
  const rowInCol = index % DEEP_ROWS;
  const row = col % 2 === 0 ? rowInCol : DEEP_ROWS - 1 - rowInCol;
  const prev = DEEP_CURRICULUM[index - 1];
  return {
    ...lesson,
    track: 'metaphysics',
    trackIndex: index + 1,
    order: MAIN_CURRICULUM.length + POWERS_CURRICULUM.length + PHIL_CURRICULUM.length + index + 1,
    x: TRACK_START_X + col * MAP_COL_STEP,
    y: TRACK_START_Y + row * MAP_ROW_STEP,
    prereqs: index ? [prev.id] : [],
  };
});
export const CURRICULUM = [...mainLessons, ...trackLessons, ...philLessons, ...deepLessons];
export const CURRICULUM_BY_ID = Object.fromEntries(CURRICULUM.map((l) => [l.id, l]));

const BRANCH_DEFS = {
  Foundations: { name: 'Foundations', color: '#ff4d5a', description: 'Debate basics, argument structure, claims, and burden of proof.' },
  Logic: { name: 'Logic', color: '#4d8dff', description: 'Formal, propositional, predicate, and modal logic.' },
  Philosophy: { name: 'Philosophy', color: '#f2c14e', description: 'Knowledge, reality, causality, and language.' },
  Advanced: { name: 'Advanced', color: '#46d9e8', description: 'Maps, steelmen, attack types, and weighing.' },
  Powerscaling: { name: 'Powerscaling', color: '#a78bfa', description: 'Feats, context, tiers, and fair comparisons.' },
  Metaphysics: { name: 'Metaphysics', color: '#f472b6', description: 'Existence, identity, causation, and possibility.' },
  Ethics: { name: 'Ethics', color: '#34d399', description: 'Moral reasoning, duty, consequences, and virtue.' },
  'Political Philosophy': { name: 'Political Philosophy', color: '#fb923c', description: 'Justice, liberty, contracts, and civil disagreement.' },
  'Philosophy of Mind': { name: 'Philosophy of Mind', color: '#60a5fa', description: 'Mind, body, consciousness, and artificial minds.' },
  'Philosophy of Language': { name: 'Philosophy of Language', color: '#2dd4bf', description: 'Meaning, reference, speech acts, and framing.' },
  'Philosophy of Religion': { name: 'Philosophy of Religion', color: '#facc15', description: 'Arguments about God, evil, faith, and pluralism.' },
  Aesthetics: { name: 'Aesthetics', color: '#e879f9', description: 'Art, beauty, interpretation, and creativity.' },
  'Philosophy of Science': { name: 'Philosophy of Science', color: '#38bdf8', description: 'Method, evidence, paradigms, and models.' },
  Rhetoric: { name: 'Rhetoric', color: '#f87171', description: 'Persuasion, appeals, argument structure, and rebuttal.' },
};

// Only branches that have at least one seeded lesson appear on the Teach Map and catalog.
export const BRANCHES = [...new Set(CURRICULUM.map((l) => l.branch))].map((name) => BRANCH_DEFS[name] || { name, color: '#4d8dff', description: 'Lessons in this branch.' });
