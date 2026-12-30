import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Settings as SettingsIcon, Volume2, VolumeX, Play, Save, Monitor, Cpu, Database, ShieldCheck, Crown, Terminal, UserRound, Download, CheckCircle2, Info, Radio, Mic, Palette, GraduationCap, Gauge, FileText } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { cx, engineLabel } from '../lib/api';
import { Badge, ConfirmDialog, ErrorBox, Loading, PageHeader, Segmented, Spinner } from '../components/UI';
import { useNarrator } from '../hooks/useNarrator';
import { AI_VOICE_ID, AI_VOICE_LABEL, AUTO_VOICE_ID } from '../lib/pocket-voice';
import { getUiSoundPrefs, setUiSoundPrefs, subscribeUiSoundPrefs, sfxClick, sfxHover, sfxSelect, sfxSuccess } from '../lib/sfx';

export function SettingsPage() {
  const { user, settings, config, saveSettings, switchMode, toast } = useApp();
  const navigate = useNavigate();
  const [difficulty, setDifficulty] = useState(settings?.difficulty || 'beginner');
  const [voiceEnabled, setVoiceEnabled] = useState(settings?.voiceEnabled !== false);
  const [speechRate, setSpeechRate] = useState(settings?.speechRate || 0.82);
  const [voicePitch, setVoicePitch] = useState(settings?.voicePitch || 0.84);
  const [saving, setSaving] = useState(false);
  const [confirmMode, setConfirmMode] = useState<'owner' | 'developer' | null>(null);
  const [modeBusy, setModeBusy] = useState(false);
  const test = useNarrator({ enabled: voiceEnabled, rate: speechRate, pitch: voicePitch, preload: true });
  const soundPrefs = useSyncExternalStore(subscribeUiSoundPrefs, getUiSoundPrefs, getUiSoundPrefs);
  const isOwner = user?.role === 'owner';
  const mode = settings?.mode || 'student';
  const isDesktop = Boolean(window.louieDesktop?.isDesktop);

  useEffect(() => {
    if (!settings) return;
    setDifficulty(settings.difficulty || 'beginner'); setVoiceEnabled(settings.voiceEnabled !== false); setSpeechRate(settings.speechRate || 0.82); setVoicePitch(settings.voicePitch || 0.84);
  }, [settings]);

  if (!settings) return <div className="page-content"><Loading label="Loading settings…" /></div>;
  const dirty = difficulty !== settings.difficulty || voiceEnabled !== (settings.voiceEnabled !== false) || Math.abs(speechRate - settings.speechRate) > 0.001 || Math.abs(voicePitch - settings.voicePitch) > 0.001;

  const save = async () => {
    setSaving(true);
    try { await saveSettings({ difficulty: difficulty as any, voiceEnabled, speechRate, voicePitch }); toast('Preferences saved. They apply to lessons, voice, and practice.', 'success'); }
    catch (e: any) { toast(e.message || 'Could not save settings.', 'error'); } finally { setSaving(false); }
  };
  const testVoice = () => {
    if (!test.supported) { toast(test.aiVoice ? 'The AI voice could not load and this browser has no fallback speech voices. Louie will use a silent timeline in lessons.' : 'This browser does not provide speech voices. Louie will use a silent timeline in lessons.', 'info'); return; }
    test.speak('Good day. I am President Louie, your professor of logic and debate. Bring me a bad argument, and I will show you exactly where the reasoning fell apart.', { rate: speechRate, pitch: voicePitch });
  };
  const applyMode = async () => {
    if (!confirmMode) return; setModeBusy(true);
    try {
      const m = confirmMode; const msg = await switchMode(m); toast(msg, 'success'); setConfirmMode(null);
      navigate(m === 'owner' ? '/owner' : '/developer');
    } catch (e: any) { toast(e.message || 'Could not switch mode.', 'error'); } finally { setModeBusy(false); }
  };

  return (
    <div className="page-content settings-page">
      <PageHeader eyebrow="Control Preferences" title="Settings" subtitle="Tune your learning experience, voice, and modes. Changing modes never resets your progress." actions={dirty ? <Badge tone="gold">Unsaved changes</Badge> : <Badge tone="green"><CheckCircle2 size={12} /> Saved</Badge>} />
      <div className="settings-grid">
        <div className="settings-main">
          <div className="card">
            <div className="card-head"><div><div className="eyebrow"><UserRound size={12} /> Learning preferences</div><h3>How Louie teaches you</h3></div></div>
            <div className="field"><span className="field-label">Difficulty level</span><Segmented value={difficulty} onChange={(d) => setDifficulty(d as any)} options={[{ value: 'beginner', label: 'Beginner — clear hints' }, { value: 'intermediate', label: 'Intermediate' }, { value: 'advanced', label: 'Advanced — no hints' }]} /></div>
            <p className="small muted">Difficulty affects practice opponents, explanations, and how much guidance Louie gives. It does not lock lessons.</p>
            <div className="settings-row"><div><strong className="small">Skill level</strong><div className="tiny muted">Selected at login. Higher levels unlock more Main Path lessons right away. Current: <strong>{(settings.skillLevel || 'beginner').charAt(0).toUpperCase() + (settings.skillLevel || 'beginner').slice(1)}</strong>.</div></div><Link to="/welcome" className="btn btn-ghost btn-sm"><GraduationCap size={14} /> Change skill level</Link></div>
            <div className="settings-row"><div><strong className="small">Skill rank (T5 to T0)</strong><div className="tiny muted">{settings.rankTier ? <>Latest quiz result: <strong>{settings.rankTier} · {settings.rankScore}%</strong>. T5 is the lowest tier and T0 is the top tier.</> : <>Not tested yet. Take the 24-question quiz to get a rank. T5 is the lowest tier and T0 is the top tier.</>}</div></div><Link to="/skill-quiz" className="btn btn-ghost btn-sm"><Gauge size={14} /> {settings.rankTier ? 'Retake quiz' : 'Take the quiz'}</Link></div>
            <div className="settings-row"><div><strong className="small">Starting point</strong><div className="tiny muted">The next lesson shown on your Home dashboard.</div></div><div className="row gap-8"><span className="small">{config && (settings.startLessonId ? <Badge tone="blue">{settings.startLessonId}</Badge> : <span className="muted">Automatic (first unmastered lesson)</span>)}</span>{isOwner && <Link to="/owner" className="btn btn-ghost btn-sm">Owner: change in Overview</Link>}</div></div>
          </div>

          <div className="card">
            <div className="card-head"><div><div className="eyebrow"><Volume2 size={12} /> Voice and speech</div><h3>President Louie’s voice</h3></div><Badge tone={test.aiVoice ? (test.aiStatus.phase === 'error' ? 'gold' : test.aiStatus.phase === 'ready' ? 'green' : 'blue') : (test.supported ? 'blue' : 'gold')}>{test.aiVoice ? (test.aiStatus.phase === 'ready' ? 'AI voice ready' : test.aiStatus.phase === 'loading' ? 'AI voice loading…' : test.aiStatus.phase === 'error' ? 'AI voice fallback' : 'AI cloned voice') : test.supported ? `${test.voices.length} voices detected` : 'No speech voices'}</Badge></div>
            <label className="settings-toggle"><input type="checkbox" checked={voiceEnabled} onChange={(e) => setVoiceEnabled(e.target.checked)} /><span><strong className="small">Enable text-to-speech</strong><small className="tiny muted block">When off, lessons play with a silent timeline and the board still animates. The floating assistant and chat answers stay text-only.</small></span>{voiceEnabled ? <Volume2 size={18} className="accent-blue" /> : <VolumeX size={18} className="muted" />}</label>
            <div className="field">
              <span className="field-label">Louie’s voice</span>
              <select className="input" value={test.voiceName} onChange={(e) => test.setVoiceName(e.target.value)} disabled={!voiceEnabled}>
                <option value={AI_VOICE_ID}>{AI_VOICE_LABEL}</option>
                <option value={AUTO_VOICE_ID}>Auto — best available{test.bestVoice ? ` (${test.bestVoice.name})` : ''}</option>
                {(test.voices.some((v) => (v.lang || '').toLowerCase().startsWith('en')) ? test.voices.filter((v) => (v.lang || '').toLowerCase().startsWith('en')) : test.voices).map((v) => (
                  <option key={v.name} value={v.name}>{v.name} · {v.lang}{!v.localService ? ' · natural / online' : ''}</option>
                ))}
              </select>
              <span className="field-hint">{test.aiVoice ? <>The AI cloned voice runs in your browser from a small model and the voice sample <strong>/my-voice.m4a</strong>. The first use takes longer while the model loads. Speech rate and voice pitch apply to browser voices.</> : <>Auto ranks English male voices first and prefers natural / neural voices. Current voice: <strong>{test.activeVoice?.name || 'system default'}</strong>. Your choice is saved on this device.</>}</span>
              {test.aiVoice && test.aiStatus.phase !== 'idle' && (
                <div className={`ai-voice-status ${test.aiStatus.phase}`} role="status" aria-live="polite">
                  {test.aiStatus.phase === 'loading' ? <Spinner size={13} /> : test.aiStatus.phase === 'ready' ? <CheckCircle2 size={13} /> : <Info size={13} />}
                  <span className="tiny">{test.aiStatus.phase === 'loading' ? `Loading the AI cloned voice model… ${test.aiStatus.detail}` : test.aiStatus.phase === 'ready' ? 'AI cloned voice ready. Louie will use it for all speech.' : `AI voice could not load (${test.aiStatus.detail}). Louie will use a browser voice instead.`}</span>
                </div>
              )}
            </div>
            <div className="row gap-6 wrap mb-12"><span className="tiny muted">Voice presets:</span>
              <button type="button" className="chip" disabled={!voiceEnabled || test.aiVoice} onClick={() => { setSpeechRate(0.82); setVoicePitch(0.78); }}>Deep Professor · 0.82× / 0.78</button>
              <button type="button" className="chip" disabled={!voiceEnabled || test.aiVoice} onClick={() => { setSpeechRate(0.86); setVoicePitch(0.84); }}>Warm Narrator · 0.86× / 0.84</button>
              <button type="button" className="chip" disabled={!voiceEnabled || test.aiVoice} onClick={() => { setSpeechRate(0.92); setVoicePitch(0.92); }}>Clear Teacher · 0.92× / 0.92</button>
            </div>
            <div className="slider-row"><label className="field grow"><span className="field-label">Speech rate · {speechRate.toFixed(2)}×</span><input type="range" min={0.6} max={1.4} step={0.02} value={speechRate} onChange={(e) => setSpeechRate(Number(e.target.value))} disabled={!voiceEnabled || test.aiVoice} /><div className="between tiny muted"><span>Slower</span><span>Faster</span></div></label></div>
            <div className="slider-row"><label className="field grow"><span className="field-label">Voice pitch · {voicePitch.toFixed(2)}</span><input type="range" min={0.5} max={1.4} step={0.02} value={voicePitch} onChange={(e) => setVoicePitch(Number(e.target.value))} disabled={!voiceEnabled || test.aiVoice} /><div className="between tiny muted"><span>Deeper</span><span>Higher</span></div></label></div>
            <div className="row gap-8 wrap"><button className="btn btn-ghost btn-sm" onClick={testVoice} disabled={!voiceEnabled}><Play size={14} /> Test voice</button>{test.speaking && <button className="btn btn-ghost btn-sm" onClick={() => test.cancel()}><VolumeX size={14} /> Stop test</button>}<span className="tiny muted">{test.aiVoice ? 'The cloned voice keeps its own natural pace and tone. Rate and pitch sliders apply to browser voices as a fallback.' : 'Louie now speaks in short sentences with natural pauses for a calmer, clearer sound. Actual voice quality depends on the speech voices installed on your device.'}</span></div>
            {test.speaking && <div className="voice-bar"><span className="wave" /><span className="small">“Good day. I am President Louie, your professor of logic and debate.”</span></div>}
          </div>

          <div className="card">
            <div className="card-head"><div><div className="eyebrow"><Volume2 size={12} /> Interface sounds</div><h3>Hover, clicks and chimes</h3></div><Badge tone={soundPrefs.enabled ? 'green' : 'gray'}>{soundPrefs.enabled ? 'ON' : 'MUTED'}</Badge></div>
            <label className="settings-toggle"><input type="checkbox" checked={soundPrefs.enabled} onChange={(e) => setUiSoundPrefs({ enabled: e.target.checked })} /><span><strong className="small">Enable interface sounds</strong><small className="tiny muted block">Soft sounds when you hover, click, pick options, and open the quick-jump palette. This setting is saved on this device. The text-to-speech switch above still controls lesson sounds and Louie’s voice.</small></span>{soundPrefs.enabled ? <Volume2 size={18} className="accent-blue" /> : <VolumeX size={18} className="muted" />}</label>
            <label className="field"><span className="field-label">Interface sound volume · {Math.round(soundPrefs.volume * 100)}%</span><input type="range" min={0} max={1} step={0.05} value={soundPrefs.volume} disabled={!soundPrefs.enabled} onChange={(e) => setUiSoundPrefs({ volume: Number(e.target.value) })} /><div className="between tiny muted"><span>Quiet</span><span>Louder</span></div></label>
            <div className="row gap-8 wrap"><span className="tiny muted">Preview:</span>
              <button type="button" className="btn btn-ghost btn-sm" disabled={!soundPrefs.enabled} onClick={() => sfxHover()}><Play size={13} /> Hover</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={!soundPrefs.enabled} onClick={() => sfxClick()}><Play size={13} /> Click</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={!soundPrefs.enabled} onClick={() => sfxSelect()}><Play size={13} /> Select</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={!soundPrefs.enabled} onClick={() => sfxSuccess()}><Play size={13} /> Success</button>
            </div>
            <div className="tiny muted mt-8">Tip: press <kbd className="kbd">Ctrl</kbd> + <kbd className="kbd">K</kbd> anywhere to open Quick Jump for every page and unlocked lesson.</div>
          </div>

          <div className="card">
            <div className="card-head"><div><div className="eyebrow"><Database size={12} /> Data and privacy</div><h3>Your work belongs to you</h3></div></div>
            <div className="settings-links">
              <Link to="/arguments?tab=export" className="tool-tile"><span className="tool-ico blue"><Download size={19} /></span><strong>Export Center</strong><span className="tiny muted">Download progress, notes, debates, and diagrams as JSON, CSV, or Markdown</span></Link>
              <Link to="/arguments" className="tool-tile"><span className="tool-ico green"><Database size={19} /></span><strong>My Arguments</strong><span className="tiny muted">Manage saved arguments, notes, responses, and diagrams</span></Link>
              <Link to="/profile" className="tool-tile"><span className="tool-ico gold"><ShieldCheck size={19} /></span><strong>Account security</strong><span className="tiny muted">Change password or generate a new recovery code</span></Link>
            </div>
            <div className="row gap-8 wrap mt-12">
              <Link to="/privacy" className="chip"><ShieldCheck size={13} /> Privacy Policy</Link>
              <Link to="/terms" className="chip"><FileText size={13} /> Terms of Use</Link>
            </div>
            <div className="tiny muted mt-8">Saved data is stored in the site’s own database. To erase one item, delete it in My Arguments or Debate History. To erase everything, delete your account on your Profile page. Owner backups are managed in Owner Panel.</div>
          </div>

          <div className="row gap-8 sticky-save">
            <button className="btn btn-primary btn-lg" onClick={() => void save()} disabled={saving || !dirty}>{saving ? <Spinner size={16} /> : <Save size={16} />} {saving ? 'Saving…' : dirty ? 'Save preferences' : 'Preferences saved'}</button>
            {dirty && <button className="btn btn-ghost btn-lg" onClick={() => { setDifficulty(settings.difficulty); setVoiceEnabled(settings.voiceEnabled !== false); setSpeechRate(settings.speechRate); setVoicePitch(settings.voicePitch); }}>Reset changes</button>}
          </div>
        </div>

        <aside className="settings-side">
          <div className="card">
            <div className="card-head"><div><div className="eyebrow"><Crown size={12} /> Application mode</div><h3>STUDENT · OWNER · DEVELOPER</h3></div></div>
            <div className="mode-cards">
              {(['student', 'owner', 'developer'] as const).map((m) => (
                <button key={m} disabled={!isOwner || modeBusy !== null} className={cx('mode-card-row', mode === m && 'active', !isOwner && m !== 'student' && 'locked')} onClick={() => { if (m === 'owner') setConfirmMode('owner'); else if (m === 'developer') setConfirmMode('developer'); else if (mode !== 'student') void (async () => { const msg = await switchMode('student'); toast(msg, 'success'); })(); }}>
                  {m === 'student' ? <UserRound size={18} /> : m === 'owner' ? <Crown size={18} /> : <Terminal size={18} />}
                  <span className="grow"><strong className="small block">{m === 'student' ? 'STUDENT MODE' : m === 'owner' ? 'OWNER MODE' : 'DEVELOPER MODE'}</strong><span className="tiny muted">{m === 'student' ? 'Normal learning from absolute zero. Open to everyone.' : m === 'owner' ? 'Admin: users, curriculum, Teach Map, AI, analytics.' : 'Diagnostics, logs, AI tests, feature flags, debug console.'}{!isOwner && m !== 'student' ? ' Owner only.' : ''}</span></span>
                  {mode === m && <Badge tone="green">ACTIVE</Badge>}
                </button>
              ))}
            </div>
            <div className="tiny muted mt-8"><ShieldCheck size={12} /> Only the server-verified owner account can enter Owner or Developer mode. Switching modes keeps every byte of student progress.</div>
          </div>

          <div className="card">
            <div className="row between"><div className="eyebrow"><Cpu size={12} /> AI engine</div><Badge tone={config?.ai?.enabled && config?.ai?.available ? 'green' : 'gold'}>{config?.ai?.enabled && config?.ai?.available ? 'READY' : 'LOCAL FALLBACK'}</Badge></div>
            <div className="snap-row"><span className="small muted">Provider</span><strong className="small">{config?.ai?.provider || 'local'}</strong></div>
            <div className="snap-row"><span className="small muted">Model</span><strong className="small">{config?.ai?.model || '—'}</strong></div>
            <div className="snap-row"><span className="small muted">Key stored</span><strong className="small">{config?.ai?.hasKey ? 'Encrypted on server' : 'Not needed / none'}</strong></div>
            {config?.ai?.detail && <div className="snap-row"><span className="small muted">Status</span><strong className="small">{config.ai.detail}</strong></div>}
            <div className="tiny muted mt-8">API keys are encrypted on the server and never exposed in the browser. {isOwner ? 'Configure in Owner Panel → AI Configuration.' : 'AI settings are managed by the owner.'}</div>
            <div className="snap-row mt-8"><span className="small muted">Engine label</span><span className="tiny">{engineLabel(config?.ai?.enabled && config?.ai?.available ? `${config.ai.provider}:${config.ai.model}` : 'local')}</span></div>
          </div>

          <div className="card">
            <div className="row between"><div className="eyebrow"><Monitor size={12} /> Platform</div><Badge tone={isDesktop ? 'green' : 'blue'}>{isDesktop ? 'DESKTOP APP' : 'WEBSITE'}</Badge></div>
            <p className="small muted">{isDesktop ? 'Desktop mode: screen sharing, authorized system audio capture, live listening, advanced transcription, and Floating Louie are available.' : 'Website mode: lessons, whiteboard, analyzer, generator, scoring, practice, and browser voice input work here. Screen sharing, system audio capture, live listening, and the floating assistant need the desktop app.'}</p>
            <div className="snap-row"><span className="small muted">Version</span><strong className="small">{config?.version || '1.0.0'}</strong></div>
            <div className="snap-row"><span className="small muted">Theme</span><span className="row gap-6 small"><Palette size={13} /> Dark command center</span></div>
          </div>

          <div className="card">
            <div className="row between"><div className="eyebrow"><Mic size={12} /> Speech recognition</div><Badge tone={config?.stt?.available ? 'green' : 'gold'}>{config?.stt?.available ? 'READY' : 'LIMITED'}</Badge></div>
            <p className="small muted">{config?.stt?.note || 'Speech recognition status is reported by the server.'}</p>
            <div className="snap-row"><span className="small muted">Engine</span><strong className="small">{config?.stt?.engine || '—'}</strong></div>
            <div className="tiny muted">On the website, microphone buttons use the browser’s speech service when available and fall back to server transcription. In the desktop app, audio is recorded and sent to the server for transcription.</div>
          </div>
        </aside>
      </div>
      <ConfirmDialog open={confirmMode !== null} title={`Switch to ${confirmMode === 'owner' ? 'Owner' : 'Developer'} mode?`} message="You are the authorized owner. Switching mode changes which control panels you see. Student progress, saved arguments, diagrams, and debate history are never reset." confirmLabel={modeBusy ? 'Switching…' : `Enter ${confirmMode === 'owner' ? 'Owner' : 'Developer'} Mode`} busy={modeBusy} onConfirm={() => void applyMode()} onCancel={() => setConfirmMode(null)} />
    </div>
  );
}
