import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Flame, Gauge, PlayCircle, RotateCcw, Timer, Trophy, XCircle, Zap } from 'lucide-react';
import { get, post, cx } from '../lib/api';
import { Badge, ErrorBox, Loading, PageHeader } from '../components/UI';

type RapidQuestion = { key: string; question: string; options: string[]; category: string; lessonTitle: string; difficulty: string };
type RapidFeedback = { correct: boolean; correctChoice: number; explain: string; lessonId?: string; lessonTitle?: string };
type Best = { score: number; correct: number };

const BEST_KEY = 'louie_rapid_best_v1';
const LETTERS = ['A', 'B', 'C', 'D'];

function readBest(): Best {
  try {
    const raw = JSON.parse(localStorage.getItem(BEST_KEY) || 'null');
    if (raw && Number.isFinite(raw.score)) return { score: Number(raw.score) || 0, correct: Number(raw.correct) || 0 };
  } catch { /* ignore */ }
  return { score: 0, correct: 0 };
}

export function RapidFirePage() {
  const [info, setInfo] = useState<{ durationSec: number; roundSize: number; poolSize: number; scoring: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState<'idle' | 'playing' | 'done'>('idle');
  const [questions, setQuestions] = useState<RapidQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(60);
  const [score, setScore] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<RapidFeedback | null>(null);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [best, setBest] = useState<Best>(readBest);
  const [newBest, setNewBest] = useState(false);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const questionsRef = useRef<RapidQuestion[]>([]);
  const indexRef = useRef(0);
  const lockedRef = useRef(false);
  const bestRef = useRef(best);
  bestRef.current = best;
  const statsRef = useRef({ score: 0, correct: 0, answered: 0, streak: 0, bestStreak: 0 });
  const advanceTimerRef = useRef<number | null>(null);

  const clearAdvanceTimer = useCallback(() => {
    if (advanceTimerRef.current != null) { window.clearTimeout(advanceTimerRef.current); advanceTimerRef.current = null; }
  }, []);

  useEffect(() => {
    get('/api/rapid-fire')
      .then((d) => setInfo(d))
      .catch((e: any) => setError(e.message || 'Could not load Rapid Fire.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => () => { if (advanceTimerRef.current != null) window.clearTimeout(advanceTimerRef.current); }, []);

  const finishGame = useCallback(async () => {
    if (phaseRef.current !== 'playing') return;
    clearAdvanceTimer();
    phaseRef.current = 'done';
    lockedRef.current = true;
    setPhase('done');
    setLocked(false);
    setFeedback(null);
    const s = statsRef.current;
    setNewBest(s.score > bestRef.current.score && s.score > 0);
    setBest((prev) => {
      const next = { score: Math.max(prev.score, s.score), correct: Math.max(prev.correct, s.correct) };
      try { localStorage.setItem(BEST_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
    try { await post('/api/rapid-fire/finish', { score: s.score, correct: s.correct, answered: s.answered }); } catch { /* score still shown */ }
  }, [clearAdvanceTimer]);

  useEffect(() => {
    if (phase !== 'playing' || feedback) return;
    const id = window.setInterval(() => setTimeLeft((t) => Math.max(0, t - 1)), 1000);
    return () => window.clearInterval(id);
  }, [phase, feedback]);

  useEffect(() => {
    if (phase === 'playing' && timeLeft <= 0) void finishGame();
  }, [phase, timeLeft, finishGame]);

  const advance = useCallback(() => {
    clearAdvanceTimer();
    const next = indexRef.current + 1;
    if (next >= questionsRef.current.length) { void finishGame(); return; }
    indexRef.current = next;
    setIndex(next);
    setFeedback(null);
    setSelected(null);
    setLocked(false);
    lockedRef.current = false;
    setBusy(false);
  }, [finishGame, clearAdvanceTimer]);

  const start = async () => {
    if (busy) return;
    clearAdvanceTimer();
    setBusy(true); setError('');
    try {
      const d = await post('/api/rapid-fire/start', {});
      const list: RapidQuestion[] = Array.isArray(d.questions) ? d.questions : [];
      if (list.length < 4) throw new Error('Not enough questions are ready yet.');
      questionsRef.current = list;
      indexRef.current = 0;
      statsRef.current = { score: 0, correct: 0, answered: 0, streak: 0, bestStreak: 0 };
      lockedRef.current = false;
      phaseRef.current = 'playing';
      setQuestions(list); setIndex(0); setScore(0); setCorrect(0); setStreak(0); setBestStreak(0); setAnswered(0);
      setSelected(null); setFeedback(null); setLocked(false); setNewBest(false);
      setTimeLeft(Number(d.durationSec) || 60);
      setPhase('playing');
    } catch (e: any) {
      setError(e.message || 'Could not start Rapid Fire.');
    } finally { setBusy(false); }
  };

  const answer = async (choice: number) => {
    if (lockedRef.current || phaseRef.current !== 'playing') return;
    const q = questionsRef.current[indexRef.current];
    if (!q) return;
    lockedRef.current = true;
    setLocked(true);
    setSelected(choice);
    setBusy(true);
    try {
      const res: RapidFeedback = await post('/api/rapid-fire/check', { key: q.key, choice });
      if (phaseRef.current !== 'playing') return;
      setFeedback(res);
      const s = statsRef.current;
      s.answered += 1;
      if (res.correct) {
        const gain = 10 + Math.min(10, s.streak * 2);
        s.score += gain;
        s.correct += 1;
        s.streak += 1;
        s.bestStreak = Math.max(s.bestStreak, s.streak);
        setScore(s.score); setCorrect(s.correct); setStreak(s.streak); setBestStreak(s.bestStreak);
      } else {
        s.streak = 0;
        setStreak(0);
      }
      setAnswered(s.answered);
      setBusy(false);
      const delay = res.correct ? 1100 : 2600;
      advanceTimerRef.current = window.setTimeout(() => {
        advanceTimerRef.current = null;
        if (phaseRef.current === 'playing') advance();
      }, delay);
    } catch (e: any) {
      if (phaseRef.current !== 'playing') return;
      lockedRef.current = false; setLocked(false); setSelected(null); setBusy(false);
      setError(e.message || 'Could not check that answer.');
    }
  };

  useEffect(() => {
    if (phase !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (feedback) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); advance(); }
        return;
      }
      const n = Number(e.key);
      if (n >= 1 && n <= 4 && questionsRef.current[indexRef.current]?.options.length >= n) {
        e.preventDefault();
        void answer(n - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, index, feedback, advance]);

  if (loading) return <div className="page-content"><Loading label="Warming up Rapid Fire…" /></div>;
  if (error && phase === 'idle' && !questions.length) return <div className="page-content"><ErrorBox onRetry={() => window.location.reload()}>{error}</ErrorBox></div>;

  const q = phase === 'playing' ? questions[index] : null;
  const percent = Math.round((correct / Math.max(1, answered)) * 100);
  const timeDanger = timeLeft <= 10;

  return (
    <div className="page-content rapid-page">
      <PageHeader
        eyebrow="Arcade Quiz"
        title="Rapid Fire"
        subtitle="Beat the clock. Answer questions from across the whole academy, build a streak, and turn fast recall into real mastery."
        actions={<>
          <Link to="/skill-quiz" className="btn btn-ghost"><Gauge size={15} /> Adaptive Skill Quiz</Link>
          <Link to="/learn" className="btn btn-ghost"><PlayCircle size={15} /> Lessons</Link>
        </>}
      />

      {error && <div className="card rapid-error"><ErrorBox onRetry={() => { setError(''); if (phase === 'idle') void start(); }}>{error}</ErrorBox></div>}

      {phase === 'idle' && (
        <div className="rapid-lobby">
          <section className="card rapid-intro">
            <div className="rapid-glow" />
            <div className="rapid-intro-copy">
              <span className="pack-flag"><Flame size={12} /> 60-SECOND QUIZ SPRINT</span>
              <h2>How fast can you think?</h2>
              <p className="muted">Questions come from every lesson in the academy: logic, philosophy, rhetoric, powerscaling, and the new Metaphysics Deep Dive. Each answer is checked on the server, so no peeking.</p>
              <ul className="rapid-rules">
                <li><Zap size={14} /> <span>10 points for a correct answer. A hot streak adds up to +10 more.</span></li>
                <li><Timer size={14} /> <span>You have 60 seconds. The timer pauses while you read an answer. A wrong answer resets your streak.</span></li>
                <li><Trophy size={14} /> <span>Your best score is saved on this device.</span></li>
              </ul>
              <button className="btn btn-primary btn-lg" onClick={() => void start()} disabled={busy}>
                <PlayCircle size={20} /> {busy ? 'Loading questions…' : 'Start Rapid Fire'}
              </button>
            </div>
            <div className="rapid-intro-stats">
              <div className="rapid-ring"><Flame size={40} /><strong>60</strong><span>seconds</span></div>
              <div className="rapid-best-card"><span className="tiny muted">YOUR BEST</span><strong>{best.score}</strong><span className="tiny muted">points · {best.correct} correct</span></div>
              {info && <div className="tiny muted center">{info.poolSize} questions in the pool · up to {info.roundSize} per round</div>}
            </div>
          </section>

          <div className="rapid-tips-grid">
            <div className="card rapid-tip"><span className="tool-ico gold"><Timer size={18} /></span><strong>Read fast, not careless</strong><p className="tiny muted">Scan for words like “not”, “only”, and “must”. One small word can flip the answer.</p></div>
            <div className="card rapid-tip"><span className="tool-ico blue"><Flame size={18} /></span><strong>Protect your streak</strong><p className="tiny muted">After a few correct answers, each hit is worth up to 20 points. A guess that costs the streak is expensive.</p></div>
            <div className="card rapid-tip"><span className="tool-ico green"><Trophy size={18} /></span><strong>Review the misses</strong><p className="tiny muted">Every question shows the correct answer and a short explanation before the next one starts.</p></div>
          </div>
        </div>
      )}

      {phase === 'playing' && q && (
        <section className="card rapid-game">
          <div className="rapid-hud">
            <div className={cx('rapid-hud-item rapid-timer', timeDanger && 'danger')}><Timer size={18} /><strong>{Math.floor(timeLeft / 60)}:{String(timeLeft % 60).padStart(2, '0')}</strong></div>
            <div className="rapid-hud-item"><Zap size={17} /><strong>{score}</strong><span className="tiny muted">points</span></div>
            <div className="rapid-hud-item"><Flame size={17} /><strong>{streak}</strong><span className="tiny muted">streak</span></div>
            <div className="rapid-hud-item"><CheckCircle2 size={17} /><strong>{correct}</strong><span className="tiny muted">correct</span></div>
            <div className="rapid-hud-item rapid-hud-right"><span className="tiny muted">Question {answered + 1} of {questions.length}</span></div>
          </div>
          <div className="rapid-timebar"><span style={{ width: `${(timeLeft / Math.max(1, Number(info?.durationSec) || 60)) * 100}%` }} className={cx(timeDanger && 'danger')} /></div>

          <div className="rapid-qmeta">
            <Badge tone="blue">{q.category}</Badge>
            <Badge tone={q.difficulty === 'advanced' ? 'red' : q.difficulty === 'intermediate' ? 'gold' : 'green'}>{q.difficulty}</Badge>
            <span className="tiny muted ellipsis">{q.lessonTitle}</span>
          </div>
          <h2 className="rapid-question">{q.question}</h2>
          <div className="rapid-options">
            {q.options.map((opt, i) => {
              const isPicked = selected === i;
              const isRight = feedback && feedback.correctChoice === i;
              const isWrongPick = feedback && isPicked && !feedback.correct;
              return (
                <button
                  key={i}
                  type="button"
                  className={cx('rapid-option', isRight && 'correct', isWrongPick && 'wrong', isPicked && !feedback && 'picked', feedback && !isRight && !isWrongPick && 'dim')}
                  onClick={() => void answer(i)}
                  disabled={locked || busy}
                >
                  <span className="rapid-letter">{LETTERS[i]}</span>
                  <span className="grow">{opt}</span>
                  {isRight && <CheckCircle2 size={19} />}
                  {isWrongPick && <XCircle size={19} />}
                </button>
              );
            })}
          </div>
          <div className="rapid-footer">
            <span className="tiny muted">{feedback ? 'Timer paused. Press Enter or Space for the next question.' : 'Tip: press 1, 2, 3, or 4 on your keyboard to answer.'}</span>
            {feedback && (
              <div className={cx('rapid-feedback', feedback.correct ? 'ok' : 'bad')}>
                <strong>{feedback.correct ? 'Correct!' : `Not quite. The answer is ${LETTERS[feedback.correctChoice]}.`}</strong>
                {feedback.explain && <span>{feedback.explain}</span>}
              </div>
            )}
          </div>
        </section>
      )}

      {phase === 'done' && (
        <section className="card rapid-result">
          <div className="rapid-result-badge"><Trophy size={34} /></div>
          <div className="eyebrow">Round complete</div>
          <h2>{newBest ? 'New personal best!' : score >= 150 ? 'Blazing fast!' : score >= 80 ? 'Strong sprint.' : 'Good warm-up.'}</h2>
          <div className="rapid-result-score"><strong>{score}</strong><span>points</span></div>
          <div className="rapid-result-grid">
            <div><strong>{correct}/{answered}</strong><span className="tiny muted">correct</span></div>
            <div><strong>{percent}%</strong><span className="tiny muted">accuracy</span></div>
            <div><strong>{bestStreak}</strong><span className="tiny muted">best streak</span></div>
            <div><strong>{best.score}</strong><span className="tiny muted">saved best</span></div>
          </div>
          <div className="row gap-8 wrap center-row">
            <button className="btn btn-primary" onClick={() => void start()} disabled={busy}><RotateCcw size={16} /> Play again</button>
            <Link to="/skill-quiz" className="btn btn-ghost"><Gauge size={15} /> Take the Skill Quiz <ArrowRight size={14} /></Link>
            <Link to="/review" className="btn btn-ghost"><Zap size={15} /> Review key terms</Link>
          </div>
          {answered === 0 && <p className="tiny muted">No answers this round. Start again when you are ready.</p>}
        </section>
      )}
    </div>
  );
}
