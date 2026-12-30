import {
  Home, GraduationCap, Map, PenTool, ScanSearch, Sparkles, Radio, Swords, BookOpen, FolderOpen, History, Trophy, User, Settings, Layers, Zap, Gauge, Timer, Flame, Lightbulb, Award, Compass,
} from 'lucide-react';

export interface NavEntry {
  to: string;
  label: string;
  icon: typeof Home;
  desktopTag?: boolean;
}

export const NAV: NavEntry[] = [
  { to: '/home', label: 'Home', icon: Home },
  { to: '/learn', label: 'Learn', icon: GraduationCap },
  { to: '/packs', label: 'Lesson Packs', icon: Layers },
  { to: '/teachmap', label: 'Teach Map', icon: Map },
  { to: '/whiteboard', label: 'Whiteboard', icon: PenTool },
  { to: '/review', label: 'Review Hub', icon: Lightbulb },
  { to: '/skill-quiz', label: 'Skill Quiz', icon: Gauge },
  { to: '/rapid-fire', label: 'Rapid Fire', icon: Flame },
  { to: '/big100', label: 'Big 100', icon: Award },
  { to: '/logic-lab', label: 'Logic Lab', icon: Compass },
  { to: '/timer', label: 'Debate Timer', icon: Timer },
  { to: '/analyzer', label: 'Debate Analyzer', icon: ScanSearch },
  { to: '/generator', label: 'Response Generator', icon: Sparkles },
  { to: '/powerscaling', label: 'Scaling Lab', icon: Zap },
  { to: '/live', label: 'Live Debate', icon: Radio, desktopTag: true },
  { to: '/practice', label: 'Practice Arena', icon: Swords },
  { to: '/library', label: 'Knowledge Library', icon: BookOpen },
  { to: '/arguments', label: 'My Arguments', icon: FolderOpen },
  { to: '/history', label: 'Debate History', icon: History },
  { to: '/achievements', label: 'Achievements', icon: Trophy },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/settings', label: 'Settings', icon: Settings },
];
