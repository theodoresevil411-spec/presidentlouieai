import m01 from './lessons-metaphysics-deep-01.js';
import m02 from './lessons-metaphysics-deep-02.js';
import m03 from './lessons-metaphysics-deep-03.js';
import m04 from './lessons-metaphysics-deep-04.js';
import m05 from './lessons-metaphysics-deep-05.js';
import m06 from './lessons-metaphysics-deep-06.js';
import m07 from './lessons-metaphysics-deep-07.js';
import m08 from './lessons-metaphysics-deep-08.js';

// Metaphysics Deep Dive: 32 lessons in a single ordered path.
// The order is the learning order: each lesson builds on the one before it.
const ALL = [...m01, ...m02, ...m03, ...m04, ...m05, ...m06, ...m07, ...m08];
const ids = (from, to) => ALL.slice(from, to).map((l) => l.id);

export const METAPHYSICS_DEEP = ALL;

export const METAPHYSICS_DEEP_MODULES = [
  {
    id: 'foundations-of-being',
    title: 'Foundations of Being',
    blurb: 'Start with what existence questions mean. Learn how theories carry commitments, how quantification works, and how abstract objects, universals, tropes, and relations fit into an inventory of reality.',
    skills: ['Identify a theory’s ontological commitments', 'Distinguish restricted absence from absolute nothingness', 'Compare realism, nominalism, tropes, and relational structure'],
    lessons: ids(0, 8),
  },
  {
    id: 'objects-and-parts',
    title: 'Objects, Essence, and Parts',
    blurb: 'Move from features to things. Examine what bears properties, what belongs to a thing’s essence, what keeps an object the same through change, and when parts compose a whole.',
    skills: ['Separate necessity from a thing’s essence', 'Explain persistence through growth and replacement', 'Distinguish parthood, membership, fusion, and composition'],
    lessons: ids(8, 14),
  },
  {
    id: 'modality-and-structure',
    title: 'Modality, Dependence, and Indeterminacy',
    blurb: 'Organize what could have been otherwise, then examine what depends on what. Study grounding, fundamentality, supervenience, emergence, regress, truthmaking, vagueness, and indeterminacy.',
    skills: ['Test possibility and necessity with alternatives', 'Separate causal history from grounding', 'Diagnose vagueness, regress, and claims of unsettled reality'],
    lessons: ids(14, 25),
  },
  {
    id: 'cause-time-and-agency',
    title: 'Cause, Time, and Agency',
    blurb: 'Apply the toolkit to nature and the self: causation, dispositions, laws, space and time, free will, and finally how competent deduction preserves knowledge.',
    skills: ['Distinguish causation from correlation and backup cases', 'Compare presentism, eternalism, and relationism about space', 'Explain why competent deduction preserves knowledge only with supported premises'],
    lessons: ids(25, 32),
  },
];

export default METAPHYSICS_DEEP;
