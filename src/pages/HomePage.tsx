import { FormEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, BookOpen, Flame, Trophy, Target, ScanSearch, Sparkles, Swords, PenTool, Radio, Library, MessageSquare, Mic, Square, Send, CheckCircle2, Circle, Clock, GraduationCap, Monitor, Zap, Crown, Download, Layers, Gauge, Timer, Lightbulb, Award, Compass,
} from 'lucide-react';
import { DESKTOP_DOWNLOAD_URL, isMobileDevice } from '../lib/device';
import { useApp } from '../context/AppContext';
import { get, post, formatDate, timeAgo, engineLabel, cx } from '../lib/api';
import { LouieCharacter } from '../components/LouieCharacter';
import { Badge, Loading, ProgressBar, ScoreRing, Spinner, StatCard, ErrorBox } from '../components/UI';
import { useNarrator } from '../hooks/useNarrator';
import { useMicToText } from '../hooks/useMicToText';

const QUICK_PROMPTS = ['What is my next lesson?', 'Explain burden of proof in simple words', 'Give me a practice drill on fallacies', 'What should I learn after validity?'];

export function HomePage() {
  const { user, settings, config, toast } = useApp();
  const navigate = useNavigate();
  const [dash, setDash] = useState<any>(null);
  const [pack, setPack] = useState<any>(null);
  const [paradox, setParadox] = useState<any>(null);
  const [paradoxOpen, setParadoxOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const voiceEnabled = settings?.voiceEnabled !== false;
  const narrator = useNarrator({ enabled: voiceEnabled, rate: settings?.speechRate || 0.82, pitch: settings?.voicePitch || 0.84 });
  const isMobile = isMobileDevice();
  const isDesktop = Boolean(window.louieDesktop?.isDesktop);

  const load = async () => {
    setError('');
    try {
      const [d, p, dx] = await Promise.all([get('/api/dashboard'), get('/api/packs').catch(() => null), get('/api/daily-paradox').catch(() => null)]);
      setDash(d);
      const packs = p?.packs || [];
      setPack(packs.find((x: any) => x.featured) || packs[0] || null);
      setParadox(dx?.question ? dx : null);
    } catch (e: any) { setError(e.message || 'Could not load dashboard.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  if (loading) return <div className="page-content"><Loading label="Preparing your command center…" /></div>;
  if (error) return <div className="page-content"><ErrorBox onRetry={() => void load()}>{error}</ErrorBox></div>;
  const stats = dash?.stats || {};
  const next = dash?.nextLesson;
  const daily = dash?.daily;
  const ach = dash?.achievements;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const displayName = user?.displayName || user?.username || 'Student';

  return (
    <div className="page-content home-page">
      <section className="home-hero card">
        <div className="hero-glow hero-glow-red" /><div className="hero-glow hero-glow-blue" />
        <div className="home-hero-copy">
          <div className="eyebrow"><span className="live-star">★</span> YOUR DEBATE SCHOOL · {formatDate(new Date().toISOString())}</div>
          <h1 className="hero-title">{greeting}, <span className="text-gradient">{displayName}</span>.</h1>
          <p className="hero-sub">No experience needed. Open a lesson, press Play Louie, and finish three small checks. Each lesson makes you a little sharper.</p>
          <div className="hero-actions">
            {next ? (
              <Link to={`/learn/${next.id}`} className="btn btn-primary btn-lg"><GraduationCap size={19} /> {next.progress?.status === 'learning' ? 'Continue learning' : 'Start learning'}: {next.title} <ArrowRight size={17} /></Link>
            ) : (
              <Link to="/learn" className="btn btn-primary btn-lg"><GraduationCap size={19} /> Open the lessons</Link>
            )}
            <Link to="/teachmap" className="btn btn-ghost btn-lg"><Target size={17} /> Teach Map</Link>
          </div>
          <div className="hero-chips">
            <Link to="/welcome" className="hero-skill-chip" title="Change your skill level"><Sparkles size={13} /> {dash?.skill?.badge || 'Cadet'} · {dash?.skill?.name || 'Beginner'} level <span className="skill-cap">{dash?.skill?.unlockedCount ?? 3} unlocked</span></Link>
            <Link to="/skill-quiz" className={`hero-rank-chip ${dash?.settings?.rankTier ? 'has-rank' : ''}`} title="Take the Skill Quiz to get a rank from T5 (lowest) to T0 (highest)"><Gauge size={13} /> {dash?.settings?.rankTier ? <>Rank <strong>{dash.settings.rankTier}</strong> · {dash.settings.rankScore}%</> : 'Skill Quiz · Get your T-rank'}</Link>
            <span><Flame size={14} /> {stats.streak || 0}-day streak</span>
            <span><Trophy size={14} /> {stats.lessonsMastered || 0} mastered</span>
            <span><Clock size={14} /> {dash?.totalLessons || 0} lessons live</span>
            {user?.role === 'owner' && <Link to="/owner" className="hero-owner-chip"><Crown size={13} /> Owner access</Link>}
          </div>
        </div>
        <div className="home-hero-louie">
          <div className="hero-rings" />
          <LouieCharacter size={310} speaking teaching />
          <div className="hero-quote">“{next ? (next.progress?.status === 'learning' ? `Let's finish ${next.title}. You are close.` : `Let's learn ${next.title}. Press Play Louie and watch the board.`) : 'Pick a lesson, and I will bring the chalk.'}”</div>
        </div>
      </section>

      <div className="stats-grid">
        <StatCard label="Lessons Mastered" value={<>{stats.lessonsMastered || 0}<span className="stat-of"> / {dash?.totalLessons || 0}</span></>} sub={`${dash?.masteryPercent || 0}% of the curriculum`} tone="gold" icon={<Trophy size={18} />} />
        <StatCard label="Mastery Progress" value={`${dash?.masteryPercent || 0}%`} sub={<ProgressBar value={dash?.masteryPercent || 0} tone="blue" />} tone="blue" icon={<Target size={18} />} />
        <StatCard label="Practice Debates" value={stats.practiceFinished || 0} sub={`${stats.practiceFinished || 0} judged bouts completed`} tone="red" icon={<Swords size={18} />} />
        <StatCard label="Arguments Analyzed" value={stats.debatesAnalyzed || 0} sub={`${stats.responsesGenerated || 0} responses generated`} tone="green" icon={<ScanSearch size={18} />} />
      </div>

      {pack && (
        <section className="home-pack-spot card">
          <div className="home-pack-glow" />
          <div className="home-pack-copy">
            <div className="row gap-8 wrap"><span className="pack-flag"><Sparkles size={12} /> NEW · LEARNING PACK</span><span className="tiny muted">{pack.modules.length} modules · {pack.total} lessons · ≈ {pack.hours} hours</span></div>
            <h2>{pack.title}</h2>
            <p className="small muted">{pack.tagline}</p>
            <div className="home-pack-chips">{pack.modules.map((m: any) => <span key={m.id} className="tag">{m.index}. {m.title}</span>)}<span className="tag">Scaling Lab included</span></div>
            <div className="home-pack-actions">
              <Link to={pack.nextLesson && !pack.nextLesson.locked ? `/learn/${pack.nextLesson.id}` : `/packs/${pack.id}`} className="btn btn-primary"><Zap size={16} /> {pack.started ? 'Continue PowerScaler Pack' : 'Start PowerScaler Pack'} <ArrowRight size={15} /></Link>
              <Link to="/packs" className="btn btn-ghost"><Layers size={15} /> All packs</Link>
              <Link to="/powerscaling" className="btn btn-ghost"><Target size={15} /> Scaling Lab</Link>
            </div>
          </div>
          <div className="home-pack-art">
            <div className="home-pack-emblem"><Zap size={44} /></div>
            <div className="home-pack-stats"><strong>{pack.mastered}<span>/{pack.total}</span></strong><span className="tiny muted">lessons mastered</span><ProgressBar value={pack.percent} tone="blue" height={6} /></div>
          </div>
        </section>
      )}

      {paradox && (
        <section className="home-paradox card">
          <div className="home-paradox-mark"><Lightbulb size={26} /></div>
          <div className="grow min0">
            <div className="row gap-8 wrap"><span className="pack-flag"><Lightbulb size={12} /> DAILY PARADOX · {paradox.date}</span><Badge tone="purple">{paradox.branch}</Badge><span className="tiny muted">{paradox.lessonTitle}</span></div>
            <h2 className="home-paradox-q">{paradox.question}</h2>
            {paradoxOpen && (
              <div className="home-paradox-reveal">
                <p className="small">{paradox.take}</p>
                {paradox.hint && <p className="tiny muted mt-8">Hint: {paradox.hint}</p>}
              </div>
            )}
            <div className="row gap-8 wrap mt-12">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setParadoxOpen((v) => !v)}><Lightbulb size={14} /> {paradoxOpen ? 'Hide the answer' : "Reveal today's answer"}</button>
              {paradox.locked ? (
                <Link to="/teachmap?track=metaphysics" className="btn btn-ghost btn-sm">See it on the Teach Map <ArrowRight size={13} /></Link>
              ) : (
                <Link to={`/learn/${paradox.lessonId}`} className="btn btn-ghost btn-sm">Open the lesson <ArrowRight size={13} /></Link>
              )}
              {!paradox.locked && <Link to="/teachmap?track=metaphysics" className="btn btn-ghost btn-sm">Metaphysics Teach Map</Link>}
            </div>
            {paradox.locked && <p className="tiny muted mt-8">This lesson is locked on the Metaphysics path. Follow the chain on the Teach Map to unlock it.</p>}
          </div>
        </section>
      )}

      <div className="home-grid">
        <div className="home-col-main">
          <div className="card how-card">
            <div className="card-head"><div><div className="eyebrow">New here?</div><h3>How to learn here in 3 steps</h3></div></div>
            <div className="how-steps">
              <div className="how-step"><span className="how-num">1</span><strong>Watch and listen</strong><p className="tiny muted">Open a lesson and press <b>Play Louie</b>. He speaks and draws each step on the board.</p></div>
              <div className="how-step"><span className="how-num">2</span><strong>Do three small checks</strong><p className="tiny muted">Pass a quick quiz, explain the idea in your own words, and use it in a short example.</p></div>
              <div className="how-step"><span className="how-num">3</span><strong>Unlock the next lesson</strong><p className="tiny muted">Master a lesson to open the next stop on the Teach Map.</p></div>
            </div>
            <div className="how-foot"><Link to="/learn" className="link-btn">See all lessons <ArrowRight size={13} /></Link><Link to="/packs" className="link-btn">Browse learning packs <ArrowRight size={13} /></Link><Link to="/teachmap" className="link-btn">Open the Teach Map <ArrowRight size={13} /></Link></div>
          </div>

          <div className="card next-card">
            <div className="card-head"><div><div className="eyebrow">Your next lesson</div><h3>Up next</h3></div><Link to="/learn" className="link-btn">All lessons <ArrowRight size={13} /></Link></div>
            {next ? (
              <div className="next-lesson">
                <div className="next-lesson-art" style={{ boxShadow: `inset 0 0 0 1px ${next.branchColor}55` }}>
                  <span className="next-branch" style={{ background: next.branchColor }}>{next.branch}</span>
                  <div className="next-art-step">{next.stepsCount} <span>steps</span></div>
                  <div className="tiny muted">≈ {next.duration} min</div>
                </div>
                <div className="grow min0">
                  <div className="row gap-8 wrap"><Badge tone="blue">{next.difficulty}</Badge>{next.progress?.status === 'learning' ? <Badge tone="blue">STILL LEARNING</Badge> : next.progress?.status === 'mastered' ? <Badge tone="green">MASTERED</Badge> : <Badge tone="gray">NOT STARTED</Badge>}</div>
                  <h3 className="mt-8">{next.title}</h3>
                  <p className="muted small">{next.description}</p>
                  <div className="concept-tags">{(next.concepts || []).slice(0, 5).map((c: string) => <span key={c} className="tag">{c}</span>)}</div>
                  <div className="next-actions"><Link to={`/learn/${next.id}`} className="btn btn-primary"><BookOpen size={16} /> Open lesson <ArrowRight size={15} /></Link><Link to="/whiteboard" className="btn btn-ghost"><PenTool size={15} /> Open the whiteboard</Link></div>
                </div>
              </div>
            ) : <p className="muted">No lessons are published yet.</p>}
          </div>

          <div className="card daily-card">
            <div className="card-head">
              <div><div className="eyebrow">Daily challenges</div><h3>Today's three drills</h3></div>
              <div className="streak-pill"><Flame size={15} /> {daily?.streak || 0} day streak</div>
            </div>
            <div className="daily-list">
              {(daily?.challenges || []).map((c: any) => (
                <div key={c.id} className={cx('daily-item', c.done && 'done')}>
                  <span className={cx('daily-check', c.done && 'done')}>{c.done ? <CheckCircle2 size={18} /> : <Circle size={18} />}</span>
                  <div className="grow"><div className="between row"><strong className="small">{c.title}</strong><span className="tiny gold">+{c.reward} XP</span></div><div className="tiny muted">{c.description}</div><div className="daily-bar"><ProgressBar value={(c.progress / c.goal) * 100} tone={c.done ? 'green' : 'blue'} height={5} /></div></div>
                  <span className="tiny muted nowrap">{c.progress}/{c.goal}</span>
                </div>
              ))}
            </div>
            {daily?.allDone && <div className="daily-done"><Trophy size={16} /> All daily challenges complete. Louie salutes you.</div>}
          </div>

          <div className="card">
            <div className="card-head"><div><div className="eyebrow">Launch bay</div><h3>Debate tools</h3></div></div>
            <div className="tool-grid">
              <Link to="/big100" className="tool-tile"><span className="tool-ico gold"><Award size={20} /></span><strong>Big 100</strong><span className="tiny muted">100 ideas, examples, and a quiz</span></Link>
              <Link to="/logic-lab" className="tool-tile"><span className="tool-ico blue"><Compass size={20} /></span><strong>Logic Lab</strong><span className="tiny muted">Truth tables and validity checks</span></Link>
              <Link to="/rapid-fire" className="tool-tile"><span className="tool-ico red"><Flame size={20} /></span><strong>Rapid Fire</strong><span className="tiny muted">60-second quiz sprint with streaks</span></Link>
              <Link to="/review" className="tool-tile"><span className="tool-ico purple"><Lightbulb size={20} /></span><strong>Review Hub</strong><span className="tiny muted">One flashcard deck for every key term</span></Link>
              <Link to="/skill-quiz" className="tool-tile"><span className="tool-ico blue"><Gauge size={20} /></span><strong>Skill Quiz</strong><span className="tiny muted">Adaptive T5–T0 rank test</span></Link>
              <Link to="/analyzer" className="tool-tile"><span className="tool-ico blue"><ScanSearch size={20} /></span><strong>Debate Analyzer</strong><span className="tiny muted">Premises, validity, fallacies, DNA, strength</span></Link>
              <Link to="/generator" className="tool-tile"><span className="tool-ico red"><Sparkles size={20} /></span><strong>Response Generator</strong><span className="tiny muted">10 rebuttal styles + Speed Blitz</span></Link>
              <Link to="/practice" className="tool-tile"><span className="tool-ico gold"><Swords size={20} /></span><strong>Practice Arena</strong><span className="tiny muted">Spar with 8 AI opponents</span></Link>
              <Link to="/whiteboard" className="tool-tile"><span className="tool-ico green"><PenTool size={20} /></span><strong>Whiteboard</strong><span className="tiny muted">Draw, save, replay, export</span></Link>
              {isMobile ? (
                <div className="tool-tile disabled" aria-disabled="true" title="Live Debate needs the desktop app on a computer."><span className="tool-ico purple"><Radio size={20} /></span><strong>Live Debate</strong><span className="tiny muted">Computer only · needs the desktop app</span></div>
              ) : (
                <Link to="/live" className="tool-tile"><span className="tool-ico purple"><Radio size={20} /></span><strong>Live Debate</strong><span className="tiny muted">Real-time transcription and rebuttals</span></Link>
              )}
              <Link to="/powerscaling" className="tool-tile"><span className="tool-ico cyan"><Zap size={20} /></span><strong>Scaling Lab</strong><span className="tiny muted">Feat calculators, tier ladder, verdict builder</span></Link>
              <Link to="/packs" className="tool-tile"><span className="tool-ico gold"><Layers size={20} /></span><strong>Learning Packs</strong><span className="tiny muted">PowerScaler, Fiction Debater, and more</span></Link>
              <Link to="/timer" className="tool-tile"><span className="tool-ico green"><Timer size={20} /></span><strong>Debate Timer</strong><span className="tiny muted">Timed rounds, sound cues, random motions</span></Link>
              <Link to="/arguments" className="tool-tile"><span className="tool-ico cyan"><Library size={20} /></span><strong>Argument Builder</strong><span className="tiny muted">Build, test, and save arguments</span></Link>
            </div>
          </div>
        </div>

        <div className="home-col-side">
          <AssistantCard />

          <div className="card">
            <div className="card-head"><div><div className="eyebrow">Next honor</div><h3>Achievements</h3></div><Link to="/achievements" className="link-btn">All <ArrowRight size={13} /></Link></div>
            <div className="row gap-12">
              <ScoreRing score={ach?.total ? Math.round(((ach.unlocked || 0) / ach.total) * 100) : 0} size={82} label="Unlocked" />
              <div className="grow">
                <div className="strong">{ach?.unlocked || 0} of {ach?.total || 12} earned</div>
                {ach?.next ? <><div className="small muted mt-4">{ach.next.title}</div><ProgressBar value={ach.next.progress} tone="gold" /><div className="tiny muted mt-4">{ach.next.current}/{ach.next.goal} · {ach.next.description}</div></> : <div className="small muted">Every honor unlocked!</div>}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-head"><div><div className="eyebrow">Activity</div><h3>Recent moves</h3></div></div>
            <div className="activity-list">
              {(dash?.recentActivity || []).length === 0 && <div className="muted small">Your activity will show up here.</div>}
              {(dash?.recentActivity || []).map((a: any, i: number) => (
                <div key={i} className="activity-item"><span className="activity-dot" /><div className="grow"><div className="small">{a.detail}</div><div className="tiny muted">{a.type.replace(/_/g, ' ')} · {timeAgo(a.created_at)}</div></div></div>
              ))}
            </div>
          </div>

          {!isDesktop && (
            <div className="card desktop-teaser">
              <div className="row gap-8"><Monitor size={18} className="accent-blue" /><strong>Desktop app adds live listening</strong></div>
              <p className="small muted">Capture microphone and system audio, get live transcripts with suggested rebuttals, and open the floating assistant over any window.</p>
              {isMobile ? (
                <div className="download-row disabled" title="Open this website on a Windows computer to download the desktop app."><Download size={14} /><span className="small">Desktop app is for Windows PCs only. Open this site on a computer to download it.</span></div>
              ) : (
                <>
                  <div className="row gap-8 wrap"><a className="btn btn-primary btn-sm" href={DESKTOP_DOWNLOAD_URL} download><Download size={14} /> Download for Windows (ZIP)</a><Link to="/live" className="btn btn-ghost btn-sm">See features <ArrowRight size={13} /></Link></div>
                  <p className="tiny muted mt-8">Download the ZIP file, unzip it, then run PresidentLouieAI-Setup.exe to install.</p>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function AssistantCard() {
  const { settings, toast } = useApp();
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [convId, setConvId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const voiceEnabled = settings?.voiceEnabled !== false;
  const narrator = useNarrator({ enabled: voiceEnabled, rate: settings?.speechRate || 0.82, pitch: settings?.voicePitch || 0.84 });

  useEffect(() => {
    get('/api/conversations?context=assistant').then((d) => {
      setConvId(d.conversation?.id || null);
      setMessages((d.messages || []).slice(-12).map((m: any) => ({ role: m.role, content: m.content, engine: m.engine })));
    }).catch(() => {});
  }, []);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [messages, busy]);

  const send = async (text?: string) => {
    const message = (text ?? input).trim(); if (!message || busy) return;
    setInput(''); setBusy(true);
    setMessages((prev) => [...prev, { role: 'user', content: message }, { role: 'assistant', content: '', pending: true }]);
    try {
      const res = await post('/api/assistant/chat', { message, conversationId: convId, context: 'assistant' });
      setConvId(res.conversationId || convId);
      setMessages((prev) => { const next = prev.slice(); next[next.length - 1] = { role: 'assistant', content: res.answer, engine: res.engine, links: Array.isArray(res.links) ? res.links : [] }; return next; });
      if (voiceEnabled) narrator.speak(res.answer);
    } catch (e: any) {
      setMessages((prev) => { const next = prev.slice(); next[next.length - 1] = { role: 'assistant', content: e.message || 'Louie could not reply.', error: true }; return next; });
      toast(e.message || 'Louie could not reply.', 'error');
    } finally { setBusy(false); }
  };

  const mic = useMicToText((text) => { setInput(text); }, { onInterrupt: () => narrator.cancel(), disabled: busy });

  return (
    <div className="card assistant-card">
      <div className="assistant-head">
        <div className="assistant-avatar"><LouieCharacter size={62} speaking={narrator.speaking || busy} thinking={busy} /></div>
        <div className="grow"><div className="eyebrow">Direct line</div><h3>Ask President Louie</h3><div className="tiny muted">{busy ? 'Thinking…' : narrator.speaking ? 'Speaking…' : 'Professor • online'}</div></div>
        {narrator.speaking && <button className="icon-btn" title="Stop voice" onClick={() => narrator.cancel()}><Square size={14} /></button>}
      </div>
      <div className="assistant-messages" ref={listRef}>
        {messages.length === 0 && <div className="assistant-welcome"><p className="small">“Ask me anything about logic, debate, philosophy, or how to use this academy. I will answer clearly, and I will not let a bad premise hide.”</p></div>}
        {messages.map((m, i) => (
          <div key={i} className={cx('msg', m.role === 'user' ? 'msg-user' : 'msg-assistant', m.error && 'msg-error')}>
            <div className="msg-body"><div className="msg-text">{m.pending ? <span className="thinking-inline"><Spinner size={13} /> Louie is thinking…</span> : m.content}</div>{m.role === 'assistant' && !m.pending && Array.isArray(m.links) && m.links.length > 0 && <div className="msg-links">{m.links.map((l: any, j: number) => <Link key={j} to={l.to} state={l.state} className="chip">{l.label}</Link>)}</div>}{m.role === 'assistant' && !m.pending && m.engine && <div className="msg-meta">{engineLabel(m.engine)}</div>}</div>
          </div>
        ))}
      </div>
      <div className="assistant-prompts">{QUICK_PROMPTS.map((p) => <button key={p} className="chip" disabled={busy} onClick={() => void send(p)}>{p}</button>)}</div>
      {mic.error && <div className="mic-error">{mic.error}</div>}
      {mic.listening && <div className="mic-status"><span className="rec-dot" />{mic.interim || 'Listening… press stop to transcribe.'}</div>}
      <form className="ask-input-row" onSubmit={(e: FormEvent) => { e.preventDefault(); void send(); }}>
        <input className="input ask-input" placeholder="Ask the professor…" value={input} onChange={(e) => setInput(e.target.value)} disabled={busy} />
        <div className="ask-input-btns">
          <button type="button" className={cx('icon-btn mic-btn', mic.listening && 'listening')} onClick={mic.toggle} disabled={busy || mic.busy} title="Voice input">{mic.busy ? <Spinner size={16} /> : mic.listening ? <Square size={15} /> : <Mic size={17} />}</button>
          <button type="submit" className="icon-btn send-btn" disabled={busy || !input.trim()} title="Send"><Send size={16} /></button>
        </div>
      </form>
    </div>
  );
}
