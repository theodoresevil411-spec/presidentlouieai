import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  LayoutDashboard, Users, BookOpen, Map as MapIcon, Cpu, PenTool, BarChart3, SlidersHorizontal, Database, Plus, Save, Trash2, RefreshCw, ExternalLink, Eye, CheckCircle2, KeyRound, X, AlertTriangle, Play, Archive, Crown, Lock, Unlock, Search, Copy, Wifi, WifiOff, ListChecks, Zap, ShieldCheck, Megaphone, Send,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get, post, put, del, api, cx, formatDate, timeAgo, engineLabel } from '../lib/api';
import { Badge, ConfirmDialog, EmptyState, ErrorBox, Field, Loading, Modal, PageHeader, ProgressBar, Segmented, Spinner, StatCard, Tabs } from '../components/UI';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'presence', label: "Who's Online", icon: Wifi },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'curriculum', label: 'Curriculum', icon: BookOpen },
  { id: 'teachmap', label: 'Teach Map', icon: MapIcon },
  { id: 'ai', label: 'AI Configuration', icon: Cpu },
  { id: 'whiteboard', label: 'Whiteboard', icon: PenTool },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'features', label: 'Features', icon: SlidersHorizontal },
  { id: 'backups', label: 'Backups & Health', icon: Database },
];
const FLAG_INFO: Record<string, { label: string; desc: string }> = {
  aiEnhancement: { label: 'AI Enhancement', desc: 'Allows AI models to enhance analysis, responses, scoring, lessons, and chat. When off, the local reasoning engine is used everywhere.' },
  practiceArena: { label: 'Practice Arena', desc: 'Enables AI sparring opponents and bout judging. When off, the Practice Arena API refuses new sessions.' },
  responseGenerator: { label: 'Response Generator', desc: 'Enables rebuttal generation and Speed Blitz. When off, generation requests are blocked.' },
  liveListener: { label: 'Live Debate Listener', desc: 'Enables desktop microphone and system audio live listening. When off, live analysis is blocked.' },
  floatingAssistant: { label: 'Floating Assistant', desc: 'Enables the always-on-top Floating Louie window on desktop.' },
  experimentalWhiteboard: { label: 'Experimental Whiteboard (reserved)', desc: 'Reserved flag for future whiteboard experiments. This build does not change whiteboard behavior when it is on.' },
};

export function OwnerPanel() {
  const { settings, refreshMe } = useApp();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get('tab')) ? params.get('tab')! : 'overview';
  const setTab = (id: string) => setParams({ tab: id });
  return (
    <div className="page-content owner-page">
      <PageHeader eyebrow="Owner Command Center" title="Owner Panel" subtitle="Full administrative control: users, curriculum, Teach Map, AI settings, whiteboard defaults, analytics, features, and backups. Student progress is never reset by mode changes." actions={<Badge tone="gold"><Crown size={13} /> Owner · {String(settings?.mode || '').toUpperCase()} MODE</Badge>} />
      <div className="card owner-tabs-card"><Tabs value={tab} onChange={setTab} tabs={TABS.map((t) => ({ value: t.id, label: <><t.icon size={14} /> {t.label}</> }))} /></div>
      {tab === 'overview' && <OverviewTab onGo={setTab} />}
      {tab === 'presence' && <PresenceTab />}
      {tab === 'announcements' && <AnnouncementsTab />}
      {tab === 'users' && <UsersTab />}
      {tab === 'curriculum' && <CurriculumTab />}
      {tab === 'teachmap' && <TeachMapTab />}
      {tab === 'ai' && <AIConfigTab />}
      {tab === 'whiteboard' && <WhiteboardConfigTab />}
      {tab === 'analytics' && <AnalyticsTab />}
      {tab === 'features' && <FeaturesTab />}
      {tab === 'backups' && <BackupsTab />}
    </div>
  );
}

function OverviewTab({ onGo }: { onGo: (id: string) => void }) {
  const { settings, refreshMe, refreshConfig, toast } = useApp();
  const [data, setData] = useState<any>(null);
  const [lessons, setLessons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [startLesson, setStartLesson] = useState(settings?.startLessonId || '');
  const [busy, setBusy] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const [o, l] = await Promise.all([get('/api/owner/overview'), get('/api/owner/lessons')]);
      setData(o); setLessons((l.lessons || []).filter((x: any) => x.status !== 'archived'));
      setStartLesson((cur: string) => cur || settings?.startLessonId || '');
    } catch (e: any) { setError(e.message || 'Could not load the owner overview.'); } finally { setLoading(false); }
  }, [settings?.startLessonId]);
  useEffect(() => { void load(); }, [load]);

  const setStart = async () => {
    if (!startLesson) { toast('Choose a lesson first.', 'info'); return; }
    setBusy('start');
    try { const r = await post('/api/owner/start-lesson', { lessonId: startLesson }); await refreshMe(); toast(`Starting point set to “${r.title}”. It is unlocked and appears next on Home.`, 'success'); }
    catch (e: any) { toast(e.message || 'Could not set starting point.', 'error'); } finally { setBusy(''); }
  };
  const unlockAll = async () => {
    setBusy('unlock');
    try { const r = await post('/api/owner/unlock-all', {}); toast(r.message || 'All lessons unlocked.', 'success'); void load(); }
    catch (e: any) { toast(e.message || 'Could not unlock lessons.', 'error'); } finally { setBusy(''); }
  };
  const resetProgress = async () => {
    setConfirmReset(false); setBusy('reset');
    try { const r = await post('/api/owner/reset-progress', { confirm: true }); await refreshMe(); await refreshConfig(); toast(r.message || 'Personal progress reset.', 'success'); void load(); }
    catch (e: any) { toast(e.message || 'Could not reset progress.', 'error'); } finally { setBusy(''); }
  };

  if (loading) return <Loading label="Counting the realm…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  const o = data;
  return (
    <div className="owner-tab-body">
      <div className="stats-grid">
        <StatCard label="Registered Users" value={o.users?.total || 0} sub={`${o.users?.active || 0} active · ${o.users?.newThisWeek || 0} new this week`} tone="blue" icon={<Users size={18} />} />
        <StatCard label="Lessons" value={o.lessons?.published || 0} sub={`${o.lessons?.drafts || 0} drafts · ${o.lessons?.custom || 0} custom`} tone="gold" icon={<BookOpen size={18} />} />
        <StatCard label="Mastery Records" value={o.progress?.mastered || 0} sub={`${o.progress?.learning || 0} learning · ${o.progress?.records || 0} total`} tone="green" icon={<CheckCircle2 size={18} />} />
        <StatCard label="AI Calls (24h)" value={o.ai?.calls24h || 0} sub={`${o.ai?.failures24h || 0} failed · ${engineLabel(o.ai?.provider + ':' + o.ai?.model)}`} tone="red" icon={<Cpu size={18} />} />
      </div>

      <div className="owner-overview-grid">
        <div className="card owner-start-card">
          <div className="card-head"><div><div className="eyebrow"><Crown size={12} /> Personal learning controls</div><h3>Starting Point Selector</h3></div><Badge tone="gold">OWNER ONLY</Badge></div>
          <p className="small muted">Choose any lesson as your own starting point. It unlocks for your account and becomes the “Up next” lesson on Home — even while you learn from absolute zero.</p>
          <div className="start-controls">
            <select className="input" value={startLesson} onChange={(e) => setStartLesson(e.target.value)}>
              <option value="">— Choose a lesson —</option>
              {lessons.map((l) => <option key={l.id} value={l.id}>{l.status === 'draft' ? '[Draft] ' : ''}{l.title} · {l.branch}</option>)}
            </select>
            <button className="btn btn-primary" onClick={() => void setStart()} disabled={busy === 'start' || !startLesson}>{busy === 'start' ? <Spinner size={15} /> : <Play size={15} />} Set starting point</button>
          </div>
          {settings?.startLessonId && <div className="tiny muted mt-8">Current starting point: <strong>{lessons.find((l) => l.id === settings.startLessonId)?.title || settings.startLessonId}</strong></div>}
          <div className="owner-actions-row">
            <button className="btn btn-ghost" onClick={() => void unlockAll()} disabled={busy !== ''}>{busy === 'unlock' ? <Spinner size={15} /> : <Unlock size={15} />} Unlock all lessons for me</button>
            <button className="btn btn-danger" onClick={() => setConfirmReset(true)} disabled={busy !== ''}>{busy === 'reset' ? <Spinner size={15} /> : <Trash2 size={15} />} Reset my personal progress…</button>
          </div>
          <div className="tiny muted mt-8">Resetting clears only your own lesson progress and unlocks. Saved arguments, diagrams, and debates stay. Every destructive action asks for confirmation.</div>
        </div>

        <div className="card">
          <div className="card-head"><div><div className="eyebrow">Platform totals</div><h3>Content & activity</h3></div><button className="btn btn-ghost btn-sm" onClick={() => void load()}><RefreshCw size={14} /> Refresh</button></div>
          <div className="snap-grid">
            <div className="snap-cell"><strong>{o.content?.debates || 0}</strong><span>Analyzed / generated debates</span></div>
            <div className="snap-cell"><strong>{o.content?.savedArguments || 0}</strong><span>Saved arguments & notes</span></div>
            <div className="snap-cell"><strong>{o.content?.diagrams || 0}</strong><span>Saved whiteboard diagrams</span></div>
            <div className="snap-cell"><strong>{o.content?.practiceSessions || 0}</strong><span>Practice sessions</span></div>
            <div className="snap-cell"><strong>{o.content?.aiConversations || 0}</strong><span>AI conversations</span></div>
            <div className="snap-cell"><strong>{o.backups || 0}</strong><span>Database backups</span></div>
            <div className="snap-cell"><strong>{o.onlineNow || 0}</strong><span>Users online now</span></div>
          </div>
          <div className="row gap-8 wrap mt-12"><button className="btn btn-ghost btn-sm" onClick={() => onGo('users')}><Users size={14} /> Manage users</button><button className="btn btn-ghost btn-sm" onClick={() => onGo('curriculum')}><BookOpen size={14} /> Edit curriculum</button><button className="btn btn-ghost btn-sm" onClick={() => onGo('analytics')}><BarChart3 size={14} /> Analytics</button><button className="btn btn-ghost btn-sm" onClick={() => onGo('presence')}><Wifi size={14} /> Who's online</button><button className="btn btn-ghost btn-sm" onClick={() => onGo('announcements')}><Megaphone size={14} /> Send announcement</button></div>
        </div>
      </div>

      <div className="card">
        <div className="card-head"><div><div className="eyebrow">Audit trail</div><h3>Recent platform activity</h3></div><span className="tiny muted">Newest first</span></div>
        {(o.recentActivity || []).length === 0 ? <p className="muted small">No activity yet.</p> : (
          <div className="owner-activity">{o.recentActivity.map((a: any, i: number) => <div key={i} className="owner-activity-row"><span className="activity-dot" /><span className="small grow">{a.detail}</span><Badge tone="gray">{a.username || 'system'}</Badge><span className="tiny muted nowrap">{timeAgo(a.created_at)}</span></div>)}</div>
        )}
      </div>

      <ConfirmDialog open={confirmReset} title="Reset your personal learning progress?" message="This erases your lesson progress and unlocks, and clears your starting point. Saved arguments, notes, diagrams, debate history, and achievements stay. This cannot be undone." confirmLabel="Reset my progress" danger busy={busy === 'reset'} onConfirm={() => void resetProgress()} onCancel={() => setConfirmReset(false)}>
        <div className="tiny muted">Only the owner account is affected. Other users’ progress is not touched.</div>
      </ConfirmDialog>
    </div>
  );
}

