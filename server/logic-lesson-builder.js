// Builds a four-step philosophy/logic lesson from structured text.
// Every step gets a polished whiteboard designed by board-designer.js.
import { C, step, makeLesson } from './curriculum-kit.js';
import { designBoard } from './board-designer.js';

export function buildLogicLesson(def) {
  const { parts, source, ...rest } = def;
  const total = parts.length;
  const slot = Math.max(0, Number(rest.order || 3) - 3);
  const meta = {
    branch: 'Logic', branchColor: C.blue, difficulty: 'beginner', duration: 10,
    ...rest,
    x: rest.x ?? 500 + Math.floor(slot / 6) * 210,
    y: rest.y ?? 48 + (slot % 6) * 136,
  };
  const steps = parts.map((part, index) => step(
    part.title,
    part.text,
    part.simpler,
    part.analogy,
    part.example,
    `In a debate: ${part.debate}`,
    designBoard({ ...part, total }, index, meta),
    { focus: [] },
  ));
  return makeLesson({ ...meta, steps });
}
