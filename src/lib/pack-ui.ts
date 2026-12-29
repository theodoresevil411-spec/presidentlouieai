import { Zap, Swords, Scale, BookOpen, Layers, Eye, Heart, Landmark, Brain, MessageSquare, Sun, Palette, Atom, Mic, Search, Trophy, Cpu, Orbit } from 'lucide-react';

export interface PackLesson {
  id: string; title: string; subtitle?: string; description?: string; difficulty: string; branch?: string; branchColor?: string;
  duration?: number; stepsCount?: number; concepts?: string[]; packIndex: number; locked: boolean; status?: string;
  progress?: { status?: string; quizScore?: number; teachbackScore?: number; applicationScore?: number };
  [key: string]: any;
}
export interface PackBrief { id: string; title: string; packIndex: number; locked: boolean; status: string; difficulty: string; }
export interface PackModule {
  id: string; index: number; title: string; blurb: string; skills: string[]; total: number; mastered: number; percent: number; lessons: PackLesson[];
}
export interface PackPlanStage {
  index: number; stage: string; title: string; focus: string; task: string; lessons: PackBrief[];
}
export interface PackTool { label: string; to: string; note: string; }
export interface PackThinker { name: string; idea: string; }
export interface PackDrill { title: string; prompt: string; }
export interface PackTerm { term: string; plain: string; lessonId?: string; lessonTitle?: string; }
export interface PackData {
  id: string; title: string; shortTitle: string; tagline: string; description: string; level: string; hours: number; icon: string; tone: string;
  featured: boolean; keywords: string[]; total: number; mastered: number; learning: number; started: boolean; percent: number; isComplete: boolean;
  nextLesson: PackBrief | null; firstLessonId: string | null; lessons: PackLesson[]; modules: PackModule[]; outcomes: string[];
  plan: PackPlanStage[]; checklist: string[]; tools: PackTool[];
  category?: string; thinkers?: PackThinker[]; drills?: PackDrill[]; terms?: PackTerm[];
}

export const PACK_ICONS: Record<string, any> = {
  zap: Zap, swords: Swords, scale: Scale, book: BookOpen, layers: Layers,
  eye: Eye, heart: Heart, landmark: Landmark, brain: Brain, message: MessageSquare,
  sun: Sun, palette: Palette, atom: Atom, mic: Mic, search: Search, trophy: Trophy,
  cpu: Cpu, orbit: Orbit,
};

export const PACK_TONES: Record<string, { color: string; soft: string; grad: string }> = {
  violet: { color: '#a78bfa', soft: 'rgba(167,139,250,.16)', grad: 'linear-gradient(135deg, rgba(167,139,250,.28), rgba(77,141,255,.14) 55%, rgba(8,18,35,.4))' },
  red: { color: '#ff5d68', soft: 'rgba(255,77,90,.15)', grad: 'linear-gradient(135deg, rgba(255,77,90,.24), rgba(242,193,78,.10) 55%, rgba(8,18,35,.4))' },
  blue: { color: '#5b97ff', soft: 'rgba(77,141,255,.16)', grad: 'linear-gradient(135deg, rgba(77,141,255,.26), rgba(70,217,232,.10) 55%, rgba(8,18,35,.4))' },
  gold: { color: '#f2c14e', soft: 'rgba(242,193,78,.15)', grad: 'linear-gradient(135deg, rgba(242,193,78,.24), rgba(255,120,90,.10) 55%, rgba(8,18,35,.4))' },
  pink: { color: '#f472b6', soft: 'rgba(244,114,182,.16)', grad: 'linear-gradient(135deg, rgba(244,114,182,.26), rgba(168,85,247,.12) 55%, rgba(8,18,35,.4))' },
  emerald: { color: '#34d399', soft: 'rgba(52,211,153,.16)', grad: 'linear-gradient(135deg, rgba(52,211,153,.24), rgba(45,212,191,.10) 55%, rgba(8,18,35,.4))' },
  orange: { color: '#fb923c', soft: 'rgba(251,146,60,.16)', grad: 'linear-gradient(135deg, rgba(251,146,60,.26), rgba(244,114,182,.10) 55%, rgba(8,18,35,.4))' },
  sky: { color: '#60a5fa', soft: 'rgba(96,165,250,.16)', grad: 'linear-gradient(135deg, rgba(96,165,250,.26), rgba(45,212,191,.10) 55%, rgba(8,18,35,.4))' },
  teal: { color: '#2dd4bf', soft: 'rgba(45,212,191,.16)', grad: 'linear-gradient(135deg, rgba(45,212,191,.24), rgba(52,211,153,.10) 55%, rgba(8,18,35,.4))' },
  fuchsia: { color: '#e879f9', soft: 'rgba(232,121,249,.16)', grad: 'linear-gradient(135deg, rgba(232,121,249,.26), rgba(244,114,182,.12) 55%, rgba(8,18,35,.4))' },
  science: { color: '#38bdf8', soft: 'rgba(56,189,248,.16)', grad: 'linear-gradient(135deg, rgba(56,189,248,.26), rgba(77,141,255,.12) 55%, rgba(8,18,35,.4))' },
  coral: { color: '#f87171', soft: 'rgba(248,113,113,.16)', grad: 'linear-gradient(135deg, rgba(248,113,113,.26), rgba(251,146,60,.10) 55%, rgba(8,18,35,.4))' },
  yellow: { color: '#facc15', soft: 'rgba(250,204,21,.16)', grad: 'linear-gradient(135deg, rgba(250,204,21,.24), rgba(251,146,60,.10) 55%, rgba(8,18,35,.4))' },
};

export function toneOf(pack: { tone?: string }) {
  return PACK_TONES[pack.tone || 'blue'] || PACK_TONES.blue;
}

export function statusOf(l: { status?: string; progress?: { status?: string } }): string {
  return l.status || l.progress?.status || 'not_started';
}

export function diffTone(d: string): 'green' | 'gold' | 'red' {
  return d === 'beginner' ? 'green' : d === 'intermediate' ? 'gold' : 'red';
}

export function packPlanMarkdown(pack: PackData): string {
  const nl = String.fromCharCode(10);
  const lines: string[] = [];
  lines.push(`# ${pack.title} — Study Plan`);
  lines.push('');
  lines.push(pack.tagline);
  lines.push('');
  lines.push(`Lessons: ${pack.total} · Modules: ${pack.modules.length} · Time: about ${pack.hours} hours · Level: ${pack.level}`);
  lines.push('');
  lines.push('## Outcomes');
  for (const o of pack.outcomes) lines.push(`- ${o}`);
  lines.push('');
  lines.push('## Modules and lessons');
  for (const m of pack.modules) {
    lines.push('');
    lines.push(`### Module ${m.index}: ${m.title}`);
    lines.push(m.blurb);
    for (const l of m.lessons) lines.push(`${String(l.packIndex).padStart(2, '0')}. ${l.title} (${l.difficulty}, ~${l.duration || 10} min)`);
  }
  lines.push('');
  lines.push('## Schedule');
  for (const s of pack.plan) {
    lines.push('');
    lines.push(`### ${s.stage} — ${s.title}`);
    lines.push(`Focus: ${s.focus}`);
    lines.push(`Task: ${s.task}`);
    if (s.lessons.length) lines.push(`Lessons: ${s.lessons.map((l) => l.title).join('; ')}`);
  }
  lines.push('');
  lines.push('## Checklist');
  for (const c of pack.checklist) lines.push(`- [ ] ${c}`);
  lines.push('');
  lines.push('Generated by President Louie AI · Scaling Lab');
  return lines.join(nl);
}
