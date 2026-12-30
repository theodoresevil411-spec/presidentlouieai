export type Mode = 'student' | 'owner' | 'developer';
export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export interface User {
  id: number; username: string; displayName: string; role: 'student' | 'owner'; active: boolean; createdAt: string; lastLogin?: string; isOwner: boolean;
}
export interface UserSettings {
  mode: Mode; difficulty: Difficulty; skillLevel?: Difficulty; skillChosen?: boolean; rankTier?: string | null; rankScore?: number | null; rankAt?: string | null; voiceEnabled: boolean; speechRate: number; voicePitch: number; theme: string; startLessonId?: string | null;
}
export interface SkillLevelOption {
  id: Difficulty; name: string; badge: string; tagline: string; description: string; unlocksCount: number;
}
export interface PublicConfig {
  version: string;
  ai: { enabled: boolean; provider: string; model: string; hasKey: boolean; available?: boolean; mode?: 'local' | 'ollama' | 'remote'; detail?: string };
  stt: { available: boolean; engine: string; localFallback: boolean; remote: boolean; note: string };
  features: Record<string, boolean>;
  whiteboard: { grid: boolean; snap: boolean; defaultColor: string; playbackSpeed: number };
  branches: { name: string; color: string; description: string }[];
  isDesktop: boolean; serverTime: string;
}

export interface WBElement {
  id: string; type: 'text' | 'rect' | 'ellipse' | 'line' | 'arrow' | 'path' | 'highlight' | string;
  x?: number; y?: number; x2?: number; y2?: number; w?: number; h?: number; points?: { x: number; y: number }[];
  text?: string; color?: string; fill?: string; width?: number; opacity?: number; size?: number; font?: string; weight?: number; radius?: number; align?: string; anim?: number;
  [key: string]: any;
}
export interface WBOp { type: 'add' | 'remove' | 'clear'; el?: WBElement; id?: string; [key: string]: any }
export interface WBView { zoom: number; panX: number; panY: number }
export interface WBFrame { elements: WBElement[]; label?: string; at?: string }

export interface LessonStep {
  title: string; narration: string; simpler: string; analogy: string; example: string; debate?: string; focus?: [string, string][]; ops: WBOp[];
}
export interface LessonProgress {
  status: 'not_started' | 'learning' | 'mastered'; quizScore: number; teachbackScore: number; applicationScore: number; attempts: number; startedAt?: string; masteredAt?: string;
}
export interface LessonSummary {
  id: string; title: string; subtitle: string; branch: string; branchColor: string; difficulty: Difficulty; description: string; order: number; x: number; y: number; status: string; stepsCount: number; duration: number; concepts: string[]; prereqs: string[]; progress: LessonProgress; locked: boolean;
}
export interface Lesson extends Omit<LessonSummary, 'stepsCount' | 'duration'> {
  version?: number; prereqTitles?: string[]; isDraftPreview?: boolean; isOwnerPreview?: boolean;
  content: {
    objectives: string[]; concepts?: string[]; glossary?: { term: string; plain: string }[]; steps: LessonStep[];
    quiz: { question: string; options: string[]; explain?: string }[];
    teachBack: { prompt: string }; application: { prompt: string };
  };
}

export interface ToastMessage { id: number; text: string; type?: 'success' | 'error' | 'info' | 'gold' }
export interface Announcement { id: string; message: string; level: 'info' | 'warning' | 'urgent'; createdAt: string; updatedAt?: string }

declare global {
  interface Window {
    louieDesktop?: {
      isDesktop: boolean; platform: string; version: string;
      toggleFloating: () => Promise<{ visible: boolean }>;
      minimize?: () => void; close?: () => void;
    };
    webkitSpeechRecognition?: any;
    SpeechRecognition?: any;
  }
}
