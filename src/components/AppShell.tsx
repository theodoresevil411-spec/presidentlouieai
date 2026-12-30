import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Crown, Terminal, Command, Menu, X, LogOut, Send, ShieldCheck, ChevronRight, PanelTopOpen, Download, Megaphone, Search, Volume2, VolumeX,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandTitle, EagleEmblem } from './Logo';
import { LouieBadge } from './LouieCharacter';
import { Loading, Modal, Spinner } from './UI';
import { ErrorBoundary } from './ErrorBoundary';
import { post, get, cx, engineLabel, timeAgo } from '../lib/api';
import { DESKTOP_DOWNLOAD_URL, deviceKind, isMobileDevice } from '../lib/device';
import { NAV } from '../lib/navigation';
import { getUiSoundPrefs, setUiSoundPrefs, subscribeUiSoundPrefs, sfxClick } from '../lib/sfx';
import { CommandPalette } from './CommandPalette';

const QUICK_COMMANDS = ['/owner', '/startlesson', '/unlockall', '/resetprogress', '/addlesson ', '/publish', '/preview ', '/setdifficulty ', '/whitetest', '/aiconfig', '/users', '/system'];

function CommandConsole({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { refreshMe, refreshConfig, toast } = useApp();
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<any[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setPendingConfirm(null);
    setTimeout(() => inputRef.current?.focus(), 60);
    get('/api/commands/history').then((d) => setLog(d.history || [])).catch(() => {});
  }, [open]);

  const run = async (raw: string, confirm = false) => {
    const command = raw.trim(); if (!command || busy) return;
    setBusy(true);
    try {
      const res = await post('/api/commands', { command, confirm });
      setLog((prev) => [{ command, result: res.message, createdAt: new Date().toISOString(), error: res.error, ok: res.ok }, ...prev].slice(0, 30));
      setInput('');
      if (res.requiresConfirmation) { setPendingConfirm(command); toast(res.message, 'info'); return; }
      setPendingConfirm(null);
      toast(res.message, res.error ? 'error' : 'success');
      await refreshMe();
      const act = res.action;
      if (act?.type === 'navigate' && act.to) { onClose(); navigate(act.to); }
      else if (act?.type === 'refresh') { await refreshConfig(); }
    } catch (e: any) { toast(e.message || 'Command failed.', 'error'); }
    finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={<span className="row gap-8"><Command size={18} /> Owner Command Console</span>} wide>
      <p className="muted small mb-12">Real administrative commands for the authorized owner. They work in any mode. Type <code>/help</code> for the list. Commands that erase progress ask for confirmation.</p>
      <div className="quick-cmds">{QUICK_COMMANDS.map((c) => <button key={c} className="chip" onClick={() => { setInput(c); inputRef.current?.focus(); }}>{c.trim()}</button>)}</div>
      <form className="cmd-form" onSubmit={(e) => { e.preventDefault(); void run(input); }}>
        <span className="cmd-prefix">›</span>
        <input ref={inputRef} className="input cmd-input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="/startlesson modus-ponens" autoComplete="off" spellCheck={false} />
        <button className="btn btn-primary" disabled={busy || !input.trim()}>{busy ? <Spinner size={15} /> : <Send size={15} />} Run</button>
      </form>
      {pendingConfirm && (
        <div className="confirm-inline">
          <div><strong>Confirmation needed for <code>{pendingConfirm}</code></strong><div className="muted small">This action can erase learning progress. It cannot be undone.</div></div>
          <div className="row gap-8"><button className="btn btn-ghost btn-sm" onClick={() => setPendingConfirm(null)}>Cancel</button><button className="btn btn-danger btn-sm" disabled={busy} onClick={() => void run(pendingConfirm, true)}>Confirm and run</button></div>
        </div>
      )}
      <div className="cmd-log">
        {log.length === 0 && <div className="muted small">No commands run yet.</div>}
        {log.map((l, i) => (
          <div key={i} className={cx('cmd-entry', l.error && 'cmd-entry-error')}>
            <code>{l.command}</code>
            <span>{l.result}</span>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export function AppShell() {
  const { user, settings, config, announcements, heartbeat, switchMode, logout, toast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [modeBusy, setModeBusy] = useState<string | null>(null);
  const soundPrefs = useSyncExternalStore(subscribeUiSoundPrefs, getUiSoundPrefs, getUiSoundPrefs);
  const toggleInterfaceSounds = () => {
    const next = !soundPrefs.enabled;
    setUiSoundPrefs({ enabled: next });
    if (next) sfxClick();
    toast(next ? 'Interface sounds on.' : 'Interface sounds off.', 'info');
  };
  const isOwner = user?.role === 'owner';
  const mode = settings?.mode || 'student';
  const isDesktop = Boolean(window.louieDesktop?.isDesktop);
  const isMobile = isMobileDevice();
  const firstLesson = config?.ai;
  const [dismissed, setDismissed] = useState<string[]>(() => {
    try { const raw = JSON.parse(window.localStorage.getItem('louie_dismissed_announcements') || '[]'); return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : []; } catch { return []; }
  });
  const visibleAnnouncements = (announcements || []).filter((a) => !dismissed.includes(a.id));
  const dismissAnnouncement = (id: string) => {
    setDismissed((prev) => {
      const next = Array.from(new Set([...prev, id])).slice(-60);
      try { window.localStorage.setItem('louie_dismissed_announcements', JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  // Ctrl+K (or Cmd+K) opens the quick-jump palette from any page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Presence heartbeat: tells the owner who is online and brings in new announcements.
  useEffect(() => {
    if (!user) return;
    const beat = () => { void heartbeat(`${location.pathname}${location.search}`, deviceKind()); };
    beat();
    const timer = window.setInterval(beat, 45000);
    const onWake = () => { if (document.visibilityState === 'visible') beat(); };
    const onPageHide = () => { try { navigator.sendBeacon('/api/presence/leave'); } catch { /* ignore */ } };
    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('focus', onWake);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('focus', onWake);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [user?.id, location.pathname, location.search, heartbeat]);

  const changeMode = async (m: 'student' | 'owner' | 'developer') => {
    if (m === mode || modeBusy) return;
    setModeBusy(m);
    try {
      const msg = await switchMode(m);
      toast(msg, 'success');
      if (m === 'owner') navigate('/owner');
      else if (m === 'developer') navigate('/developer');
      else if (location.pathname.startsWith('/owner') || location.pathname.startsWith('/developer')) navigate('/home');
    } catch (e: any) { toast(e.message || 'Could not switch mode.', 'error'); }
    finally { setModeBusy(null); }
  };

  const toggleFloating = async () => {
    try { const r = await window.louieDesktop?.toggleFloating?.(); if (r) toast(r.visible ? 'Floating Louie opened.' : 'Floating Louie hidden.', 'info'); }
    catch { toast('Could not open the floating assistant.', 'error'); }
  };

  return (
    <div className="app-shell">
      <aside className={cx('sidebar', mobileOpen && 'open')}>
        <div className="sidebar-brand">
          <PresidentialSealBig />
          <BrandTitle size={19} compact />
          <div className="sidebar-tagline">Debate University</div>
        </div>
        <div className="sidebar-scroll">
          <nav className="nav-list" aria-label="Main navigation">
            <div className="nav-section-label">Academy</div>
            {NAV.slice(0, 10).map((n) => <NavItem key={n.to} item={n} isDesktop={isDesktop} isMobile={isMobile} />)}
            <div className="nav-section-label">Debate Tools</div>
            {NAV.slice(10, 16).map((n) => <NavItem key={n.to} item={n} isDesktop={isDesktop} isMobile={isMobile} />)}
            <div className="nav-section-label">Workspace</div>
            {NAV.slice(16).map((n) => <NavItem key={n.to} item={n} isDesktop={isDesktop} isMobile={isMobile} />)}
            {isOwner && (
              <>
                <div className="nav-section-label owner-label"><Crown size={12} /> Owner Access</div>
                <NavLink to="/owner" className={({ isActive }) => cx('nav-item owner-item', isActive && 'active')}><Crown size={17} /><span>Owner Panel</span><span className="nav-lock">OWNER</span></NavLink>
                <NavLink to="/developer" className={({ isActive }) => cx('nav-item owner-item dev', isActive && 'active')}><Terminal size={17} /><span>Developer Mode</span><span className="nav-lock">DEV</span></NavLink>
              </>
            )}
          </nav>
        </div>
        <div className="sidebar-foot">
          {!isDesktop && (isMobile ? (
            <div className="sidebar-download disabled" title="Open this website on a Windows computer to download the desktop app.">
              <Download size={16} />
              <div><div className="tiny strong">Desktop App</div><div className="tiny muted">For Windows PCs only</div></div>
            </div>
          ) : (
            <a className="sidebar-download" href={DESKTOP_DOWNLOAD_URL} download title="Download the Windows desktop app">
              <Download size={16} />
              <div><div className="tiny strong">Download Desktop App</div><div className="tiny muted">Windows PC · ZIP file</div></div>
            </a>
          ))}
          <div className="sidebar-ai">
            <span className={cx('status-dot', firstLesson?.enabled && firstLesson?.available ? 'online' : 'offline')} />
            <div title={firstLesson?.detail || ''}><div className="tiny strong">{firstLesson?.enabled && firstLesson?.available ? (firstLesson.mode === 'ollama' ? 'Ollama Online' : 'AI Provider Ready') : 'Local Engine'}</div><div className="tiny muted">{firstLesson?.enabled && firstLesson?.available ? `${firstLesson.provider} · ${firstLesson.model}` : 'Local reasoning fallback'}</div></div>
          </div>
          <div className="sidebar-user">
            <LouieBadge size={34} />
            <div className="grow min0"><div className="strong small ellipsis">{user?.displayName}</div><div className="tiny muted">@{user?.username}</div></div>
            <button className="icon-btn" title="Sign out" onClick={() => { void logout(); navigate('/'); }}><LogOut size={16} /></button>
          </div>
        </div>
      </aside>
      {mobileOpen && <div className="sidebar-overlay" onClick={() => setMobileOpen(false)} />}

      <div className="main-col">
        <header className="topbar">
          <button className="icon-btn mobile-menu" onClick={() => setMobileOpen((v) => !v)} aria-label="Toggle menu">{mobileOpen ? <X size={20} /> : <Menu size={20} />}</button>
          <div className="topbar-brand"><BrandTitle size={27} /></div>
          <div className="grow" />
          <div className="topbar-actions">
            <button type="button" className="btn btn-ghost btn-sm cmdk-trigger" onClick={() => setPaletteOpen(true)} title="Quick jump to any page or lesson (Ctrl+K)"><Search size={15} /><span className="hide-sm">Quick jump</span><kbd className="kbd hide-sm">Ctrl K</kbd></button>
            <button type="button" className="icon-btn sound-quick" onClick={toggleInterfaceSounds} title={soundPrefs.enabled ? 'Interface sounds are on. Click to mute.' : 'Interface sounds are muted. Click to turn on.'} aria-pressed={soundPrefs.enabled}>{soundPrefs.enabled ? <Volume2 size={17} /> : <VolumeX size={17} />}</button>
            {isDesktop && (
              <button className="btn btn-ghost btn-sm desktop-only-btn" onClick={toggleFloating} title="Open the floating assistant"><PanelTopOpen size={15} /><span className="hide-sm">Floating Louie</span></button>
            )}
            {isOwner && (
              <button className="btn btn-ghost btn-sm cmd-btn" onClick={() => setCmdOpen(true)} title="Owner command console"><Command size={15} /><span className="hide-sm">Commands</span></button>
            )}
            {isOwner ? (
              <div className="mode-selector" title="Switch application mode. Student progress is never reset.">
                {(['student', 'owner', 'developer'] as const).map((m) => (
                  <button key={m} className={cx('mode-btn', `mode-${m}`, mode === m && 'active')} disabled={modeBusy !== null} onClick={() => void changeMode(m)}>
                    {modeBusy === m ? <Spinner size={11} /> : null}{m === 'student' ? 'STUDENT' : m === 'owner' ? 'OWNER' : 'DEVELOPER'}
                  </button>
                ))}
              </div>
            ) : (
              <span className="mode-static"><ShieldCheck size={14} /> STUDENT</span>
            )}
          </div>
        </header>
        {visibleAnnouncements.length > 0 && (
          <div className="announcement-bar" role="region" aria-label="Announcements">
            {visibleAnnouncements.map((a) => (
              <div key={a.id} className={cx('announcement', a.level)} role="status">
                <Megaphone size={16} className="announcement-icon" />
                <div className="announcement-body"><span>{a.message}</span><span className="announcement-meta"> · {timeAgo(a.createdAt)}</span></div>
                <button type="button" className="icon-btn" aria-label="Dismiss announcement" title="Dismiss" onClick={() => dismissAnnouncement(a.id)}><X size={14} /></button>
              </div>
            ))}
          </div>
        )}
        {mode !== 'student' && isOwner && (location.pathname === '/home' || location.pathname === '/learn' || location.pathname === '/settings') && (
          <div className={cx('mode-banner', mode === 'owner' ? 'owner' : 'dev')}>
            {mode === 'owner' ? <Crown size={14} /> : <Terminal size={14} />}
            <span>{mode === 'owner' ? 'Owner mode is a control surface. Your student progress still works normally in Student mode.' : 'Developer mode is for diagnostics and testing. Student progress and saved data are untouched.'}</span>
            <button className="btn btn-sm btn-ghost" onClick={() => navigate(mode === 'owner' ? '/owner' : '/developer')}>Open {mode === 'owner' ? 'Owner Panel' : 'Developer Mode'} <ChevronRight size={14} /></button>
          </div>
        )}
        <div className="route-progress" key={`route-${location.pathname}`} aria-hidden="true" />
        <main className="page-content" key={location.pathname}>
          <ErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<div className="page-content"><Loading label="Opening…" /></div>}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
        <footer className="app-footer">
          <span>PRESIDENT LOUIE AI · v{config?.version || '1.0.0'}</span>
          <span className="dot-sep">•</span>
          <span>{isDesktop ? 'Desktop Application' : isMobile ? 'Mobile Website' : 'Web Application'}</span>
          <span className="dot-sep">•</span>
          <span>{isDesktop ? 'Screen sharing, system audio and floating assistant enabled' : isMobile ? 'Computer-only tools are greyed out on mobile' : 'Live screen/audio capture and floating assistant need the desktop app'}</span>
          <span className="dot-sep">•</span>
          <Link to="/privacy" className="footer-link">Privacy</Link>
          <span className="dot-sep">•</span>
          <Link to="/terms" className="footer-link">Terms</Link>
        </footer>
      </div>
      {isOwner && <CommandConsole open={cmdOpen} onClose={() => setCmdOpen(false)} />}
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}

function NavItem({ item, isDesktop, isMobile }: { item: typeof NAV[number]; isDesktop: boolean; isMobile: boolean }) {
  const Icon = item.icon;
  if (item.desktopTag && isMobile) {
    return (
      <span className="nav-item disabled" aria-disabled="true" title="Live Debate needs the desktop app on a computer.">
        <Icon size={17} />
        <span>{item.label}</span>
        <span className="nav-lock desktop-lock">COMPUTER ONLY</span>
      </span>
    );
  }
  return (
    <NavLink to={item.to} className={({ isActive }) => cx('nav-item', isActive && 'active')}>
      <Icon size={17} />
      <span>{item.label}</span>
      {item.desktopTag && <span className="nav-lock desktop-lock">{isDesktop ? 'LIVE' : 'DESKTOP'}</span>}
    </NavLink>
  );
}

function PresidentialSealBig() {
  return <span className="seal-badge"><EagleEmblem size={42} /></span>;
}
