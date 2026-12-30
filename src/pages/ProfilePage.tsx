import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserRound, ShieldCheck, KeyRound, Copy, Check, Save, Trophy, Crown, LogOut, GraduationCap, Swords, ScanSearch, PenTool, Mail, Calendar, Sparkles, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get, post, patch, del, copyText, cx, formatDate, difficultyColor } from '../lib/api';
import { LouieCharacter } from '../components/LouieCharacter';
import { Badge, ErrorBox, Field, Loading, Modal, PageHeader, ProgressBar, ScoreRing, Spinner, StatCard } from '../components/UI';

export function ProfilePage() {
  const { user, settings, refreshMe, logout, toast, config } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [savingName, setSavingName] = useState(false);
  const [curPw, setCurPw] = useState(''); const [newPw, setNewPw] = useState(''); const [confirmPw, setConfirmPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false); const [pwError, setPwError] = useState('');
  const [recPw, setRecPw] = useState(''); const [recBusy, setRecBusy] = useState(false); const [recCode, setRecCode] = useState(''); const [recError, setRecError] = useState(''); const [copied, setCopied] = useState(false);
  const [delOpen, setDelOpen] = useState(false); const [delPw, setDelPw] = useState(''); const [delBusy, setDelBusy] = useState(false); const [delError, setDelError] = useState('');

  const load = async () => {
    setError('');
    try { const d = await get('/api/profile/overview'); setData(d); setDisplayName(d.user.displayName); }
    catch (e: any) { setError(e.message || 'Could not load profile.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const saveName = async (e: FormEvent) => {
    e.preventDefault(); setSavingName(true);
    try { await patch('/api/profile', { displayName }); await refreshMe(); toast('Display name updated.', 'success'); void load(); }
    catch (err: any) { toast(err.message || 'Could not update display name.', 'error'); } finally { setSavingName(false); }
  };
  const changePassword = async (e: FormEvent) => {
    e.preventDefault(); setPwError('');
    if (newPw !== confirmPw) { setPwError('The new passwords do not match.'); return; }
    setPwBusy(true);
    try { await post('/api/auth/change-password', { currentPassword: curPw, newPassword: newPw }); setCurPw(''); setNewPw(''); setConfirmPw(''); toast('Password changed. Use it the next time you sign in.', 'success'); }
    catch (err: any) { setPwError(err.message || 'Could not change password.'); } finally { setPwBusy(false); }
  };
  const newRecovery = async (e: FormEvent) => {
    e.preventDefault(); setRecError(''); setRecBusy(true);
    try { const d = await post('/api/auth/recovery-code', { password: recPw }); setRecCode(d.recoveryCode); setRecPw(''); setCopied(false); toast('New recovery code generated. Save it now; it is shown only once.', 'success'); }
    catch (err: any) { setRecError(err.message || 'Could not generate a recovery code.'); } finally { setRecBusy(false); }
  };
  const deleteAccount = async () => {
    setDelError('');
    if (!delPw) { setDelError('Enter your password to confirm.'); return; }
    setDelBusy(true);
    try {
      await del('/api/auth/account', { password: delPw });
      await logout();
      toast('Your account and stored data were deleted.', 'success');
      navigate('/');
    } catch (err: any) { setDelError(err.message || 'Could not delete the account.'); } finally { setDelBusy(false); }
  };

  if (loading) return <div className="page-content"><Loading label="Loading your profile…" /></div>;
  if (error && !data) return <div className="page-content"><ErrorBox onRetry={() => void load()}>{error}</ErrorBox></div>;
  const u = data?.user || user; const st = data?.stats || {}; const ach = data?.achievements; const s = data?.settings || settings;
  const joined = formatDate(u?.createdAt);

  return (
    <div className="page-content profile-page">
      <PageHeader eyebrow="Citizen File" title="Profile" subtitle="Your account, your progress, and your security. One account works on both the website and the desktop app." actions={u?.isOwner ? <Badge tone="gold"><Crown size={13} /> AUTHORIZED OWNER</Badge> : <Badge tone="blue"><ShieldCheck size={13} /> STUDENT ACCOUNT</Badge>} />
      <div className="profile-grid">
        <div className="profile-main">
          <div className="card profile-card">
            <div className="profile-avatar"><LouieCharacter size={150} teaching /></div>
            <div className="grow">
              <div className="row gap-8 wrap"><h2>{u?.displayName}</h2>{u?.isOwner && <Badge tone="gold">OWNER</Badge>}<Badge tone="blue">{String(s?.mode || 'student').toUpperCase()} MODE</Badge></div>
              <div className="muted">@{u?.username}</div>
              <div className="profile-meta">
                <span><Calendar size={13} /> Joined {joined}</span>
                <span><ShieldCheck size={13} /> {u?.active ? 'Account active' : 'Account disabled'}</span>
                <span><GraduationCap size={13} /> Preferred difficulty: <strong style={{ color: difficultyColor(s?.difficulty || 'beginner') }}>{s?.difficulty || 'beginner'}</strong></span>
              </div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => { void logout(); navigate('/'); }}><LogOut size={14} /> Sign out</button>
          </div>

          <div className="stats-grid four">
            <StatCard label="Lessons Mastered" value={st.lessonsMastered || 0} sub={`of ${st.totalLessons || 0} published`} tone="gold" icon={<GraduationCap size={17} />} />
            <StatCard label="Arguments Analyzed" value={st.debatesAnalyzed || 0} sub={`${st.responsesGenerated || 0} responses generated`} tone="red" icon={<ScanSearch size={17} />} />
            <StatCard label="Practice Debates" value={st.practiceFinished || 0} sub="Finished bouts" tone="green" icon={<Swords size={17} />} />
            <StatCard label="Diagrams & Notes" value={(st.diagramsSaved || 0) + (st.savedItems || 0)} sub={`${st.diagramsSaved || 0} diagrams · ${st.savedItems || 0} saved items`} tone="blue" icon={<PenTool size={17} />} />
          </div>

          <div className="card">
            <div className="card-head"><div><div className="eyebrow">Identity</div><h3>Display name</h3></div></div>
            <form className="form-row" onSubmit={saveName}>
              <Field label="Display name" hint={`Your username @${u?.username} is permanent and unique. Display names can change.`}><input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} minLength={2} maxLength={40} required /></Field>
              <button className="btn btn-primary" disabled={savingName || displayName.trim() === u?.displayName} type="submit">{savingName ? <Spinner size={15} /> : <Save size={15} />} Save name</button>
            </form>
          </div>

          <div className="card">
            <div className="card-head"><div><div className="eyebrow">Security</div><h3>Change password</h3></div><ShieldCheck size={18} className="accent-green" /></div>
            <form className="stack gap-10" onSubmit={changePassword}>
              <Field label="Current password" required><input className="input" type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} autoComplete="current-password" required /></Field>
              <div className="form-row two">
                <Field label="New password" required hint="At least 8 characters, with a letter and a number."><input className="input" type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" required /></Field>
                <Field label="Confirm new password" required><input className="input" type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} autoComplete="new-password" required /></Field>
              </div>
              {pwError && <ErrorBox>{pwError}</ErrorBox>}
              <div><button className="btn btn-primary" type="submit" disabled={pwBusy}>{pwBusy ? <Spinner size={15} /> : <KeyRound size={15} />} Update password</button></div>
            </form>
          </div>

          <div className="card">
            <div className="card-head"><div><div className="eyebrow">Account recovery</div><h3>Generate a new recovery code</h3></div><KeyRound size={18} className="accent-gold" /></div>
            <p className="small muted">A recovery code lets you reset your password if you forget it. Generating a new code makes the old code stop working. The new code is shown only once.</p>
            {recCode ? (
              <div className="recovery-box inline">
                <h3>Your new recovery code</h3>
                <div className="recovery-code"><code>{recCode}</code><button className="btn btn-sm btn-ghost" onClick={() => { void copyText(recCode); setCopied(true); setTimeout(() => setCopied(false), 1800); }}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? 'Copied' : 'Copy'}</button></div>
                <div className="tiny muted">Store it somewhere safe. Close this panel once you have saved it.</div>
                <button className="btn btn-ghost btn-sm mt-8" onClick={() => setRecCode('')}>I saved it — hide code</button>
              </div>
            ) : (
              <form className="form-row" onSubmit={newRecovery}>
                <Field label="Confirm with your password" required><input className="input" type="password" value={recPw} onChange={(e) => setRecPw(e.target.value)} autoComplete="current-password" required /></Field>
                <button className="btn btn-primary" type="submit" disabled={recBusy}>{recBusy ? <Spinner size={15} /> : <Sparkles size={15} />} Generate new code</button>
              </form>
            )}
            {recError && <ErrorBox>{recError}</ErrorBox>}
          </div>

          {!u?.isOwner && (
            <div className="card danger-zone">
              <div className="card-head"><div><div className="eyebrow">Danger zone</div><h3>Delete account</h3></div><Trash2 size={18} className="accent-red" /></div>
              <p className="small muted">This removes your account and all of your stored data: progress, saved arguments, history, practice sessions, diagrams, assistant chats, and activity. It cannot be undone. Export anything you want to keep first.</p>
              <div className="row gap-8 wrap mt-12">
                <Link to="/arguments?tab=export" className="btn btn-ghost btn-sm">Export my data first</Link>
                <button type="button" className="btn btn-danger btn-sm" onClick={() => { setDelPw(''); setDelError(''); setDelOpen(true); }}><Trash2 size={14} /> Delete account</button>
              </div>
            </div>
          )}
        </div>

        <aside className="profile-side">
          <div className="card">
            <div className="card-head"><div><div className="eyebrow">Standing</div><h3>Achievements</h3></div><Link to="/achievements" className="link-btn">All</Link></div>
            <div className="row gap-12"><ScoreRing score={ach?.total ? Math.round(((ach.unlockedCount || 0) / ach.total) * 100) : 0} size={84} label="Honors" /><div><strong>{ach?.unlockedCount || 0} / {ach?.total || 12}</strong><div className="tiny muted">unlocked</div><Link to="/achievements" className="link-btn mt-4"><Trophy size={13} /> View cabinet</Link></div></div>
          </div>
          <div className="card">
            <div className="eyebrow">Learning snapshot</div>
            <div className="snap-row"><span className="small muted">Quiz passes</span><strong>{st.quizPasses || 0}</strong></div>
            <div className="snap-row"><span className="small muted">Speed Blitz fired</span><strong>{st.speedBlitz || 0}</strong></div>
            <div className="snap-row"><span className="small muted">Saved items</span><strong>{st.savedItems || 0}</strong></div>
            <div className="snap-row"><span className="small muted">Daily streak</span><strong>{st.streak || 0} days</strong></div>
            <div className="snap-row"><span className="small muted">AI conversations</span><strong>{st.aiMessages || 0}</strong></div>
            <Link to="/settings" className="btn btn-ghost btn-sm btn-block mt-12">Open Settings</Link>
            <Link to="/arguments?tab=export" className="btn btn-ghost btn-sm btn-block mt-6">Export Center</Link>
          </div>
          <div className="card profile-note">
            <div className="row gap-8"><ShieldCheck size={16} className="accent-green" /><strong className="small">Your data is protected</strong></div>
            <p className="small muted">Passwords use bcrypt hashing. Sessions use HTTP-only cookies. AI provider keys are encrypted on the server and never sent to the browser. This profile never shows passwords or secret keys.</p>
            <div className="tiny muted">Application version {config?.version || '1.0.0'} · {window.louieDesktop?.isDesktop ? 'Desktop app' : 'Web app'}</div>
          </div>
        </aside>
      </div>
      <Modal
        open={delOpen}
        onClose={delBusy ? () => {} : () => setDelOpen(false)}
        title={<span className="row gap-8"><Trash2 size={18} /> Delete your account?</span>}
        footer={<><button className="btn btn-ghost" disabled={delBusy} onClick={() => setDelOpen(false)}>Cancel</button><button className="btn btn-danger" disabled={delBusy || !delPw} onClick={() => void deleteAccount()}>{delBusy ? <Spinner size={15} /> : <Trash2 size={15} />} Delete forever</button></>}
      >
        <p className="confirm-msg">This deletes your account and all stored data. It cannot be undone.</p>
        <Field label="Confirm with your password" required><input className="input" type="password" value={delPw} onChange={(e) => setDelPw(e.target.value)} autoComplete="current-password" /></Field>
        {delError && <ErrorBox>{delError}</ErrorBox>}
      </Modal>
    </div>
  );
}
