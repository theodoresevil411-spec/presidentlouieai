import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Swords, Send, Mic, Square, Flag, Trophy, Clock, RotateCcw, ChevronRight, MessageSquare, Sparkles, Info, CheckCircle2, AlertTriangle, Gavel, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get, post, cx, engineLabel, formatDate, timeAgo } from '../lib/api';
import { useMicToText } from '../hooks/useMicToText';
import { Badge, ConfirmDialog, ErrorBox, Loading, PageHeader, ProgressBar, ScoreRing, Segmented, Spinner, Tabs } from '../components/UI';

const TOPICS = ['Social media does more harm than good', 'Homework should be abolished', 'Video games are a legitimate sport', 'Artificial intelligence will create more jobs than it destroys', 'School uniforms should be required', 'This house believes free speech has limits'];

export function PracticeArenaPage() {
  const { settings, toast, refreshMe } = useApp();
  const [opponents, setOpponents] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [topic, setTopic] = useState('');
  const [side, setSide] = useState<'For' | 'Against'>('For');
  const [difficulty, setDifficulty] = useState(settings?.difficulty || 'beginner');
  const [starting, setStarting] = useState(false);
  const [session, setSession] = useState<any>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [score, setScore] = useState<any>(null);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [opponentTab, setOpponentTab] = useState<'setup' | 'history'>('setup');
  const chatRef = useRef<HTMLDivElement>(null);

  const load = async () => {
    setError('');
    try {
      const [o, s] = await Promise.all([get('/api/practice/opponents'), get('/api/practice/sessions')]);
      setOpponents(o.opponents || []); setSessions(s.sessions || []);
      setSelected((cur) => cur || o.opponents?.[0]?.id || null);
    } catch (e: any) { setError(e.message || 'Could not load the Practice Arena.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  useEffect(() => { chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: 'smooth' }); }, [session?.rounds?.length, sending]);

  const opponent = opponents.find((o) => o.id === (session?.opponent || selected));

  const start = async () => {
    if (!selected) { toast('Choose an opponent first.', 'info'); return; }
    if (topic.trim().length < 4) { toast('Enter a debate topic (at least 4 characters).', 'info'); return; }
    setStarting(true);
    try {
      const res = await post('/api/practice/start', { opponent: selected, topic: topic.trim(), side, difficulty });
      setSession(res.session); setScore(null); setInput('');
      toast(`${opponent?.name || 'Opponent'} accepted your challenge.`, 'success');
    } catch (e: any) { toast(e.message || 'Could not start the debate.', 'error'); }
    finally { setStarting(false); }
  };

  const send = async (text?: string) => {
    const message = (text ?? input).trim(); if (!message || sending || !session) return;
    if (message.length < 4) { toast('Write a fuller argument first.', 'info'); return; }
    setInput(''); setSending(true);
    setSession((s: any) => ({ ...s, rounds: [...s.rounds, { role: 'user', content: message, at: new Date().toISOString() }] }));
    try {
      const res = await post(`/api/practice/${session.id}/reply`, { message });
      setSession((s: any) => ({ ...s, rounds: res.rounds }));
    } catch (e: any) {
      toast(e.message || 'Opponent could not reply.', 'error');
      setSession((s: any) => ({ ...s, rounds: s.rounds.slice(0, -1) })); setInput(message);
    } finally { setSending(false); }
  };

  const finish = async () => {
    if (!session) return;
    setConfirmFinish(false); setFinishing(true);
    try {
      const res = await post(`/api/practice/${session.id}/finish`, {});
      const sc = res.score || res.session?.score || res;
      setScore(sc); setSession((s: any) => ({ ...s, status: 'completed', score: sc }));
      toast(`Bout judged: ${sc.overall ?? '—'}/100${sc.grade ? ` (${sc.grade})` : ''}.`, 'success');
      void load(); void refreshMe();
    } catch (e: any) { toast(e.message || 'Could not judge this bout.', 'error'); }
    finally { setFinishing(false); }
  };

  const leaveRoom = () => { setSession(null); setScore(null); setInput(''); };
  const mic = useMicToText((text) => setInput(text), { disabled: sending || Boolean(score) || session?.status !== 'active' });

  if (loading) return <div className="page-content"><Loading label="Opening the Practice Arena…" /></div>;
  if (error) return <div className="page-content"><ErrorBox onRetry={() => void load()}>{error}</ErrorBox></div>;

  if (session) {
    const rounds = session.rounds || [];
    const userTurns = rounds.filter((r: any) => r.role === 'user').length;
    return (
      <div className="page-content arena-page">
        <div className="arena-room-head card">
          <div className="row gap-12 wrap grow">
            <button className="btn btn-ghost btn-sm" onClick={leaveRoom}><RotateCcw size={14} /> Lobby</button>
            <div className="opp-badge" style={{ background: `${opponent?.color || '#4d8dff'}22`, color: opponent?.color || '#4d8dff', borderColor: `${opponent?.color || '#4d8dff'}66` }}>{opponent?.icon || '⚔'}</div>
            <div className="min0"><div className="strong">{opponent?.name || 'Opponent'} <span className="muted small">vs You</span></div><div className="tiny muted ellipsis">Motion: {session.topic}</div></div>
            <Badge tone="blue">You: {session.side}</Badge><Badge tone="gold">{session.difficulty}</Badge><Badge tone={session.status === 'active' ? 'green' : 'gray'}>{session.status === 'active' ? `ROUND ${userTurns + 1}` : 'JUDGED'}</Badge>
          </div>
          {session.status === 'active' && <button className="btn btn-danger btn-sm" onClick={() => setConfirmFinish(true)} disabled={finishing || sending}>{finishing ? <Spinner size={14} /> : <Gavel size={14} />} Finish & Judge</button>}
        </div>

        {score && <Scorecard score={score} onClose={leaveRoom} onRematch={() => { leaveRoom(); setOpponentTab('setup'); }} />}

        <div className="arena-chat-layout">
          <div className="card arena-chat-card">
            <div className="arena-chat" ref={chatRef}>
              {rounds.map((r: any, i: number) => (
                <div key={i} className={cx('arena-msg', r.role === 'user' ? 'user' : 'opponent')}>
                  <div className="arena-avatar" style={r.role === 'opponent' ? { background: `${opponent?.color || '#4d8dff'}22`, color: opponent?.color || '#4d8dff' } : undefined}>{r.role === 'user' ? 'YOU' : (opponent?.icon || 'AI')}</div>
                  <div className="arena-bubble">
                    <div className="row between gap-8"><strong className="tiny">{r.role === 'user' ? 'You' : opponent?.name}</strong>{r.role === 'opponent' && r.engine && <span className="tiny muted">{engineLabel(r.engine)}</span>}</div>
                    <p className="small">{r.content}</p>
                  </div>
                </div>
              ))}
              {sending && <div className="arena-msg opponent"><div className="arena-avatar" style={{ background: `${opponent?.color || '#4d8dff'}22`, color: opponent?.color || '#4d8dff' }}>{opponent?.icon || 'AI'}</div><div className="arena-bubble typing"><span className="thinking-inline"><Spinner size={13} /> {opponent?.name} is preparing an objection…</span></div></div>}
              {rounds.length > 0 && !sending && session.status === 'active' && <div className="round-note">Opponent has the floor again. Answer with a premise, evidence, or a direct challenge.</div>}
            </div>
            {session.status === 'active' ? (
              <div className="arena-compose">
                {mic.error && <div className="mic-error">{mic.error}</div>}
                {mic.listening && <div className="mic-status"><span className="rec-dot" />{mic.interim || 'Listening… press stop to insert your argument.'}</div>}
                {mic.busy && <div className="mic-status"><Spinner size={13} /> Transcribing your voice…</div>}
                <div className="ask-input-row">
                  <textarea className="input ask-input" rows={2} placeholder={`Argue ${session.side}: give a clear premise and conclusion…`} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }} disabled={sending} />
                  <div className="ask-input-btns">
                    <button type="button" className={cx('icon-btn mic-btn', mic.listening && 'listening')} onClick={mic.toggle} disabled={sending || mic.busy} title="Speak your argument">{mic.busy ? <Spinner size={16} /> : mic.listening ? <Square size={15} /> : <Mic size={17} />}</button>
                    <button type="button" className="icon-btn send-btn" onClick={() => void send()} disabled={sending || !input.trim()} title="Send argument"><Send size={16} /></button>
                  </div>
                </div>
                <div className="tiny muted mt-6">Enter sends · Shift+Enter adds a line. Every reply is saved in this session.</div>
              </div>
            ) : (
              <div className="arena-finished"><CheckCircle2 size={16} /> This bout is finished and judged. Start a new debate from the lobby.</div>
            )}
          </div>

          <aside className="arena-side">
            <div className="card">
              <div className="row gap-10"><div className="opp-badge" style={{ background: `${opponent?.color}22`, color: opponent?.color, borderColor: `${opponent?.color}66` }}>{opponent?.icon}</div><div><strong>{opponent?.name}</strong><div className="tiny muted">{opponent?.title}</div></div></div>
              <p className="small muted mt-8">{opponent?.description}</p>
              <div className="tiny muted">Strengths: {opponent?.strengths}</div>
            </div>
            <div className="card">
              <div className="eyebrow">Debate tips</div>
              <ul className="dot-list small">
                <li>State one clear claim and support it with premises.</li>
                <li>Answer the opponent’s question directly. Do not dodge.</li>
                <li>Ask for evidence when a premise is merely asserted.</li>
                <li>Name the flaw: validity, hidden assumption, or unsupported premise.</li>
              </ul>
            </div>
            {!score && session.status === 'active' && <button className="btn btn-ghost btn-block" onClick={() => setConfirmFinish(true)} disabled={userTurns === 0 || sending} title={userTurns === 0 ? 'Send at least one reply first' : ''}><Flag size={15} /> Finish & get scorecard</button>}
          </aside>
        </div>
        <ConfirmDialog open={confirmFinish} title="Finish this bout?" message="Louie will judge the debate now. You cannot send more replies in this session." confirmLabel="Finish & judge" onConfirm={() => void finish()} onCancel={() => setConfirmFinish(false)} busy={finishing} />
      </div>
    );
  }

  return (
    <div className="page-content arena-page">
      <PageHeader
        eyebrow="Sparring Ground"
        title="Practice Arena"
        subtitle="Face eight AI debate opponents. Pick a motion, choose your side, set the difficulty, and defend your case round by round. Finish for a full scorecard."
        actions={<Badge tone="red"><Swords size={13} /> 8 opponents</Badge>}
      />
      <Tabs value={opponentTab} onChange={setOpponentTab} tabs={[{ value: 'setup', label: <><Swords size={15} /> New Debate</> }, { value: 'history', label: <><Clock size={15} /> Past Bouts ({sessions.length})</> }]} />

      {opponentTab === 'setup' ? (
        <div className="arena-setup-layout">
          <div className="arena-main">
            <div className="opponent-grid">
              {opponents.map((o) => (
                <button key={o.id} className={cx('opponent-card card', selected === o.id && 'selected')} style={{ borderColor: selected === o.id ? o.color : undefined }} onClick={() => setSelected(o.id)}>
                  <div className="row between"><span className="opp-badge" style={{ background: `${o.color}22`, color: o.color, borderColor: `${o.color}66` }}>{o.icon}</span>{selected === o.id && <CheckCircle2 size={18} style={{ color: o.color }} />}</div>
                  <strong>{o.name}</strong>
                  <span className="tiny" style={{ color: o.color }}>{o.title}</span>
                  <p className="tiny muted">{o.description}</p>
                  <div className="opp-tagline">“{o.tagline}”</div>
                  <div className="opp-strengths"><span className="tiny muted">Strengths:</span> <span className="tiny">{o.strengths}</span></div>
                </button>
              ))}
            </div>
          </div>
          <aside className="card arena-config">
            <div className="eyebrow">Match setup</div>
            <div className="row gap-10"><div className="opp-badge" style={{ background: `${opponent?.color}22`, color: opponent?.color, borderColor: `${opponent?.color}66` }}>{opponent?.icon}</div><div><strong>{opponent?.name || 'Choose an opponent'}</strong><div className="tiny muted">{opponent?.title}</div></div></div>
            <label className="field mt-12"><span className="field-label">Debate topic</span><input className="input" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Type any motion…" maxLength={160} /></label>
            <div className="topic-chips">{TOPICS.map((t) => <button key={t} className="chip" onClick={() => setTopic(t)}>{t}</button>)}</div>
            <div className="field"><span className="field-label">Your side</span><Segmented value={side} onChange={setSide} options={[{ value: 'For', label: 'For the motion' }, { value: 'Against', label: 'Against the motion' }]} /></div>
            <div className="field"><span className="field-label">Difficulty</span><Segmented value={difficulty} onChange={(d) => setDifficulty(d as any)} options={[{ value: 'beginner', label: 'Beginner' }, { value: 'intermediate', label: 'Intermediate' }, { value: 'advanced', label: 'Advanced' }]} /></div>
            <button className="btn btn-primary btn-lg btn-block" onClick={() => void start()} disabled={starting || !selected || !topic.trim()}>{starting ? <Spinner size={17} /> : <Swords size={17} />} {starting ? 'Entering the arena…' : 'Start debate'}</button>
            <div className="tiny muted mt-8"><Info size={12} /> Your opening is generated by the opponent. Reply at least once, then press Finish & Judge for a 10-category scorecard.</div>
          </aside>
        </div>
      ) : (
        <div className="card">
          <div className="card-head"><div><div className="eyebrow">History</div><h3>Your practice bouts</h3></div><button className="btn btn-ghost btn-sm" onClick={() => { setLoading(true); void load(); }}><RefreshCw size={14} /> Refresh</button></div>
          {sessions.length === 0 && <div className="empty-state"><div className="empty-icon">⚔️</div><h3>No bouts yet</h3><div className="muted">Choose an opponent and start your first debate.</div></div>}
          <div className="session-list">
            {sessions.map((s: any) => {
              const o = opponents.find((x) => x.id === s.opponent);
              return (
                <div key={s.id} className="session-row">
                  <span className="opp-badge" style={{ background: `${o?.color || '#4d8dff'}22`, color: o?.color || '#4d8dff', borderColor: `${o?.color || '#4d8dff'}66` }}>{o?.icon || '⚔'}</span>
                  <div className="grow min0"><strong className="small">{o?.name || s.opponent}</strong><div className="tiny muted ellipsis">“{s.topic}” · You: {s.side} · {s.difficulty}</div></div>
                  <Badge tone={s.status === 'completed' ? 'green' : 'blue'}>{s.status === 'completed' ? 'JUDGED' : 'ACTIVE'}</Badge>
                  {s.score?.overall !== undefined && <span className="score-mini"><strong>{s.score.overall}</strong>/100 {s.score.grade}</span>}
                  <span className="tiny muted nowrap">{timeAgo(s.updatedAt || s.createdAt)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function Scorecard({ score, onClose, onRematch }: { score: any; onClose: () => void; onRematch: () => void }) {
  const overall = score.overall ?? 0;
  return (
    <div className="card arena-scorecard">
      <div className="row gap-16 wrap">
        <ScoreRing score={overall} size={118} label={`Grade ${score.grade || '—'}`} />
        <div className="grow">
          <div className="eyebrow"><Trophy size={12} /> Judge’s verdict</div>
          <h3>{score.verdict || 'Bout judged'}</h3>
          <p className="small muted">{score.grade ? `Overall grade: ${score.grade}. ` : ''}Every category score comes from your replies in this bout.</p>
          <div className="row gap-8 mt-8 wrap"><button className="btn btn-primary btn-sm" onClick={onRematch}><RotateCcw size={14} /> New debate</button><button className="btn btn-ghost btn-sm" onClick={onClose}>Back to lobby</button></div>
        </div>
      </div>
      <div className="category-grid compact">
        {(score.categories || []).map((c: any) => (
          <div key={c.key || c.label} className="cat-row"><div className="between row"><strong className="small">{c.label}</strong><span className={cx('cat-score', c.score >= 80 ? 'green' : c.score >= 60 ? 'gold' : 'red')}>{c.score}</span></div><ProgressBar value={c.score} tone={c.score >= 80 ? 'green' : c.score >= 60 ? 'gold' : 'red'} height={5} /><div className="tiny muted mt-4">{c.reason}</div></div>
        ))}
      </div>
      <div className="analysis-grid three mt-12">
        <div><div className="eyebrow">Strengths</div>{(score.strengths || []).map((s: any, i: number) => <div key={i} className="tiny mt-4"><CheckCircle2 size={12} className="accent-green" /> {s.note || s.category || s}</div>)}</div>
        <div><div className="eyebrow">Weaknesses</div>{(score.weaknesses || []).map((s: any, i: number) => <div key={i} className="tiny mt-4"><AlertTriangle size={12} className="accent-gold" /> {s.note || s.category || s}</div>)}</div>
        <div><div className="eyebrow">Recommendations</div>{(score.recommendations || []).map((s: any, i: number) => <div key={i} className="tiny mt-4"><Sparkles size={12} className="accent-blue" /> {s.tip || s.category || s}</div>)}</div>
      </div>
    </div>
  );
}
