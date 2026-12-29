import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react';
import { get, post, put } from '../lib/api';
import { Announcement, PublicConfig, ToastMessage, User, UserSettings } from '../types';

interface AppContextValue {
  user: User | null;
  settings: UserSettings | null;
  config: PublicConfig | null;
  announcements: Announcement[];
  loading: boolean;
  toasts: ToastMessage[];
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string, displayName: string) => Promise<{ recoveryCode: string; notice: string }>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<{ user: User; settings: UserSettings } | null>;
  refreshConfig: () => Promise<PublicConfig | null>;
  switchMode: (mode: 'student' | 'owner' | 'developer') => Promise<string>;
  saveSettings: (patch: Partial<UserSettings>) => Promise<UserSettings>;
  chooseSkillLevel: (level: 'beginner' | 'intermediate' | 'advanced') => Promise<{ message: string; unlockedCount: number }>;
  toast: (text: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: number) => void;
  refreshAnnouncements: () => Promise<Announcement[]>;
  heartbeat: (path: string, device: 'web' | 'mobile' | 'desktop') => Promise<void>;
}

const Ctx = createContext<AppContextValue | null>(null);
export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppProvider');
  return v;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastId = useRef(1);

  const dismissToast = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  const toast = useCallback((text: string, type: ToastMessage['type'] = 'info') => {
    const id = toastId.current++;
    setToasts((list) => [...list.slice(-3), { id, text, type }]);
    window.setTimeout(() => dismissToast(id), type === 'error' ? 6500 : 4200);
  }, [dismissToast]);

  const refreshConfig = useCallback(async () => {
    try { const c = await get<PublicConfig>('/api/config/public'); setConfig(c); return c; } catch { return null; }
  }, []);
  const refreshMe = useCallback(async () => {
    try {
      const d = await get<{ user: User; settings: UserSettings }>('/api/auth/me');
      setUser(d.user); setSettings(d.settings); return d;
    } catch { return null; }
  }, []);
  const refreshAnnouncements = useCallback(async () => {
    try {
      const d = await get<{ announcements: Announcement[] }>('/api/announcements/active');
      const list = Array.isArray(d.announcements) ? d.announcements : [];
      setAnnouncements(list); return list;
    } catch { return []; }
  }, []);
  const heartbeat = useCallback(async (path: string, device: 'web' | 'mobile' | 'desktop') => {
    try {
      const d = await post<{ announcements?: Announcement[] }>('/api/presence/heartbeat', { path, device });
      if (Array.isArray(d.announcements)) setAnnouncements(d.announcements);
    } catch { /* presence is best effort */ }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const d = await get<{ user: User; settings: UserSettings }>('/api/auth/me');
        if (cancelled) return;
        setUser(d.user); setSettings(d.settings);
        try { const c = await get<PublicConfig>('/api/config/public'); if (!cancelled) setConfig(c); } catch { /* ignore */ }
      } catch { /* not signed in */ }
      finally { if (!cancelled) setLoading(false); }
    })();
    const onUnauth = () => { setUser(null); setSettings(null); setAnnouncements([]); };
    window.addEventListener('louie:unauthorized', onUnauth);
    return () => { cancelled = true; window.removeEventListener('louie:unauthorized', onUnauth); };
  }, []);

  const afterAuth = useCallback(async () => {
    const d = await refreshMe();
    try { const c = await get<PublicConfig>('/api/config/public'); setConfig(c); } catch { /* ignore */ }
    void refreshAnnouncements();
    return d;
  }, [refreshMe, refreshAnnouncements]);

  useEffect(() => {
    if (!user) { setAnnouncements([]); return; }
    void refreshAnnouncements();
  }, [user, refreshAnnouncements]);

  const login = useCallback(async (username: string, password: string) => {
    await post('/api/auth/login', { username, password });
    const d = await afterAuth();
    if (!d) throw new Error('Signed in, but the profile could not be loaded.');
  }, [afterAuth]);

  const register = useCallback(async (username: string, password: string, displayName: string) => {
    const d = await post<{ recoveryCode: string; notice: string }>('/api/auth/register', { username, password, displayName });
    await afterAuth();
    return d;
  }, [afterAuth]);

  const logout = useCallback(async () => {
    try { await post('/api/presence/leave', {}); } catch { /* ignore */ }
    try { await post('/api/auth/logout', {}); } catch { /* ignore */ }
    setUser(null); setSettings(null); setAnnouncements([]);
  }, []);

  const switchMode = useCallback(async (mode: 'student' | 'owner' | 'developer') => {
    const d = await post<{ settings: UserSettings; message: string }>('/api/mode', { mode });
    setSettings((prev) => ({ ...(prev as UserSettings), ...d.settings }));
    return d.message;
  }, []);

  const saveSettings = useCallback(async (patch: Partial<UserSettings>) => {
    const body: any = {};
    if (patch.difficulty !== undefined) body.difficulty = patch.difficulty;
    if (patch.voiceEnabled !== undefined) body.voiceEnabled = patch.voiceEnabled;
    if (patch.speechRate !== undefined) body.speechRate = patch.speechRate;
    if (patch.voicePitch !== undefined) body.voicePitch = patch.voicePitch;
    const d = await put<{ settings: UserSettings }>('/api/settings', body);
    setSettings(d.settings);
    return d.settings;
  }, []);

  const chooseSkillLevel = useCallback(async (level: 'beginner' | 'intermediate' | 'advanced') => {
    const d = await post<{ settings: UserSettings; message: string; unlockedCount: number }>('/api/skill-level', { level });
    setSettings(d.settings);
    return { message: d.message, unlockedCount: d.unlockedCount };
  }, []);

  const value = useMemo<AppContextValue>(() => ({ user, settings, config, announcements, loading, toasts, login, register, logout, refreshMe, refreshConfig, switchMode, saveSettings, chooseSkillLevel, toast, dismissToast, refreshAnnouncements, heartbeat }), [user, settings, config, announcements, loading, toasts, login, register, logout, refreshMe, refreshConfig, switchMode, saveSettings, chooseSkillLevel, toast, dismissToast, refreshAnnouncements, heartbeat]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
