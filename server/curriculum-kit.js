// Shared helpers for authoring whiteboard-synchronized lessons.
export const C = {
  red: '#ff4d5a', blue: '#4d8dff', white: '#f4f7ff', gold: '#f2c14e',
  green: '#42d392', cyan: '#46d9e8', muted: '#9db1d1', violet: '#a78bfa',
  pink: '#f472b6', emerald: '#34d399', orange: '#fb923c', sky: '#60a5fa', teal: '#2dd4bf',
  sun: '#facc15', fuchsia: '#e879f9', science: '#38bdf8', coral: '#f87171',
  ink: '#07111f', panel: 'rgba(77,141,255,0.08)', redPanel: 'rgba(255,77,90,0.10)',
  goldPanel: 'rgba(242,193,78,0.10)', greenPanel: 'rgba(66,211,146,0.10)', violetPanel: 'rgba(167,139,250,0.10)',
};

const newId = () => `el-${Math.random().toString(36).slice(2, 9)}-${Date.now().toString(36)}`;

export const txt = (x, y, text, o = {}) => ({
  id: newId(), type: 'text', x, y, text, color: o.color || C.white, size: o.size || 29,
  width: o.width || 480, font: o.font || 'body', weight: o.weight || 600,
  align: o.align || 'left', opacity: o.opacity ?? 1,
  ...(o.maxH ? { maxH: o.maxH } : {}), ...(o.lineHeight ? { lineHeight: o.lineHeight } : {}),
});
export const head = (text, o = {}) => txt(o.x ?? 64, o.y ?? 54, text, { size: o.size || 38, color: o.color || C.white, font: 'display', weight: 700, width: o.width || 820 });
export const rule = (x, y, w, color = C.blue) => ({ id: newId(), type: 'line', x, y, x2: x + w, y2: y, color, width: 4 });
export const line = (x, y, x2, y2, o = {}) => ({ id: newId(), type: 'line', x, y, x2, y2, color: o.color || C.muted, width: o.width || 3, opacity: o.opacity ?? 1, ...(o.dash ? { dash: o.dash } : {}) });
export const arrow = (x, y, x2, y2, o = {}) => ({ id: newId(), type: 'arrow', x, y, x2, y2, color: o.color || C.blue, width: o.width || 4 });
export const rect = (x, y, w, h, o = {}) => ({ id: newId(), type: 'rect', x, y, w, h, color: o.color || C.blue, fill: o.fill ?? C.panel, width: o.width ?? 2.5, radius: o.radius ?? 14, ...(o.stroke === false ? { stroke: false } : {}), ...(o.opacity !== undefined ? { opacity: o.opacity } : {}) });
export const ellipse = (x, y, w, h, o = {}) => ({ id: newId(), type: 'ellipse', x, y, w, h, color: o.color || C.blue, fill: o.fill ?? C.panel, width: o.width ?? 2.5, ...(o.stroke === false ? { stroke: false } : {}), ...(o.opacity !== undefined ? { opacity: o.opacity } : {}) });
export const highlight = (x, y, w, color = C.gold) => ({
  id: newId(), type: 'highlight', points: [{ x, y: y - 6 }, { x: x + w, y: y - 6 }], color, width: 26, opacity: 0.32,
});
export const pen = (points, color = C.red, width = 5) => ({ id: newId(), type: 'path', points, color, width, opacity: 1 });
export const A = (...items) => items.flat(4).map((el) => ({ type: 'add', el }));

export function step(title, narration, simpler, analogy, example, ...rest) {
  // Optional debate example: a string before the board ops.
  const debate = typeof rest[0] === 'string' ? rest.shift() : '';
  // Optional pointer hints: a trailing { focus: [[sentenceStart, targetText], ...] } object.
  const tail = rest[rest.length - 1];
  const focus = tail && !Array.isArray(tail) && typeof tail === 'object' && Array.isArray(tail.focus) ? rest.pop().focus : [];
  return { title, narration, simpler, analogy, example, debate, focus, ops: rest.flat(4) };
}

export const DEFAULT_QUIZ = (topic) => [
  {
    question: `Which statement best describes ${topic}?`,
    options: [
      'A rule that replaces reasons with confidence',
      'A tool for testing whether reasons actually support a claim',
      'A trick used only to win arguments',
      'A synonym for speaking loudly',
    ],
    answer: 1,
    explain: 'The topic is a tool for testing support, not a substitute for reasons or a trick.',
  },
  {
    question: 'What should a careful debater do first?',
    options: ['Insult the opponent', 'Ask what the claim means and what supports it', 'Change the subject', 'Repeat the conclusion'],
    answer: 1,
    explain: 'Clarify the claim and ask for its supporting reasons.',
  },
];

export function makeLesson(def) {
  return {
    subtitle: '',
    branchColor: C.blue,
    difficulty: 'beginner',
    duration: 10,
    description: '',
    concepts: [],
    objectives: [],
    ...def,
    content: {
      objectives: def.objectives || [],
      concepts: def.concepts || [],
      glossary: def.glossary || [],
      steps: def.steps,
      quiz: def.quiz || DEFAULT_QUIZ(def.title.toLowerCase()),
      teachBack: def.teachBack,
      application: def.application,
    },
  };
}
