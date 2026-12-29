// Builds an "Infinity lesson": four board steps, three-question quiz, teach-back, and application.
// Each branch gets its own accent color on the Teach Map and whiteboard.
import { C } from './curriculum-kit.js';
import { buildLogicLesson } from './logic-lesson-builder.js';

const BRANCH_STYLE = {
  Logic: { branch: 'Logic', color: C.blue },
  Philosophy: { branch: 'Philosophy', color: C.gold },
  Powerscaling: { branch: 'Powerscaling', color: C.violet },
  Metaphysics: { branch: 'Metaphysics', color: C.pink },
  Ethics: { branch: 'Ethics', color: C.emerald },
  'Political Philosophy': { branch: 'Political Philosophy', color: C.orange },
  'Philosophy of Mind': { branch: 'Philosophy of Mind', color: C.sky },
  'Philosophy of Language': { branch: 'Philosophy of Language', color: C.teal },
  'Philosophy of Religion': { branch: 'Philosophy of Religion', color: C.sun },
  Aesthetics: { branch: 'Aesthetics', color: C.fuchsia },
  'Philosophy of Science': { branch: 'Philosophy of Science', color: C.science },
  Rhetoric: { branch: 'Rhetoric', color: C.coral },
};

export function buildInfinityLesson(def) {
  const style = BRANCH_STYLE[String(def.branch || 'Logic')] || BRANCH_STYLE.Logic;
  return buildLogicLesson({
    branch: style.branch,
    branchColor: style.color,
    difficulty: 'intermediate',
    duration: 10,
    ...def,
    branch: style.branch,
    branchColor: style.color,
  });
}