function UsersTab() {
  const { toast, refreshMe } = useApp();
  const [users, setUsers] = useState<any[]>([]);
  const [lessons, setLessons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [resetTarget, setResetTarget] = useState<any>(null);
  const [unlockTarget, setUnlockTarget] = useState<any>(null);
  const [unlockLessonId, setUnlockLessonId] = useState('');
  const [viewUser, setViewUser] = useState<any>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const load = async (query = q) => {
    setError('');
    try { const [u, l] = await Promise.all([get(`/api/owner/users?q=${encodeURIComponent(query)}`), get('/api/owner/lessons')]); setUsers(u.users || []); setLessons((l.lessons || []).filter((x: any) => x.status === 'published')); }
    catch (e: any) { setError(e.message || 'Could not load users.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(''); }, []);

  const toggleActive = async (u: any) => {
    setBusy(`active-${u.id}`);
    try { await put(`/api/owner/users/${u.id}`, { active: !u.active }); toast(`${u.username} ${u.active ? 'disabled' : 'enabled'}.`, 'success'); await load(); setRefreshKey((k) => k + 1); }
    catch (e: any) { toast(e.message || 'Could not update user.', 'error'); } finally { setBusy(''); }
  };
  const unlockAll = async (u: any) => {
    setBusy(`unlock-${u.id}`);
    try { const r = await post(`/api/owner/users/${u.id}/unlock-all`, {}); toast(r.message, 'success'); await load(); setRefreshKey((k) => k + 1); }
    catch (e: any) { toast(e.message || 'Could not unlock lessons.', 'error'); } finally { setBusy(''); }
  };
  const doReset = async () => {
    const u = resetTarget; setResetTarget(null); if (!u) return;
    setBusy(`reset-${u.id}`);
    try { const r = await post(`/api/owner/users/${u.id}/reset-progress`, { confirm: true }); toast(r.message, 'success'); await load(); setRefreshKey((k) => k + 1); }
    catch (e: any) { toast(e.message || 'Could not reset user progress.', 'error'); } finally { setBusy(''); }
  };
  const doUnlock = async () => {
    if (!unlockTarget || !unlockLessonId) return; const u = unlockTarget; const lid = unlockLessonId; setUnlockTarget(null); setUnlockLessonId('');
    try { const r = await post(`/api/owner/users/${u.id}/unlock`, { lessonId: lid }); toast(r.message, 'success'); await load(); setRefreshKey((k) => k + 1); }
    catch (e: any) { toast(e.message || 'Could not unlock lesson.', 'error'); }
  };

  if (loading) return <Loading label="Listing accounts…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  return (
    <div className="owner-tab-body">
      <div className="card library-filter-card">
        <div className="search-box grow"><Search size={16} /><input className="input" placeholder="Search users by username or display name…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void load(q); }} /><button className="btn btn-ghost btn-sm" onClick={() => void load(q)}>Search</button></div>
        <button className="btn btn-ghost btn-sm" onClick={() => { setQ(''); void load(''); }}><RefreshCw size={14} /> Reset</button>
        <Badge tone="blue">{users.length} account{users.length === 1 ? '' : 's'}</Badge>
      </div>
      <div className="card table-card">
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>User</th><th>Role</th><th>Status</th><th>Progress</th><th>Activity</th><th>Joined</th><th>Actions</th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><strong className="small">{u.displayName}</strong><div className="tiny muted">@{u.username}</div></td>
                  <td><Badge tone={u.role === 'owner' ? 'gold' : 'blue'}>{u.role === 'owner' ? <><Crown size={11} /> OWNER</> : 'STUDENT'}</Badge></td>
                  <td><Badge tone={u.active ? 'green' : 'red'}>{u.active ? 'ACTIVE' : 'DISABLED'}</Badge></td>
                  <td><div className="tiny">{u.mastered} mastered · {u.learning} learning</div><div className="tiny muted">{u.unlockCount} unlocks</div></td>
                  <td><div className="tiny">{u.debates} debates · {u.diagrams} diagrams</div><div className="tiny muted">Last login {u.lastLogin ? timeAgo(u.lastLogin) : 'never'}</div></td>
                  <td className="tiny muted">{formatDate(u.createdAt)}</td>
                  <td>
                    <div className="row gap-4 wrap">
                      <button className="btn btn-primary btn-xs" onClick={() => setViewUser(u)} title="Open this account and view all of its activity"><Eye size={12} /> View</button>
                      {u.role === 'owner' ? <span className="tiny muted">Protected owner account</span> : (
                        <>
                          <button className="btn btn-ghost btn-xs" onClick={() => void toggleActive(u)} disabled={busy !== ''}>{u.active ? <Lock size={12} /> : <Unlock size={12} />}{u.active ? 'Disable' : 'Enable'}</button>
                          <button className="btn btn-ghost btn-xs" onClick={() => void unlockAll(u)} disabled={busy !== ''} title="Unlock every published lesson for this user"><Unlock size={12} /> All</button>
                          <button className="btn btn-ghost btn-xs" onClick={() => { setUnlockTarget(u); setUnlockLessonId(lessons[0]?.id || ''); }}><Play size={12} /> Unlock one</button>
                          <button className="btn btn-ghost btn-xs danger-hover" onClick={() => setResetTarget(u)}><Trash2 size={12} /> Reset</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {users.length === 0 && <EmptyState icon="👥" title="No users match that search">Try another username or clear the search.</EmptyState>}
      </div>
      <UserAccountModal user={viewUser} refreshKey={refreshKey} busy={busy} onClose={() => setViewUser(null)} onToggleActive={toggleActive} onUnlockAll={unlockAll} onReset={(u: any) => setResetTarget(u)} onUnlockOne={(u: any) => { setUnlockTarget(u); setUnlockLessonId(lessons[0]?.id || ''); }} />
      <ConfirmDialog open={Boolean(resetTarget)} title={`Reset progress for @${resetTarget?.username || ''}?`} message="This erases that user's lesson progress and unlocks. Their saved items, diagrams, and debate history stay. This cannot be undone." confirmLabel="Reset user progress" danger busy={busy !== ''} onConfirm={() => void doReset()} onCancel={() => setResetTarget(null)} />
      <Modal open={Boolean(unlockTarget)} onClose={() => setUnlockTarget(null)} title={`Unlock a lesson for @${unlockTarget?.username || ''}`} footer={<><button className="btn btn-ghost" onClick={() => setUnlockTarget(null)}>Cancel</button><button className="btn btn-primary" onClick={() => void doUnlock()} disabled={!unlockLessonId}><Unlock size={15} /> Unlock lesson</button></>}>
        <p className="small muted">Skipping a prerequisite for one user only. Unlocking never changes progress or mastery status.</p>
        <select className="input mt-8" value={unlockLessonId} onChange={(e) => setUnlockLessonId(e.target.value)}><option value="">— Choose a published lesson —</option>{lessons.map((l) => <option key={l.id} value={l.id}>{l.title} · {l.branch}</option>)}</select>
      </Modal>
    </div>
  );
}

function UserAccountModal({ user, refreshKey, busy, onClose, onToggleActive, onUnlockAll, onReset, onUnlockOne }: any) {
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const id = user?.id;
  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true); setError('');
    try { setData(await get(`/api/owner/users/${id}`)); }
    catch (e: any) { setError(e.message || 'Could not load this account.'); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { setTab('overview'); setData(null); }, [id]);
  useEffect(() => { void load(); }, [load, refreshKey]);
  if (!user) return null;
  const u = data?.user;
  const st = data?.stats;
  const initials = String(user.displayName || user.username || '?').split(/\s+/).map((w: string) => w[0]).slice(0, 2).join('').toUpperCase();
  const progTone = (p: string) => p === 'mastered' ? 'green' : p === 'learning' ? 'blue' : 'gray';
  const scoreCls = (n: number, pass: number) => n <= 0 ? 'muted' : n >= pass ? 'green' : 'gold';
  return (
    <Modal open={Boolean(user)} wide onClose={onClose} title={`Account · @${user.username}`} footer={<><span className="tiny muted grow">Read-only view. Passwords and recovery codes are never shown.</span><button className="btn btn-ghost" onClick={onClose}>Close</button></>}>
      {loading && !data && <Loading label="Loading account details…" />}
      {error && !data && <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>}
      {u && st && (
        <div className="stack gap-12">
          <div className="acct-head">
            <div className={`acct-avatar ${u.role === 'owner' ? 'owner' : ''}`}>{initials}</div>
            <div className="grow min0">
              <div className="row gap-6 wrap"><h3>{u.displayName}</h3><Badge tone={u.role === 'owner' ? 'gold' : 'blue'}>{u.role === 'owner' ? <><Crown size={11} /> OWNER</> : 'STUDENT'}</Badge><Badge tone={u.active ? 'green' : 'red'}>{u.active ? 'ACTIVE' : 'DISABLED'}</Badge></div>
              <div className="tiny muted">@{u.username} · User #{u.id} · Joined {formatDate(u.createdAt)} · Last login {u.lastLogin ? timeAgo(u.lastLogin) : 'never'}</div>
              <div className="row gap-6 wrap mt-6">
                {u.settings && <><Badge tone="purple">MODE · {String(u.settings.mode).toUpperCase()}</Badge><Badge tone="gray">LEVEL · {u.settings.difficulty}</Badge><Badge tone={u.settings.voiceEnabled ? 'blue' : 'gray'}>{u.settings.voiceEnabled ? 'VOICE ON' : 'VOICE OFF'}</Badge><span className="tiny muted">Speed {Number(u.settings.speechRate).toFixed(2)}× · Pitch {Number(u.settings.voicePitch).toFixed(2)}</span></>}
              </div>
            </div>
            {u.role !== 'owner' && (
              <div className="row gap-6 wrap">
                <button className="btn btn-ghost btn-sm" disabled={busy !== ''} onClick={() => void onToggleActive(user)}>{u.active ? <Lock size={13} /> : <Unlock size={13} />}{u.active ? 'Disable' : 'Enable'}</button>
                <button className="btn btn-ghost btn-sm" disabled={busy !== ''} onClick={() => void onUnlockAll(user)}><Unlock size={13} /> Unlock all</button>
                <button className="btn btn-ghost btn-sm" disabled={busy !== ''} onClick={() => onUnlockOne(user)}><Play size={13} /> Unlock one</button>
                <button className="btn btn-ghost btn-sm danger-hover" disabled={busy !== ''} onClick={() => onReset(user)}><Trash2 size={13} /> Reset progress</button>
              </div>
            )}
          </div>
          {u.role === 'owner' && <div className="tiny muted"><ShieldCheck size={12} /> This is the protected owner account. Change its password or recovery code from the Profile page.</div>}

          <div className="acct-stats">
            <div className="snap-cell"><strong className="green">{st.lessonsMastered}</strong><span>Lessons mastered</span></div>
            <div className="snap-cell"><strong className="blue">{st.lessonsLearning}</strong><span>Still learning</span></div>
            <div className="snap-cell"><strong>{st.quizPasses}</strong><span>Quiz passes</span></div>
            <div className="snap-cell"><strong className="gold">{st.achievementsUnlocked}<span className="muted small"> / {st.achievementsTotal}</span></strong><span>Achievements</span></div>
            <div className="snap-cell"><strong>{st.debatesTotal}</strong><span>Debates & responses</span></div>
            <div className="snap-cell"><strong>{st.practiceTotal}</strong><span>Practice bouts</span></div>
            <div className="snap-cell"><strong>{st.savedItemsTotal}</strong><span>Saved items</span></div>
            <div className="snap-cell"><strong>{st.diagramsSaved}</strong><span>Whiteboards saved</span></div>
            <div className="snap-cell"><strong>{st.chatMessages}</strong><span>Assistant messages</span></div>
            <div className="snap-cell"><strong>{st.streak}</strong><span>Daily streak</span></div>
            <div className="snap-cell"><strong>{st.unlocks}</strong><span>Granted unlocks</span></div>
            <div className="snap-cell"><strong>{st.aiCalls}</strong><span>AI calls</span></div>
          </div>

          <Tabs value={tab} onChange={setTab} tabs={[
            { value: 'overview', label: <>Overview</> },
            { value: 'lessons', label: <>Lessons <span className="chip-count">{data.lessons.length}</span></> },
            { value: 'debates', label: <>Debates <span className="chip-count">{data.debates.length}</span></> },
            { value: 'practice', label: <>Practice <span className="chip-count">{data.practice.length}</span></> },
            { value: 'saved', label: <>Saved <span className="chip-count">{data.savedItems.length}</span></> },
            { value: 'boards', label: <>Whiteboards <span className="chip-count">{data.diagrams.length}</span></> },
          ]} />

          {tab === 'overview' && (
            <div className="acct-grid">
              <div className="side-block">
                <h4><ListChecks size={14} /> Recent activity</h4>
                {data.activity.length === 0 ? <div className="empty-mini"><span>🕰️</span><span>No activity recorded yet.</span></div> : (
                  <div className="acct-list">
                    {data.activity.map((a: any, i: number) => (
                      <div key={i} className="acct-item">
                        <div className="row between gap-8"><Badge tone="blue">{String(a.type || 'event').replace(/_/g, ' ')}</Badge><span className="tiny muted nowrap">{timeAgo(a.createdAt)}</span></div>
                        {a.detail && <div className="small mt-4">{a.detail}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="stack gap-10">
                <div className="side-block">
                  <h4><Zap size={14} /> Achievements</h4>
                  <div className="stack gap-4">
                    {data.achievements.map((a: any) => (
                      <div key={a.id} className="row between gap-8 small">
                        <span className={a.unlocked ? '' : 'muted'}>{a.unlocked ? '🏅' : '🔒'} {a.title}</span>
                        <span className="tiny muted nowrap">{a.current}/{a.goal}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="side-block">
                  <h4><KeyRound size={14} /> Granted unlocks</h4>
                  {data.unlocks.length === 0 ? <div className="tiny muted">No lessons were unlocked manually for this account.</div> : (
                    <div className="row gap-6 wrap">{data.unlocks.map((x: any) => <span key={x.lessonId} className="tag">{x.title}</span>)}</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'lessons' && (
            <div className="table-card">
              <div className="table-scroll"><table className="data-table compact">
                <thead><tr><th>Lesson</th><th>Status</th><th>Quiz</th><th>Teach Back</th><th>Application</th><th>Attempts</th><th>Started</th><th>Updated</th></tr></thead>
                <tbody>
                  {data.lessons.map((l: any) => (
                    <tr key={l.id}>
                      <td><strong className="small">{l.title}</strong><div className="tiny muted">{l.branch} · {l.difficulty}{l.unlocked ? ' · unlocked by owner' : ''}</div></td>
                      <td><Badge tone={progTone(l.progress)}>{l.progress === 'mastered' ? 'Skill Mastered' : l.progress === 'learning' ? 'Still Learning' : 'Not Started'}</Badge></td>
                      <td className={`small ${scoreCls(l.quizScore, 75)}`}>{l.quizScore ? `${l.quizScore}%` : '—'}</td>
                      <td className={`small ${scoreCls(l.teachbackScore, 60)}`}>{l.teachbackScore ? `${l.teachbackScore}%` : '—'}</td>
                      <td className={`small ${scoreCls(l.applicationScore, 60)}`}>{l.applicationScore ? `${l.applicationScore}%` : '—'}</td>
                      <td className="small">{l.attempts || '—'}</td>
                      <td className="tiny muted">{l.startedAt ? formatDate(l.startedAt) : '—'}</td>
                      <td className="tiny muted">{l.masteredAt ? `Mastered ${formatDate(l.masteredAt)}` : l.updatedAt ? timeAgo(l.updatedAt) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </div>
          )}

          {tab === 'debates' && (data.debates.length === 0 ? <div className="empty-mini"><span>⚖️</span><span>No analyzed arguments or generated responses yet.</span></div> : (
            <div className="acct-list">
              {data.debates.map((d: any) => (
                <div key={d.id} className="acct-item">
                  <div className="row between gap-8 wrap"><div className="row gap-6 wrap"><Badge tone={d.kind === 'analysis' ? 'blue' : 'purple'}>{d.kind === 'analysis' ? 'ANALYSIS' : d.kind === 'generation' ? 'RESPONSE' : String(d.kind).toUpperCase()}</Badge><strong className="small">{d.title}</strong></div><span className="tiny muted nowrap">{formatDate(d.createdAt, true)}{typeof d.score === 'number' && d.score > 0 ? ` · Score ${d.score}` : ''}</span></div>
                  {d.excerpt && <div className="tiny muted mt-4">{d.excerpt}</div>}
                </div>
              ))}
            </div>
          ))}

          {tab === 'practice' && (data.practice.length === 0 ? <div className="empty-mini"><span>🥊</span><span>No practice debates yet.</span></div> : (
            <div className="acct-list">
              {data.practice.map((p: any) => (
                <div key={p.id} className="acct-item">
                  <div className="row between gap-8 wrap"><div className="row gap-6 wrap"><Badge tone={p.status === 'completed' ? 'green' : 'gold'}>{String(p.status).toUpperCase()}</Badge><strong className="small">vs {String(p.opponent || '').replace(/-/g, ' ')}</strong><span className="small muted">{p.topic} · {p.side} · {p.difficulty}</span></div><span className="tiny muted nowrap">{formatDate(p.createdAt, true)}</span></div>
                  <div className="tiny muted mt-4">{p.rounds} message{p.rounds === 1 ? '' : 's'}{p.score !== null && p.score !== undefined ? ` · Score ${p.score}${p.grade ? ` (${p.grade})` : ''}` : ''}</div>
                </div>
              ))}
            </div>
          ))}

          {tab === 'saved' && (data.savedItems.length === 0 ? <div className="empty-mini"><span>📁</span><span>No saved arguments, notes, or responses yet.</span></div> : (
            <div className="acct-list">
              {data.savedItems.map((s: any) => (
                <div key={s.id} className="acct-item">
                  <div className="row between gap-8 wrap"><div className="row gap-6 wrap"><Badge tone="blue">{String(s.type).toUpperCase()}</Badge><strong className="small">{s.title}</strong></div><span className="tiny muted nowrap">{formatDate(s.createdAt, true)}</span></div>
                  <div className="small muted mt-4">{s.excerpt}</div>
                  {s.tags?.length > 0 && <div className="row gap-4 wrap mt-6">{s.tags.map((t: string) => <span key={t} className="tag">{t}</span>)}</div>}
                </div>
              ))}
            </div>
          ))}

          {tab === 'boards' && (data.diagrams.length === 0 ? <div className="empty-mini"><span>🖊️</span><span>No saved whiteboards yet.</span></div> : (
            <div className="acct-list">
              {data.diagrams.map((d: any) => (
                <div key={d.id} className="acct-item row between gap-8 wrap">
                  <div><strong className="small">{d.title}</strong><div className="tiny muted">{d.elements} element{d.elements === 1 ? '' : 's'}{d.lessonId ? ` · Lesson ${d.lessonId}` : ''}</div></div>
                  <span className="tiny muted nowrap">{timeAgo(d.updatedAt)}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

const EMPTY_LESSON_FORM = { title: '', subtitle: '', branch: 'Custom', difficulty: 'beginner', description: '', prereqs: [] as string[], publish: false };

function CurriculumTab() {
  const { toast, refreshConfig } = useApp();
  const [params] = useSearchParams();
  const [lessons, setLessons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string>('');
  const selectedRef = useRef('');
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [form, setForm] = useState<any>(null);
  const [jsonText, setJsonText] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_LESSON_FORM);
  const [addBusy, setAddBusy] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<any>(null);
  const dirty = useMemo(() => { if (!form) return false; const original = lessons.find((l) => l.id === form.id); return original && (original.title !== form.title || original.subtitle !== form.subtitle || original.branch !== form.branch || original.difficulty !== form.difficulty || original.description !== form.description || original.x !== form.x || original.y !== form.y || JSON.stringify(original.prereqs) !== JSON.stringify(form.prereqs) || JSON.stringify(original.content) !== JSON.stringify(form.content)); }, [form, lessons]);

  const load = useCallback(async () => {
    setError('');
    try {
      const d = await get('/api/owner/lessons'); const list = d.lessons || []; setLessons(list);
      const want = params.get('lesson') || selectedRef.current || selectedId;
      const pick = list.find((l: any) => l.id === want) || list[0];
      if (pick) selectLesson(pick, list);
    } catch (e: any) { setError(e.message || 'Could not load curriculum.'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  function selectLesson(l: any, list = lessons) {
    setSelectedId(l.id); selectedRef.current = l.id; setForm({ id: l.id, title: l.title, subtitle: l.subtitle || '', branch: l.branch, difficulty: l.difficulty, description: l.description || '', prereqs: l.prereqs || [], x: Number(l.x) || 0, y: Number(l.y) || 0, status: l.status, isCustom: l.isCustom, content: l.content }); setJsonText(JSON.stringify(l.content, null, 2)); setFormError('');
  }
  const filtered = useMemo(() => lessons.filter((l) => (statusFilter === 'all' || l.status === statusFilter) && (!q.trim() || `${l.title} ${l.branch} ${l.id}`.toLowerCase().includes(q.toLowerCase().trim()))), [lessons, q, statusFilter]);
  const branchNames = useMemo(() => Array.from(new Set(lessons.map((l) => l.branch))), [lessons]);

  const save = async () => {
    if (!form) return; setFormError('');
    let content;
    try { content = JSON.parse(jsonText); } catch (e: any) { setFormError(`Content JSON is not valid: ${e.message}`); return; }
    setSaving(true);
    try {
      await put(`/api/owner/lessons/${form.id}`, { title: form.title, subtitle: form.subtitle, branch: form.branch, difficulty: form.difficulty, description: form.description, prereqs: form.prereqs, x: Number(form.x) || 0, y: Number(form.y) || 0, content });
      toast(`Saved “${form.title}”. Student progress was preserved.`, 'success'); await load(); await refreshConfig();
    } catch (e: any) { setFormError(e.message || 'Could not save lesson.'); } finally { setSaving(false); }
  };
  const togglePublish = async () => {
    if (!form) return; const publish = form.status !== 'published';
    setSaving(true);
    try { const r = await post(`/api/owner/lessons/${form.id}/publish`, { publish }); toast(r.message, 'success'); await load(); await refreshConfig(); }
    catch (e: any) { setFormError(e.message || 'Could not change publish state.'); } finally { setSaving(false); }
  };
  const archiveLesson = async () => {
    if (!archiveTarget) return; const target = archiveTarget; setArchiveTarget(null);
    try { const r = await post(`/api/owner/lessons/${target.id}/archive`, { confirm: true }); toast(r.message, 'success'); setSelectedId(''); await load(); }
    catch (e: any) { toast(e.message || 'Could not archive lesson.', 'error'); }
  };
  const addLesson = async (e: FormEvent) => {
    e.preventDefault(); setAddBusy(true);
    try {
      const d = await post('/api/owner/lessons', { ...addForm, prereqs: addForm.prereqs });
      setAddOpen(false); setAddForm(EMPTY_LESSON_FORM); toast(`Lesson “${d.lesson.title}” created as a draft.`, 'success');
      await load(); const fresh = d.lesson; setLessons((prev) => [...prev, { ...fresh, isCustom: true, content: fresh.content, x: fresh.x, y: fresh.y }]); 
    } catch (err: any) { toast(err.message || 'Could not create lesson.', 'error'); } finally { setAddBusy(false); }
  };
  const togglePrereq = (id: string) => setForm((f: any) => ({ ...f, prereqs: f.prereqs.includes(id) ? f.prereqs.filter((p: string) => p !== id) : [...f.prereqs, id] }));

  if (loading) return <Loading label="Opening the curriculum…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  return (
    <div className="owner-tab-body">
      <div className="curriculum-layout">
        <aside className="card curriculum-list">
          <div className="card-head"><div><div className="eyebrow">Curriculum</div><h3>{lessons.length} lessons</h3></div><button className="btn btn-primary btn-sm" onClick={() => setAddOpen(true)}><Plus size={14} /> New</button></div>
          <div className="search-box"><Search size={14} /><input className="input input-sm" placeholder="Search lessons…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="branch-pills compact">{['all', 'published', 'draft', 'archived'].map((s) => <button key={s} className={cx('chip', statusFilter === s && 'active')} onClick={() => setStatusFilter(s)}>{s === 'all' ? 'All' : s === 'draft' ? 'Drafts' : s === 'archived' ? 'Archived' : 'Published'}</button>)}</div>
          <div className="curriculum-items">
            {filtered.map((l) => (
              <button key={l.id} className={cx('curriculum-item', selectedId === l.id && 'active')} onClick={() => { if (dirty && selectedId !== l.id && !window.confirm('Discard unsaved changes in the current lesson?')) return; selectLesson(l); }}>
                <span className="branch-dot" style={{ background: l.branchColor }} /><span className="grow min0"><strong className="small ellipsis block">{l.title}</strong><span className="tiny muted">{l.branch} · {l.status} · {l.content?.steps?.length || 0} steps{l.isCustom ? ' · custom' : ''}</span></span>
              </button>
            ))}
            {filtered.length === 0 && <div className="tiny muted">No lessons match.</div>}
          </div>
        </aside>

        {form && (
          <div className="card curriculum-editor">
            <div className="card-head"><div><div className="eyebrow">Lesson editor</div><h3>{form.title} <span className="tiny muted">v{lessons.find((l) => l.id === form.id)?.version || 1}</span></h3></div><div className="row gap-6 wrap"><Badge tone={form.status === 'published' ? 'green' : form.status === 'draft' ? 'purple' : 'red'}>{form.status.toUpperCase()}</Badge>{dirty && <Badge tone="gold">UNSAVED</Badge>}<Link to={`/learn/${form.id}?preview=1`} className="btn btn-ghost btn-sm" target="_blank"><Eye size={14} /> Preview</Link></div></div>
            <div className="form-row two">
              <Field label="Title"><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={90} /></Field>
              <Field label="Subtitle"><input className="input" value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} maxLength={140} /></Field>
            </div>
            <div className="form-row three">
              <Field label="Branch" hint="Type a new name to create a branch."><input className="input" list="branch-list" value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} maxLength={40} /><datalist id="branch-list">{branchNames.map((b) => <option key={b} value={b} />)}</datalist></Field>
              <Field label="Difficulty"><select className="input" value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></Field>
              <Field label="Teach Map position"><div className="row gap-6"><input className="input" type="number" min={0} max={2400} value={form.x} onChange={(e) => setForm({ ...form, x: Number(e.target.value) })} title="X" /><input className="input" type="number" min={0} max={1600} value={form.y} onChange={(e) => setForm({ ...form, y: Number(e.target.value) })} title="Y" /></div></Field>
            </div>
            <Field label="Description"><textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={800} /></Field>
            <div className="field"><span className="field-label">Prerequisites <span className="muted">(checked lessons must be mastered before this one unlocks)</span></span><div className="prereq-picker">{lessons.filter((l) => l.id !== form.id && l.status !== 'archived').map((l) => <label key={l.id} className={cx('prereq-chip', form.prereqs.includes(l.id) && 'active')}><input type="checkbox" checked={form.prereqs.includes(l.id)} onChange={() => togglePrereq(l.id)} />{l.title}</label>)}</div></div>
            <div className="field"><div className="between row"><span className="field-label">Lesson content JSON <span className="muted">(steps, ops, quiz, teachBack, application)</span></span><button className="btn btn-ghost btn-xs" onClick={() => { try { setJsonText(JSON.stringify(JSON.parse(jsonText), null, 2)); toast('JSON formatted.', 'success'); } catch (e: any) { setFormError(`Cannot format: ${e.message}`); } }}>Format JSON</button></div>
              <textarea className="input code-input" rows={20} value={jsonText} onChange={(e) => setJsonText(e.target.value)} spellCheck={false} />
              <span className="field-hint">Each step needs title, narration, simpler, analogy, example, and ops. Each op is <code>{'{"type":"add","el":{...}}'}</code>. Element types: text, rect, ellipse, line, arrow, path, highlight. A quiz needs question, options, answer index, and explain. Teach Back and Application need prompt and keywords. Invalid content is rejected with a clear message.</span>
            </div>
            {formError && <ErrorBox>{formError}</ErrorBox>}
            <div className="row gap-8 wrap sticky-save">
              <button className="btn btn-primary" onClick={() => void save()} disabled={saving || !dirty}>{saving ? <Spinner size={15} /> : <Save size={15} />} Save lesson</button>
              <button className="btn btn-ghost" onClick={() => void togglePublish()} disabled={saving}>{form.status === 'published' ? <><Archive size={15} /> Move to draft</> : <><CheckCircle2 size={15} /> Publish to Teach Map</>}</button>
              {form.isCustom && form.status !== 'archived' && <button className="btn btn-ghost danger-hover" onClick={() => setArchiveTarget(form)}><Trash2 size={15} /> Archive…</button>}
              <button className="btn btn-ghost" onClick={() => selectLesson(lessons.find((l) => l.id === form.id) || form)} disabled={!dirty}>Discard changes</button>
              <span className="tiny muted grow">Editing never resets user progress.</span>
            </div>
          </div>
        )}
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Create a new lesson" footer={<><button className="btn btn-ghost" onClick={() => setAddOpen(false)}>Cancel</button><button className="btn btn-primary" form="add-lesson-form" type="submit" disabled={addBusy}>{addBusy ? <Spinner size={15} /> : <Plus size={15} />} Create draft lesson</button></>}>
        <form id="add-lesson-form" className="stack gap-10" onSubmit={addLesson}>
          <p className="small muted">A new lesson starts with a complete default whiteboard step, quiz, Teach Back, and Application prompt. Edit the JSON after creation. New branches appear automatically on the Teach Map.</p>
          <Field label="Lesson title" required><input className="input" value={addForm.title} onChange={(e) => setAddForm({ ...addForm, title: e.target.value })} minLength={3} maxLength={90} required placeholder="e.g. Introduction to Modal Scope" /></Field>
          <Field label="Subtitle"><input className="input" value={addForm.subtitle} onChange={(e) => setAddForm({ ...addForm, subtitle: e.target.value })} maxLength={140} /></Field>
          <div className="form-row two">
            <Field label="Branch" hint="Choose an existing branch or type a new branch name."><input className="input" list="branch-list-add" value={addForm.branch} onChange={(e) => setAddForm({ ...addForm, branch: e.target.value })} /><datalist id="branch-list-add">{branchNames.map((b) => <option key={b} value={b} />)}</datalist></Field>
            <Field label="Difficulty"><select className="input" value={addForm.difficulty} onChange={(e) => setAddForm({ ...addForm, difficulty: e.target.value })}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></Field>
          </div>
          <Field label="Description"><textarea className="input" rows={3} value={addForm.description} onChange={(e) => setAddForm({ ...addForm, description: e.target.value })} maxLength={800} /></Field>
          <Field label="Prerequisites"><div className="prereq-picker">{lessons.filter((l) => l.status === 'published').map((l) => <label key={l.id} className={cx('prereq-chip', addForm.prereqs.includes(l.id) && 'active')}><input type="checkbox" checked={addForm.prereqs.includes(l.id)} onChange={() => setAddForm((f) => ({ ...f, prereqs: f.prereqs.includes(l.id) ? f.prereqs.filter((p) => p !== l.id) : [...f.prereqs, l.id] }))} />{l.title}</label>)}</div></Field>
          <label className="toggle-inline small"><input type="checkbox" checked={addForm.publish} onChange={(e) => setAddForm({ ...addForm, publish: e.target.checked })} /> Publish immediately (otherwise it starts as a draft)</label>
        </form>
      </Modal>
      <ConfirmDialog open={Boolean(archiveTarget)} title={`Archive “${archiveTarget?.title || ''}”?`} message="Archived custom lessons disappear from the Teach Map and lesson catalog. Existing user progress rows stay in the database but are hidden. This cannot be undone from the panel." confirmLabel="Archive lesson" danger onConfirm={() => void archiveLesson()} onCancel={() => setArchiveTarget(null)} />
    </div>
  );
}

function TeachMapTab() {
  const { toast } = useApp();
  const [lessons, setLessons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [coords, setCoords] = useState<Record<string, { x: number; y: number }>>({});
  const [savingId, setSavingId] = useState('');
  const load = async () => {
    setError('');
    try { const d = await get('/api/owner/lessons'); const list = (d.lessons || []).filter((l: any) => l.status !== 'archived'); setLessons(list); setCoords(Object.fromEntries(list.map((l: any) => [l.id, { x: Number(l.x) || 0, y: Number(l.y) || 0 }]))); }
    catch (e: any) { setError(e.message || 'Could not load Teach Map positions.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const savePos = async (l: any) => {
    const c = coords[l.id]; setSavingId(l.id);
    try { await put(`/api/owner/teachmap/${l.id}/position`, { x: c.x, y: c.y }); toast(`Saved map position for “${l.title}”.`, 'success'); }
    catch (e: any) { toast(e.message || 'Could not save position.', 'error'); } finally { setSavingId(''); }
  };
  if (loading) return <Loading label="Loading Teach Map editor…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  const branches = Array.from(new Set(lessons.map((l) => l.branch)));
  return (
    <div className="owner-tab-body">
      <div className="card">
        <div className="card-head"><div><div className="eyebrow"><MapIcon size={12} /> Teach Map editing</div><h3>Branches and node positions</h3><p className="muted small">Add lessons or new branch names in Curriculum; they appear here and on the Teach Map immediately. Set exact positions below, or open the interactive map in Owner Mode and drag nodes directly.</p></div><div className="row gap-8"><Link to="/teachmap" className="btn btn-primary btn-sm"><ExternalLink size={14} /> Open interactive map</Link><button className="btn btn-ghost btn-sm" onClick={() => void load()}><RefreshCw size={14} /> Refresh</button></div></div>
        <div className="branch-pills">{branches.map((b) => <span key={b} className="chip active">{b} <span className="chip-count">{lessons.filter((l) => l.branch === b).length}</span></span>)}</div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Lesson</th><th>Branch</th><th>Status</th><th>Prerequisites</th><th>X</th><th>Y</th><th>Learners</th><th></th></tr></thead>
            <tbody>
              {lessons.map((l) => (
                <tr key={l.id}>
                  <td><strong className="small">{l.title}</strong><div className="tiny muted">{l.id}</div></td>
                  <td><span className="row gap-6"><i className="branch-dot" style={{ background: l.branchColor }} />{l.branch}</span></td>
                  <td><Badge tone={l.status === 'published' ? 'green' : l.status === 'draft' ? 'purple' : 'red'}>{l.status}</Badge></td>
                  <td className="tiny muted">{l.prereqs?.length ? l.prereqs.map((p: string) => lessons.find((x) => x.id === p)?.title || p).join(', ') : '—'}</td>
                  <td><input className="input input-xs" type="number" min={0} max={2400} value={coords[l.id]?.x ?? l.x} onChange={(e) => setCoords((c) => ({ ...c, [l.id]: { x: Number(e.target.value), y: c[l.id]?.y ?? l.y } }))} /></td>
                  <td><input className="input input-xs" type="number" min={0} max={1600} value={coords[l.id]?.y ?? l.y} onChange={(e) => setCoords((c) => ({ ...c, [l.id]: { x: c[l.id]?.x ?? l.x, y: Number(e.target.value) } }))} /></td>
                  <td className="tiny muted">{l.started} started · {l.mastered} mastered</td>
                  <td><button className="btn btn-primary btn-xs" onClick={() => void savePos(l)} disabled={savingId !== ''}>{savingId === l.id ? <Spinner size={12} /> : <Save size={12} />} Save</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const AI_PRESETS: Record<string, { provider: string; baseUrl: string; model: string; transcriptionModel?: string; note: string }> = {
  'Ollama (local)': { provider: 'ollama', baseUrl: 'http://127.0.0.1:11434', model: 'gemma3:4b', note: 'No API key needed. Runs on this computer.' },
  'Groq (free)': { provider: 'groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b', transcriptionModel: 'whisper-large-v3-turbo', note: 'Free plan, no card. About 100 requests and 200K tokens a day. Strong 120B open model, very fast. Whisper voice input included.' },
  'Gemini (free)': { provider: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.5-flash-lite', transcriptionModel: 'whisper-1', note: 'Free key from Google AI Studio. About 500 requests a day on Flash-Lite. Google uses free-tier data to improve its products.' },
  'OpenAI-compatible': { provider: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', note: 'Requires an API key.' },
  'OpenRouter': { provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', note: 'Requires an OpenRouter API key.' },
};

function AIConfigTab() {
  const { toast, refreshConfig, config } = useApp();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState<any>({ provider: 'ollama', baseUrl: 'http://127.0.0.1:11434', model: 'gemma3:4b', transcriptionModel: 'whisper-1', temperature: 0.5, maxTokens: 700, enabled: true, systemPrompt: '', apiKey: '', clearKey: false });
  const [saving, setSaving] = useState(false);
  const [healthBusy, setHealthBusy] = useState(false);
  const [testPrompt, setTestPrompt] = useState('Reply with exactly: PRESIDENT LOUIE AI ONLINE');
  const [testBusy, setTestBusy] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);

  const load = async (showSpinner = false) => {
    if (showSpinner) setHealthBusy(true); else setLoading(true);
    setError('');
    try {
      const d = await get('/api/owner/ai-config'); setData(d);
      const c = d.config || {};
      setForm((f: any) => ({ ...f, provider: c.provider || 'ollama', baseUrl: c.baseUrl || '', model: c.model || '', transcriptionModel: c.transcriptionModel || 'whisper-1', temperature: c.temperature ?? 0.5, maxTokens: c.maxTokens ?? 700, enabled: c.enabled !== false, systemPrompt: c.systemPrompt || '', apiKey: '', clearKey: false }));
    } catch (e: any) { setError(e.message || 'Could not load AI configuration.'); } finally { setLoading(false); setHealthBusy(false); }
  };
  useEffect(() => { void load(); }, []);
  const applyPreset = (name: string) => { const p = AI_PRESETS[name]; if (!p) return; setForm((f: any) => ({ ...f, provider: p.provider, baseUrl: p.baseUrl, model: p.model, ...(p.transcriptionModel ? { transcriptionModel: p.transcriptionModel } : {}) })); toast(`${name} preset loaded. Add an API key if the provider needs one, then save.`, 'info'); };
  const save = async () => {
    setSaving(true);
    try {
      const body: any = { provider: form.provider, baseUrl: form.baseUrl, model: form.model, transcriptionModel: form.transcriptionModel, temperature: Number(form.temperature), maxTokens: Number(form.maxTokens), enabled: Boolean(form.enabled), systemPrompt: form.systemPrompt };
      if (form.apiKey.trim()) body.apiKey = form.apiKey.trim();
      if (form.clearKey) body.clearKey = true;
      const d = await put('/api/owner/ai-config', body); setData({ config: d.config, health: d.health, enabled: d.enabled });
      setForm((f: any) => ({ ...f, apiKey: '', clearKey: false })); toast(d.message || 'AI configuration saved.', 'success'); await refreshConfig();
    } catch (e: any) { toast(e.message || 'Could not save AI configuration.', 'error'); } finally { setSaving(false); }
  };
  const runTest = async () => {
    if (!testPrompt.trim()) return; setTestBusy(true); setTestResult(null);
    try { const r = await post('/api/owner/ai-config/test', { prompt: testPrompt }); setTestResult(r); toast(`AI replied in ${r.latencyMs} ms via ${r.engine}.`, 'success'); }
    catch (e: any) { setTestResult({ error: e.message || 'AI test failed.' }); toast(e.message || 'AI test failed.', 'error'); } finally { setTestBusy(false); }
  };

  if (loading) return <Loading label="Checking AI configuration…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  const h = data?.health || {};
  return (
    <div className="owner-tab-body">
      <div className="ai-layout">
        <div className="card">
          <div className="card-head"><div><div className="eyebrow"><Cpu size={12} /> AI Configuration</div><h3>Model provider and generation settings</h3></div><Badge tone={h.ok ? 'green' : 'red'}>{h.ok ? <><Wifi size={12} /> ONLINE</> : <><WifiOff size={12} /> OFFLINE</>}</Badge></div>
          <div className={cx('health-banner', h.ok ? 'ok' : 'bad')}>
            <div className="small"><strong>{h.ok ? 'Provider reachable' : 'Provider not reachable'}</strong><div className="tiny muted">{h.ok ? `${data?.config?.provider} · ${h.model || data?.config?.model} · ${h.latencyMs ?? '—'} ms${h.note ? ` · ${h.note}` : ''}` : (h.error || 'Could not connect. Local reasoning fallback stays available.')}</div></div>
            <button className="btn btn-ghost btn-sm" onClick={() => void load(true)} disabled={healthBusy}>{healthBusy ? <Spinner size={13} /> : <RefreshCw size={13} />} Recheck</button>
          </div>
          <div className="row gap-8 wrap mt-12">{Object.keys(AI_PRESETS).map((name) => <button key={name} className="chip" onClick={() => applyPreset(name)} title={AI_PRESETS[name].note}>{name}</button>)}</div>
          <div className="form-row two mt-12">
            <Field label="Provider" hint="ollama, groq, gemini, openai, openrouter, or any OpenAI-compatible provider name."><input className="input" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })} /></Field>
            <Field label="Model"><input className="input" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} /></Field>
          </div>
          <Field label="Base URL"><input className="input" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} placeholder="http://127.0.0.1:11434 or https://api.openai.com/v1" /></Field>
          <div className="form-row three">
            <Field label="Transcription model" hint="Used for remote speech-to-text (e.g. whisper-1)."><input className="input" value={form.transcriptionModel} onChange={(e) => setForm({ ...form, transcriptionModel: e.target.value })} /></Field>
            <Field label="Temperature"><input className="input" type="number" min={0} max={1.5} step={0.05} value={form.temperature} onChange={(e) => setForm({ ...form, temperature: e.target.value })} /></Field>
            <Field label="Max output tokens"><input className="input" type="number" min={64} max={4096} step={32} value={form.maxTokens} onChange={(e) => setForm({ ...form, maxTokens: e.target.value })} /></Field>
          </div>
          <div className="form-row two">
            <Field label="API key" hint={data?.config?.hasKey ? 'A key is stored (encrypted). Leave blank to keep it. It is never sent back to the browser.' : 'No key stored. Local Ollama does not need one.'}><input className="input" type="password" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value, clearKey: false })} placeholder={data?.config?.hasKey ? '•••••••••••• (stored — leave blank to keep)' : 'Paste a new API key…'} autoComplete="off" /></Field>
            <div className="field"><span className="field-label">Stored key</span><div className="row gap-8 align-center"><Badge tone={data?.config?.hasKey ? 'green' : 'gray'}>{data?.config?.hasKey ? 'KEY ENCRYPTED ON SERVER' : 'NO KEY STORED'}</Badge>{data?.config?.hasKey && <label className="toggle-inline tiny"><input type="checkbox" checked={form.clearKey} onChange={(e) => setForm({ ...form, clearKey: e.target.checked, apiKey: '' })} /> Remove stored key on save</label>}</div></div>
          </div>
          <label className="toggle-inline small"><input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /> <span><strong>Enable AI models</strong><small className="tiny muted block">When off, every feature uses the local reasoning engine. Lessons, analysis, responses, scoring, and practice still work.</small></span></label>
          <Field label="Extra system prompt (applies to every AI task)"><textarea className="input" rows={2} value={form.systemPrompt} onChange={(e) => setForm({ ...form, systemPrompt: e.target.value })} placeholder="Optional: a tone or style rule for the model." maxLength={2000} /></Field>
          <div className="row gap-8 wrap sticky-save"><button className="btn btn-primary" onClick={() => void save()} disabled={saving}>{saving ? <Spinner size={15} /> : <Save size={15} />} Save AI configuration</button><span className="tiny muted grow"><ShieldCheck size={12} /> Keys use AES-256-GCM encryption at rest. They are never returned by any API response or logged.</span></div>
        </div>
        <div className="stack gap-12">
          <div className="card">
            <div className="card-head"><div><div className="eyebrow"><Zap size={12} /> Connection test</div><h3>Ask the model directly</h3></div></div>
            <textarea className="input" rows={2} value={testPrompt} onChange={(e) => setTestPrompt(e.target.value)} />
            <button className="btn btn-primary btn-sm mt-8" onClick={() => void runTest()} disabled={testBusy}>{testBusy ? <Spinner size={14} /> : <Play size={14} />} {testBusy ? 'Waiting for model…' : 'Run AI test'}</button>
            {testResult && (testResult.error ? <ErrorBox>{testResult.error}</ErrorBox> : <div className="ai-test-result"><div className="row gap-6 wrap"><Badge tone="green">REPLY</Badge><Badge tone="purple">{engineLabel(testResult.engine)}</Badge><span className="tiny muted">{testResult.latencyMs} ms</span></div><p className="small mt-8">{testResult.output}</p></div>)}
          </div>
          <div className="card">
            <div className="eyebrow">Current public state</div>
            <div className="snap-row"><span className="small muted">App AI status</span><strong className="small">{config?.ai?.enabled && config?.ai?.available ? 'Model ready' : (config?.ai?.enabled ? 'Local fallback' : 'Off / fallback')}</strong></div>
            <div className="snap-row"><span className="small muted">Provider</span><strong className="small">{data?.config?.provider}</strong></div>
            <div className="snap-row"><span className="small muted">Model</span><strong className="small">{data?.config?.model}</strong></div>
            <div className="snap-row"><span className="small muted">Stored key</span><strong className="small">{data?.config?.hasKey ? 'Yes (hidden)' : 'No'}</strong></div>
            <div className="tiny muted mt-8">All AI calls fall back to the local reasoning engine on failure, and the UI shows the engine that answered. Fine-tune prompts in Developer Mode → Prompts.</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function WhiteboardConfigTab() {
  const { toast, refreshConfig } = useApp();
  const [cfg, setCfg] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const load = async () => {
    setError('');
    try { const d = await get('/api/owner/whiteboard-config'); setCfg(d.config); } catch (e: any) { setError(e.message || 'Could not load whiteboard configuration.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const save = async () => {
    setSaving(true);
    try { const d = await put('/api/owner/whiteboard-config', cfg); setCfg(d.config); await refreshConfig(); toast(d.message || 'Whiteboard configuration saved.', 'success'); }
    catch (e: any) { toast(e.message || 'Could not save whiteboard configuration.', 'error'); } finally { setSaving(false); }
  };
  if (loading) return <Loading label="Loading whiteboard settings…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  const colors = ['#ff4d5a', '#f4f7ff', '#4d8dff', '#f2c14e', '#42d392', '#a78bfa', '#46d9e8', '#fb923c'];
  return (
    <div className="owner-tab-body">
      <div className="wb-config-layout">
        <div className="card">
          <div className="card-head"><div><div className="eyebrow"><PenTool size={12} /> Whiteboard Configuration</div><h3>Defaults for every new board</h3></div><Badge tone="blue">LIVE BEHAVIOR</Badge></div>
          <label className="settings-toggle"><input type="checkbox" checked={Boolean(cfg.grid)} onChange={(e) => setCfg({ ...cfg, grid: e.target.checked })} /><span><strong className="small">Show grid by default</strong><small className="tiny muted block">The Whiteboard Studio starts with the grid on. Users can still toggle it per session.</small></span></label>
          <label className="settings-toggle"><input type="checkbox" checked={Boolean(cfg.snap)} onChange={(e) => setCfg({ ...cfg, snap: e.target.checked })} /><span><strong className="small">Snap new shapes and lines to the grid</strong><small className="tiny muted block">When on, the studio starts with grid snapping (25-unit steps) enabled for new lines, arrows, shapes, and text positions.</small></span></label>
          <div className="field"><span className="field-label">Default stroke colour</span><div className="wb-colors">{colors.map((c) => <button key={c} className={cx('color-swatch', cfg.defaultColor?.toLowerCase() === c.toLowerCase() && 'active')} style={{ background: c }} onClick={() => setCfg({ ...cfg, defaultColor: c })} title={c} />)}<input type="color" className="color-input" value={cfg.defaultColor || '#ff4d5a'} onChange={(e) => setCfg({ ...cfg, defaultColor: e.target.value })} /></div><span className="field-hint">Used as the starting colour in the studio and in lesson overlays.</span></div>
          <label className="field"><span className="field-label">Replay playback speed · {Number(cfg.playbackSpeed || 1).toFixed(2)}×</span><input type="range" min={0.5} max={2} step={0.05} value={cfg.playbackSpeed || 1} onChange={(e) => setCfg({ ...cfg, playbackSpeed: Number(e.target.value) })} /><div className="between tiny muted"><span>0.5× slower</span><span>2× faster</span></div><span className="field-hint">Controls the Step-by-step replay speed in the Whiteboard Studio timeline.</span></label>
          <div className="row gap-8 wrap sticky-save"><button className="btn btn-primary" onClick={() => void save()} disabled={saving}>{saving ? <Spinner size={15} /> : <Save size={15} />} Save whiteboard config</button><Link to="/whiteboard?test=1" className="btn btn-ghost"><Play size={15} /> Run live self-test</Link></div>
        </div>
        <div className="card">
          <div className="eyebrow">Whiteboard diagnostics</div>
          <p className="small muted">The live self-test builds a 13-operation Modus Ponens board step by step and verifies element counts, unique IDs, and replay frames. Developer Mode adds a server-verified drawing synchronization checksum test.</p>
          <ul className="dot-list small"><li>Supported elements: text, rectangle, ellipse, line, arrow, freehand path, highlighter stroke.</li><li>Operations: add, remove, clear. Every user stroke is recorded for replay.</li><li>Exports: PNG (1600×1000), SVG, and JSON with replay frames.</li><li>Saved diagrams are per-account and sync across web and desktop.</li></ul>
          <Link to="/whiteboard" className="btn btn-ghost btn-sm"><ExternalLink size={14} /> Open Whiteboard Studio</Link>
        </div>
      </div>
    </div>
  );
}

function AnalyticsTab() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = async () => {
    setError('');
    try { const d = await get('/api/owner/analytics'); setData(d.analytics); } catch (e: any) { setError(e.message || 'Could not load analytics.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  if (loading) return <Loading label="Crunching analytics…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  const a = data || {}; const maxEvents = Math.max(1, ...(a.activityByDay || []).map((d: any) => d.events || 0)); const maxSignups = Math.max(1, ...(a.signupsByDay || []).map((d: any) => d.count || 0));
  return (
    <div className="owner-tab-body">
      <div className="row between wrap gap-8"><div className="small muted">Generated {formatDate(a.generatedAt, true)} · Last 7 days</div><button className="btn btn-ghost btn-sm" onClick={() => { setLoading(true); void load(); }}><RefreshCw size={14} /> Refresh</button></div>
      <div className="stats-grid three">
        <StatCard label="Total Users" value={a.totals?.users || 0} sub="Registered accounts" tone="blue" />
        <StatCard label="Weekly Activity Events" value={a.totals?.weeklyEvents || 0} sub="Across all accounts" tone="green" />
        <StatCard label="Published Lessons Tracked" value={(a.lessonMastery || []).length} sub="Mastery breakdown below" tone="gold" />
      </div>
      <div className="analysis-grid two">
        <div className="card"><div className="card-head"><h3>Activity — last 7 days</h3><span className="tiny muted">Events per day</span></div><div className="bar-chart">{(a.activityByDay || []).map((d: any) => <div key={d.date} className="bar-col" title={`${d.date}: ${d.events} events`}><span className="bar-val">{d.events}</span><div className="bar-track"><div className="bar-fill blue" style={{ height: `${(d.events / maxEvents) * 100}%` }} /></div><span className="bar-label">{d.date.slice(5)}</span></div>)}</div></div>
        <div className="card"><div className="card-head"><h3>New accounts — last 7 days</h3><span className="tiny muted">Signups per day</span></div><div className="bar-chart">{(a.signupsByDay || []).map((d: any) => <div key={d.date} className="bar-col" title={`${d.date}: ${d.count} signups`}><span className="bar-val">{d.count}</span><div className="bar-track"><div className="bar-fill red" style={{ height: `${(d.count / maxSignups) * 100}%` }} /></div><span className="bar-label">{d.date.slice(5)}</span></div>)}</div></div>
      </div>
      <div className="card">
        <div className="card-head"><h3>Lesson mastery across all students</h3><span className="tiny muted">Top 20 published lessons</span></div>
        <div className="table-scroll"><table className="data-table"><thead><tr><th>Lesson</th><th>Branch</th><th>Mastered</th><th>Learning</th><th>Started</th><th>Mastery rate</th></tr></thead><tbody>{(a.lessonMastery || []).map((l: any) => { const rate = l.started ? Math.round((Number(l.mastered || 0) / l.started) * 100) : 0; return <tr key={l.id}><td><strong className="small">{l.title}</strong></td><td className="tiny muted">{l.branch}</td><td>{l.mastered || 0}</td><td>{l.learning || 0}</td><td>{l.started || 0}</td><td><div className="row gap-6"><div className="grow"><ProgressBar value={rate} tone={rate >= 60 ? 'green' : 'blue'} height={5} /></div><span className="tiny">{rate}%</span></div></td></tr>; })}</tbody></table></div>
      </div>
      <div className="analysis-grid two">
        <div className="card"><div className="card-head"><h3>Debate tool usage</h3></div>{(a.kindCounts || []).length === 0 ? <p className="muted small">No debates recorded yet.</p> : (a.kindCounts || []).map((k: any) => <div key={k.kind} className="snap-row"><span className="small muted">{k.kind}</span><strong>{k.n}</strong></div>)}</div>
        <div className="card"><div className="card-head"><h3>AI usage by task — 7 days</h3></div>{(a.aiByTask || []).length === 0 ? <p className="muted small">No AI calls recorded in this period.</p> : (a.aiByTask || []).map((t: any) => <div key={t.task} className="snap-row"><span className="small muted">{t.task}</span><span className="small">{t.n} calls · {t.ok || 0} ok · {Math.round(t.avgMs || 0)} ms</span></div>)}</div>
      </div>
    </div>
  );
}

function FeaturesTab() {
  const { toast, refreshConfig } = useApp();
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const load = async () => {
    setError('');
    try { const d = await get('/api/owner/features'); setFlags(d.flags || {}); } catch (e: any) { setError(e.message || 'Could not load feature flags.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const save = async () => {
    setSaving(true);
    try { const d = await put('/api/owner/features', { flags }); setFlags(d.flags || flags); await refreshConfig(); toast(d.message || 'Feature flags saved.', 'success'); }
    catch (e: any) { toast(e.message || 'Could not save feature flags.', 'error'); } finally { setSaving(false); }
  };
  if (loading) return <Loading label="Loading feature flags…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  return (
    <div className="owner-tab-body">
      <div className="card">
        <div className="card-head"><div><div className="eyebrow"><SlidersHorizontal size={12} /> Feature Management</div><h3>Turn academy features on or off</h3><p className="muted small">Changes are enforced by the server. When a feature is off, its pages explain the restriction and its API refuses the action. Lessons, whiteboard, and local reasoning always stay available.</p></div><Badge tone="blue">ADMIN CONTROLLED</Badge></div>
        <div className="flag-grid">
          {Object.keys(FLAG_INFO).map((key) => {
            const info = FLAG_INFO[key]; const experimental = key === 'experimentalWhiteboard';
            return (
              <label key={key} className={cx('flag-card', flags[key] && 'on', experimental && 'reserved')}>
                <div className="row between"><strong className="small">{info.label}</strong><input type="checkbox" checked={Boolean(flags[key])} onChange={(e) => setFlags((f) => ({ ...f, [key]: e.target.checked }))} disabled={experimental} /></div>
                <p className="tiny muted">{info.desc}</p>
                <Badge tone={experimental ? 'gray' : flags[key] ? 'green' : 'red'}>{experimental ? 'RESERVED' : flags[key] ? 'ENABLED' : 'DISABLED'}</Badge>
              </label>
            );
          })}
        </div>
        <div className="row gap-8 wrap sticky-save"><button className="btn btn-primary" onClick={() => void save()} disabled={saving}>{saving ? <Spinner size={15} /> : <Save size={15} />} Save feature flags</button><span className="tiny muted grow">Refreshing the config updates the website and desktop UI immediately after save.</span></div>
      </div>
    </div>
  );
}

function pageLabel(path: string) {
  const clean = String(path || '/').split('?')[0].split('#')[0] || '/';
  const labels: Record<string, string> = {
    '/': 'Home', '/home': 'Home', '/learn': 'Learn', '/teachmap': 'Teach Map', '/whiteboard': 'Whiteboard',
    '/analyzer': 'Debate Analyzer', '/generator': 'Response Generator', '/live': 'Live Debate',
    '/practice': 'Practice Arena', '/library': 'Knowledge Library', '/arguments': 'My Arguments',
    '/history': 'Debate History', '/achievements': 'Achievements', '/profile': 'Profile', '/settings': 'Settings',
    '/owner': 'Owner Panel', '/developer': 'Developer Mode',
  };
  if (labels[clean]) return labels[clean];
  if (clean.startsWith('/learn/')) return 'Lesson';
  if (clean.startsWith('/owner')) return 'Owner Panel';
  if (clean.startsWith('/developer')) return 'Developer Mode';
  return clean;
}

function PresenceTab() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    setError('');
    try { setData(await get('/api/owner/presence')); }
    catch (e: any) { setError(e.message || 'Could not load who is online.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    void load(true);
    const timer = window.setInterval(() => { void load(false); }, 15000);
    return () => window.clearInterval(timer);
  }, [load]);
  if (loading) return <Loading label="Checking who is online…" />;
  if (error) return <ErrorBox onRetry={() => void load(true)}>{error}</ErrorBox>;
  const online = data?.online || [];
  const recent = data?.recent || [];
  const minutes = Math.max(1, Math.round((data?.onlineWindowSec || 120) / 60));
  const deviceTone = (d: string) => d === 'mobile' ? 'purple' : d === 'desktop' ? 'blue' : 'gray';
  const deviceText = (d: string) => d === 'mobile' ? 'Mobile' : d === 'desktop' ? 'Desktop app' : 'Web';
  return (
    <div className="owner-tab-body">
      <div className="stats-grid three">
        <StatCard label="Online Now" value={online.length} sub={`Active in the last ${minutes} minute${minutes === 1 ? '' : 's'}`} tone="green" icon={<Wifi size={18} />} />
        <StatCard label="Online on Mobile" value={online.filter((u: any) => u.device === 'mobile').length} sub="Phones and tablets" tone="blue" icon={<Users size={18} />} />
        <StatCard label="Registered Users" value={data?.totalUsers || 0} sub={`${online.length} of ${data?.totalUsers || 0} online right now`} tone="gold" icon={<Users size={18} />} />
      </div>
      <div className="card">
        <div className="card-head">
          <div><div className="eyebrow"><Wifi size={12} /> Live presence</div><h3>People online right now</h3><p className="muted small">This list refreshes every 15 seconds. A user counts as online when their browser checked in during the last {minutes} minute{minutes === 1 ? '' : 's'}.</p></div>
          <button className="btn btn-ghost btn-sm" onClick={() => void load(false)}><RefreshCw size={14} /> Refresh</button>
        </div>
        {online.length === 0 ? (
          <EmptyState icon="◌" title="No one is online right now">Open the website in another browser or tell a student to sign in. They will appear here within a few seconds.</EmptyState>
        ) : (
          <div className="table-scroll"><table className="data-table">
            <thead><tr><th>User</th><th>Status</th><th>Page</th><th>Device</th><th>Mode</th><th>Last seen</th></tr></thead>
            <tbody>{online.map((u: any) => (
              <tr key={u.userId}>
                <td><strong className="small">{u.displayName || u.username}</strong><div className="tiny muted">@{u.username}{u.role === 'owner' ? ' · Owner' : ''}</div></td>
                <td><Badge tone="green"><span className="status-dot online" /> ONLINE</Badge></td>
                <td className="small">{pageLabel(u.path)}</td>
                <td><Badge tone={deviceTone(u.device)}>{deviceText(u.device).toUpperCase()}</Badge></td>
                <td className="small">{String(u.role === 'owner' ? u.mode : 'student').toUpperCase()}</td>
                <td className="tiny muted" title={formatDate(u.lastSeen, true)}>{timeAgo(u.lastSeen)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
      <div className="card">
        <div className="card-head"><div><div className="eyebrow">Recently seen</div><h3>Users who went offline</h3></div></div>
        {recent.length === 0 ? <p className="muted small">No offline users yet. People who sign out or leave are removed. People who lose their connection move here after a few minutes.</p> : (
          <div className="table-scroll"><table className="data-table">
            <thead><tr><th>User</th><th>Last page</th><th>Device</th><th>Last seen</th></tr></thead>
            <tbody>{recent.map((u: any) => (
              <tr key={u.userId}>
                <td><strong className="small">{u.displayName || u.username}</strong><div className="tiny muted">@{u.username}</div></td>
                <td className="small">{pageLabel(u.path)}</td>
                <td><Badge tone={deviceTone(u.device)}>{deviceText(u.device).toUpperCase()}</Badge></td>
                <td className="tiny muted" title={formatDate(u.lastSeen, true)}>{timeAgo(u.lastSeen)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
    </div>
  );
}

function AnnouncementsTab() {
  const { toast, refreshAnnouncements } = useApp();
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [level, setLevel] = useState<'info' | 'warning' | 'urgent'>('info');
  const [sending, setSending] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError('');
    try { const d = await get('/api/owner/announcements'); setList(d.announcements || []); }
    catch (e: any) { setError(e.message || 'Could not load announcements.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const send = async () => {
    const text = message.trim();
    if (text.length < 2) { toast('Write an announcement first.', 'info'); return; }
    setSending(true);
    try {
      const d = await post('/api/owner/announcements', { message: text, level });
      setList(d.announcements || []); setMessage('');
      await refreshAnnouncements();
      toast(d.message || 'Announcement sent.', 'success');
    } catch (e: any) { toast(e.message || 'Could not send the announcement.', 'error'); }
    finally { setSending(false); }
  };
  const toggle = async (a: any) => {
    setBusyId(a.id);
    try {
      const d = await post(`/api/owner/announcements/${a.id}/toggle`, {});
      setList(d.announcements || []);
      await refreshAnnouncements();
      toast(d.message || 'Announcement updated.', 'success');
    } catch (e: any) { toast(e.message || 'Could not update the announcement.', 'error'); }
    finally { setBusyId(''); }
  };
  const remove = async () => {
    if (!deleteId) return;
    const id = deleteId; setBusyId(id);
    try {
      const d = await del(`/api/owner/announcements/${id}`);
      setList(d.announcements || []); setDeleteId(null);
      await refreshAnnouncements();
      toast(d.message || 'Announcement deleted.', 'success');
    } catch (e: any) { toast(e.message || 'Could not delete the announcement.', 'error'); }
    finally { setBusyId(''); }
  };
  if (loading) return <Loading label="Loading announcements…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  return (
    <div className="owner-tab-body">
      <div className="analysis-grid two">
        <div className="card">
          <div className="card-head"><div><div className="eyebrow"><Megaphone size={12} /> Send announcement</div><h3>Message everyone on the website</h3></div><Badge tone="blue">LIVE BANNER</Badge></div>
          <p className="small muted">The message shows as a banner at the top of every page for signed-in users. Each user can dismiss it on their own screen.</p>
          <label className="field mt-12"><span className="field-label">Announcement text</span><textarea className="input mt-8" rows={4} maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Example: Debate club meets Friday at 4 PM in the library." /></label>
          <div className="between tiny muted mt-4"><span>{message.length}/500 characters</span></div>
          <div className="field mt-12"><span className="field-label">Style</span><div className="row gap-8 wrap">
            {(['info', 'warning', 'urgent'] as const).map((l) => <button key={l} type="button" className={cx('btn btn-sm', level === l ? 'btn-primary' : 'btn-ghost')} onClick={() => setLevel(l)}>{l === 'info' ? 'Info' : l === 'warning' ? 'Important' : 'Urgent'}</button>)}
          </div></div>
          <button className="btn btn-primary mt-12" onClick={() => void send()} disabled={sending || message.trim().length < 2}>{sending ? <Spinner size={15} /> : <Send size={15} />} Send announcement</button>
        </div>
        <div className="card">
          <div className="card-head"><div><div className="eyebrow">History</div><h3>Sent announcements</h3></div><button className="btn btn-ghost btn-sm" onClick={() => void load()}><RefreshCw size={14} /> Refresh</button></div>
          {list.length === 0 ? <p className="muted small">No announcements yet.</p> : (
            <div className="announcement-owner-list">{list.map((a: any) => (
              <div key={a.id} className="announcement-owner-row">
                <div className="grow min0">
                  <div className="row gap-6 wrap"><Badge tone={a.level === 'urgent' ? 'red' : a.level === 'warning' ? 'gold' : 'blue'}>{String(a.level).toUpperCase()}</Badge><Badge tone={a.active ? 'green' : 'gray'}>{a.active ? 'ACTIVE' : 'HIDDEN'}</Badge><span className="tiny muted">{formatDate(a.createdAt, true)}</span></div>
                  <p className="small mt-4">{a.message}</p>
                </div>
                <div className="row gap-6">
                  <button className="btn btn-ghost btn-xs" onClick={() => void toggle(a)} disabled={busyId === a.id}>{a.active ? 'Hide' : 'Show'}</button>
                  <button className="icon-btn" title="Delete announcement" onClick={() => setDeleteId(a.id)}><Trash2 size={14} /></button>
                </div>
              </div>
            ))}</div>
          )}
        </div>
      </div>
      <ConfirmDialog open={deleteId !== null} title="Delete this announcement?" message="It will be removed from the website and from this list. This cannot be undone." confirmLabel="Delete" danger busy={busyId !== '' && busyId === deleteId} onConfirm={() => void remove()} onCancel={() => setDeleteId(null)} />
    </div>
  );
}

function BackupsTab() {
  const { toast, config } = useApp();
  const [data, setData] = useState<any>(null);
  const [health, setHealth] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => {
    setError('');
    try { const [b, h] = await Promise.all([get('/api/owner/backups'), get('/api/health')]); setData(b); setHealth(h); }
    catch (e: any) { setError(e.message || 'Could not load backups and health.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const create = async () => {
    setBusy(true);
    try { const d = await post('/api/owner/backups', {}); setData({ backups: d.backups, directory: 'data/backups' }); toast(d.message || 'Backup created.', 'success'); }
    catch (e: any) { toast(e.message || 'Backup failed.', 'error'); } finally { setBusy(false); }
  };
  if (loading) return <Loading label="Checking system health…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  return (
    <div className="owner-tab-body">
      <div className="analysis-grid two">
        <div className="card">
          <div className="card-head"><div><div className="eyebrow"><ShieldCheck size={12} /> System health</div><h3>Core services</h3></div><Badge tone={health?.ok ? 'green' : 'red'}>{health?.ok ? 'ONLINE' : 'ISSUE'}</Badge></div>
          <div className="snap-row"><span className="small muted">API server</span><strong className="small">{health?.ok ? 'Healthy' : 'Unavailable'}</strong></div>
          <div className="snap-row"><span className="small muted">SQLite database</span><strong className="small">{health?.database ? 'Connected' : 'Error'}</strong></div>
          <div className="snap-row"><span className="small muted">Version</span><strong className="small">{config?.version || health?.version || '1.0.0'}</strong></div>
          <div className="snap-row"><span className="small muted">Uptime</span><strong className="small">{Math.round((health?.uptimeSec || 0) / 60)} minutes</strong></div>
          <div className="snap-row"><span className="small muted">Deployment</span><strong className="small">{health?.desktopServer ? 'Desktop server' : 'Web / local server'}</strong></div>
          <div className="snap-row"><span className="small muted">AI engine</span><strong className="small">{config?.ai?.enabled && config?.ai?.available ? `${config.ai.provider} · ${config.ai.model}` : 'Local fallback'}</strong></div>
          <div className="tiny muted mt-8">For logs, performance metrics, API connectivity probes, feature flags, and the debug console, switch to Developer Mode.</div>
        </div>
        <div className="card">
          <div className="card-head"><div><div className="eyebrow"><Database size={12} /> Backups</div><h3>Database snapshots</h3></div><button className="btn btn-primary btn-sm" onClick={() => void create()} disabled={busy}>{busy ? <Spinner size={14} /> : <Plus size={14} />} Create backup</button></div>
          <p className="small muted">Backups use SQLite <code>VACUUM INTO</code> for a consistent snapshot. Automatic backups are also made when the server starts and on a schedule. The newest 12 backups are kept.</p>
          <div className="backup-list">
            {(data?.backups || []).length === 0 && <div className="tiny muted">No backups yet. Create the first one now.</div>}
            {(data?.backups || []).map((b: any) => <div key={b.filename} className="backup-row"><Database size={15} className="accent-blue" /><div className="grow min0"><strong className="small ellipsis block">{b.filename}</strong><span className="tiny muted">{(b.size / 1024).toFixed(1)} KB · {formatDate(b.modifiedAt, true)}</span></div><CheckCircle2 size={15} className="accent-green" /></div>)}
          </div>
          <div className="tiny muted mt-8">Backup folder: <code>{data?.directory || 'data/backups'}</code>. Restoring a backup is a manual server operation to avoid accidental data loss.</div>
        </div>
      </div>
    </div>
  );
}
