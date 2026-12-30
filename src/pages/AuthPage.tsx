import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, KeyRound, UserPlus, LogIn, Copy, Check, GraduationCap, PenTool, Scale, Monitor, Radio, Brain, Download } from 'lucide-react';
import { DESKTOP_DOWNLOAD_URL, isMobileDevice } from '../lib/device';
import { useApp } from '../context/AppContext';
import { BrandTitle, EagleEmblem } from '../components/Logo';
import { LouieCharacter } from '../components/LouieCharacter';
import { Field, Spinner, ErrorBox } from '../components/UI';
import { copyText, cx } from '../lib/api';

type Tab = 'login' | 'register' | 'recover';

export function AuthPage() {
  const isMobile = isMobileDevice();
  const { login, register, toast } = useApp();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRecovery, setNewRecovery] = useState('');
  const [copied, setCopied] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      if (tab === 'login') {
        await login(username, password);
        toast('Welcome back to President Louie AI.', 'success');
        navigate('/home');
      } else if (tab === 'register') {
        const d = await register(username, password, displayName || username);
        setNewRecovery(d.recoveryCode); setCopied(false);
        toast('Account created. Save your recovery code.', 'success');
      } else {
        const d = await import('../lib/api').then((m) => m.post('/api/auth/recover', { username, recoveryCode: recoveryInput, newPassword }));
        setNewRecovery(d.recoveryCode); setRecoveryInput(''); setNewPassword('');
        toast('Password changed. Sign in with your new password.', 'success');
      }
    } catch (err: any) { setError(err.message || 'Something went wrong. Try again.'); }
    finally { setBusy(false); }
  };

  const copyRecovery = async () => { await copyText(newRecovery); setCopied(true); setTimeout(() => setCopied(false), 2000); };

  return (
    <div className="auth-page">
      <div className="auth-bg-grid" />
      <div className="auth-hero">
        <div className="auth-eyebrow"><EagleEmblem size={22} /> THE PRESIDENTIAL DEBATE UNIVERSITY</div>
        <h1 className="auth-headline">Think clearly.<br /><span className="red">Argue</span> <span className="blue">sharply.</span><br />Win with logic.</h1>
        <p className="auth-lede">President Louie is your animated bulldog professor. Learn from absolute zero through a live, synchronized whiteboard — then test your logic in the arena.</p>
        <div className="auth-feature-grid">
          <div className="auth-feature"><PenTool size={18} /><div><strong>Synchronized Whiteboard</strong><span>Every line, arrow and diagram is drawn as Louie speaks.</span></div></div>
          <div className="auth-feature"><Brain size={18} /><div><strong>Complete Curriculum</strong><span>From claims and premises to modal logic and powerscaling.</span></div></div>
          <div className="auth-feature"><Scale size={18} /><div><strong>Debate Lab</strong><span>Analyze arguments, generate rebuttals, and score every case.</span></div></div>
          <div className="auth-feature"><Radio size={18} /><div><strong>Live Desktop Listener</strong><span>Capture microphone and system audio during real debates.</span></div></div>
        </div>
        <div className="auth-louie">
          <LouieCharacter size={310} speaking={false} teaching />
          <div className="auth-speech">
            <div className="speech-name">President Louie</div>
            <p>“Welcome, patriot. Bring me a bad argument and I will show you exactly where the logic fell through the floor.”</p>
          </div>
        </div>
      </div>
      <div className="auth-panel">
        <div className="auth-card card">
          <div className="auth-brand"><BrandTitle size={30} /><div className="auth-brand-sub">Sign in to your command center</div></div>
          {newRecovery ? (
            <div className="recovery-box">
              <div className="recovery-icon"><KeyRound size={26} /></div>
              <h3>Save your recovery code</h3>
              <p className="muted small">This code is shown <strong>only once</strong>. You need it to recover your account if you forget your password.</p>
              <div className="recovery-code"><code>{newRecovery}</code><button className="btn btn-sm btn-ghost" onClick={() => void copyRecovery()}>{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? 'Copied' : 'Copy'}</button></div>
              <button className="btn btn-primary btn-block" onClick={() => { setNewRecovery(''); setTab('login'); setPassword(''); }}>I saved it — continue to sign in</button>
            </div>
          ) : (
            <>
              <div className="auth-tabs">
                <button className={cx('auth-tab', tab === 'login' && 'active')} onClick={() => { setTab('login'); setError(''); }}><LogIn size={15} /> Sign in</button>
                <button className={cx('auth-tab', tab === 'register' && 'active')} onClick={() => { setTab('register'); setError(''); }}><UserPlus size={15} /> Create account</button>
                <button className={cx('auth-tab', tab === 'recover' && 'active')} onClick={() => { setTab('recover'); setError(''); }}><KeyRound size={15} /> Recover</button>
              </div>
              <ErrorBox>{error}</ErrorBox>
              <form onSubmit={submit} className="auth-form">
                <Field label="Username" required hint={tab === 'register' ? 'Unique and case-insensitive. Letters, numbers, underscores; 3–24 characters. The owner username is reserved.' : undefined}>
                  <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder={tab === 'login' ? 'Enter your username' : 'Choose a unique username'} autoComplete="username" autoCapitalize="none" spellCheck={false} required />
                </Field>
                {tab === 'register' && (
                  <Field label="Display name" hint="Optional. Shown on your profile and dashboard.">
                    <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="How should Louie address you?" maxLength={40} />
                  </Field>
                )}
                {tab === 'recover' ? (
                  <>
                    <Field label="Recovery code" required><input className="input" value={recoveryInput} onChange={(e) => setRecoveryInput(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX" autoComplete="off" spellCheck={false} required /></Field>
                    <Field label="New password" required hint="At least 8 characters, with a letter and a number."><input className="input" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" required /></Field>
                  </>
                ) : (
                  <Field label="Password" required hint={tab === 'register' ? 'At least 8 characters, with a letter and a number.' : undefined}>
                    <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••••" autoComplete={tab === 'login' ? 'current-password' : 'new-password'} required />
                  </Field>
                )}
                <button className="btn btn-primary btn-lg btn-block" disabled={busy} type="submit">
                  {busy ? <Spinner size={17} /> : tab === 'login' ? <LogIn size={17} /> : tab === 'register' ? <UserPlus size={17} /> : <KeyRound size={17} />}
                  {tab === 'login' ? 'Enter the Command Center' : tab === 'register' ? 'Create My Account' : 'Reset Password'}
                </button>
              </form>
              {tab === 'register' && <div className="secure-note"><ShieldCheck size={14} /> Passwords are encrypted with bcrypt. Sessions use secure HTTP-only cookies. The owner role is verified on the server.</div>}
              {tab === 'login' && <div className="auth-foot-note">Owner account: use the owner username and password set by the application owner.</div>}
            </>
          )}
        </div>
        <div className="auth-platform">
          <div className="auth-platform-item"><Monitor size={15} /><span><strong>Web:</strong> lessons, whiteboard, analyzer, generator, practice, voice chat</span></div>
          <div className="auth-platform-item"><Radio size={15} /><span><strong>Desktop:</strong> adds live screen + system audio listening and the floating assistant</span></div>
          <div className="auth-platform-item"><GraduationCap size={15} /><span>One account. Shared progress and history on web and desktop.</span></div>
          <div className={cx('auth-platform-item', 'auth-download', isMobile && 'disabled')} title={isMobile ? 'Open this website on a Windows computer to download the desktop app.' : 'Download the Windows desktop app'}>
            {isMobile ? (
              <><Monitor size={15} /><span><strong>Desktop app:</strong> for Windows PCs only. Open this site on a computer to download it.</span></>
            ) : (
              <a href={DESKTOP_DOWNLOAD_URL} download><Download size={15} /><span><strong>Download the Windows desktop app (.zip)</strong> — unzip it, then run the setup file</span></a>
            )}
          </div>
        </div>
        <div className="auth-legal">Free to use. By continuing, you agree to the <Link to="/terms">Terms of Use</Link> and the <Link to="/privacy">Privacy Policy</Link>.</div>
      </div>
    </div>
  );
}
