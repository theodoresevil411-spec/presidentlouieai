import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, Gauge, Lock, RefreshCw, Sparkles, Target, Trophy, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get, post } from '../lib/api';
import { ErrorBox, Loading, PageHeader, Spinner } from '../components/UI';

interface Tier { id: string; name: string; min: number; max: number; color: string; blurb: string }
interface CurrentRank { tier: string; tierName: string; score: number | null; at: string | null }
interface QuizMeta { tiers: Tier[]; questionCount: number; bankSize: number; startLevel: number; maxLevel: number; maxPoints: number; categories: string[]; current: CurrentRank | null }
interface Question { id: string; text: string; options: string[]; category: string; level: number }
interface BreakdownRow { category: string; correct: number; total: number; points: number; maxPoints: number; percent: number }
interface ReviewRow { id: string; text: string; category: string; level: number; options: string[]; correct: boolean; chosen: number; correctChoice: number; explain: string }
interface QuizResult {
  tierId: string; tierName: string; percent: number; score: number; correct: number; total: number; earnedPoints: number; maxPoints: number; reachedLevel: number;
  message: string; at: string; tier: Tier; breakdown: BreakdownRow[]; weakest: BreakdownRow | null; strongest: BreakdownRow | null;
  nextTier: { id: string; name: string; min: number; pointsAway: number } | null; results: ReviewRow[];
}
interface StartResponse { token: string; question: Question; index: number; total: number; level: number; maxPoints: number }
interface AnswerResponse {
  correct: boolean; correctChoice: number; explain: string; pointsEarned: number; earnedPoints: number; level: number;
  done: boolean; index: number; total: number; token: string | null; nextQuestion: Question | null; result?: QuizResult;
}

const LETTERS = ['A', 'B', 'C', 'D'];

export function SkillQuizPage() {
  const { refreshMe, toast } = useApp();
  const [meta, setMeta] = useState<QuizMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState<'intro' | 'quiz' | 'result'>('intro');
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [index, setIndex] = useState(1);
  const [total, setTotal] = useState(24);
  const [selected, setSelected] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<AnswerResponse | null>(null);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [showReview, setShowReview] = useState(false);

  const load = async () => {
    setError('');
    setLoading(true);
    try {
      const d = await get<QuizMeta>('/api/skill-quiz');
      setMeta(d);
    } catch (e: any) {
      setError(e.message || 'Could not load the Skill Quiz.');
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const tiers = meta?.tiers || [];
  const current = meta?.current || null;
  const currentTierMeta = current ? tiers.find((t) => t.id === current.tier) : null;

  const startQuiz = async () => {
    if (starting) return;
    setStarting(true);
    try {
      const s = await post<StartResponse>('/api/skill-quiz/start', {});
      setToken(s.token);
      setQuestion(s.question);
      setIndex(s.index);
      setTotal(s.total);
      setSelected(null);
      setFeedback(null);
      setResult(null);
      setShowReview(false);
      setPhase('quiz');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e: any) {
      toast(e.message || 'Could not start the quiz.', 'error');
    } finally { setStarting(false); }
  };

  const lockAnswer = async () => {
    if (selected === null || !question || !token || submitting || feedback) return;
    setSubmitting(true);
    try {
      const res = await post<AnswerResponse>('/api/skill-quiz/answer', { token, id: question.id, choice: selected });
      setFeedback(res);
      if (res.done && res.result) setResult(res.result);
    } catch (e: any) {
      toast(e.message || 'Could not check that answer. Start the quiz again.', 'error');
    } finally { setSubmitting(false); }
  };

  const goNext = async () => {
    if (!feedback) return;
    if (feedback.done) {
      const r = feedback.result || result;
      setPhase('result');
      await refreshMe();
      if (r) toast(`Skill Quiz saved: ${r.tierId} · ${r.tierName} (${r.percent}%).`, r.tierId === 'T0' || r.tierId === 'T1' ? 'gold' : 'success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!feedback.nextQuestion || !feedback.token) return;
    setToken(feedback.token);
    setQuestion(feedback.nextQuestion);
    setIndex(feedback.index);
    setSelected(null);
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) return <div className="page-content"><Loading label="Loading the Skill Quiz…" /></div>;
  if (error || !meta) return <div className="page-content"><ErrorBox onRetry={() => void load()}>{error || 'The quiz is not available.'}</ErrorBox></div>;

  return (
    <div className="page-content sq-page">
      <PageHeader
        eyebrow="Adaptive Rank Assessment"
        title="Skill Quiz"
        subtitle="24 adaptive questions from a 600-question bank. Right answers make the next question harder. Wrong answers make it easier. Your result places you from T5 (lowest) to T0 (highest)."
        actions={current ? <span className="sq-header-rank" style={{ borderColor: currentTierMeta?.color || undefined, color: currentTierMeta?.color || undefined }}><Gauge size={14} /> Your rank: {current.tier} · {current.tierName}</span> : undefined}
      />

      {phase === 'intro' && (
        <>
          <div className="sq-intro-grid">
            <section className="card sq-intro-card">
              <div className="card-head">
                <div>
                  <div className="eyebrow"><Sparkles size={12} /> How it works</div>
                  <h3>A quiz that changes to match you</h3>
                </div>
                <Trophy size={22} className="accent-gold" />
              </div>
              <ul className="sq-points">
                <li><CheckCircle2 size={16} /> <span><strong>{meta.questionCount} questions</strong> picked from a bank of <strong>{meta.bankSize}</strong> across 6 difficulty levels.</span></li>
                <li><CheckCircle2 size={16} /> <span>The quiz starts at <strong>Level {meta.startLevel}</strong>. Each correct answer makes the next question one level harder (up to Level {meta.maxLevel}). Each wrong answer makes it one level easier (down to Level 1).</span></li>
                <li><CheckCircle2 size={16} /> <span>A correct answer at Level N earns N points. The top score is {meta.maxPoints} points, so harder questions are worth more.</span></li>
                <li><CheckCircle2 size={16} /> <span>After you lock an answer, you see right away if it is correct, with a short explanation. You cannot change a locked answer.</span></li>
                <li><CheckCircle2 size={16} /> <span>At the end you get a full answer review and a rank from T5 to T0. Your latest result is saved to your account.</span></li>
              </ul>
              <div className="row gap-10 sq-intro-actions">
                <button type="button" className="btn btn-primary btn-lg" onClick={() => void startQuiz()} disabled={starting}>
                  {starting ? <Spinner size={18} /> : <Gauge size={18} />} Start the adaptive quiz <ArrowRight size={16} />
                </button>
                {current && <Link to="/learn" className="btn btn-ghost"><BookOpen size={15} /> Back to lessons</Link>}
              </div>
              {current && (
                <div className="sq-last-result">
                  <div className="sq-last-badge" style={{ background: `${currentTierMeta?.color || '#4d8dff'}22`, color: currentTierMeta?.color || '#4d8dff', borderColor: `${currentTierMeta?.color || '#4d8dff'}66` }}>{current.tier}</div>
                  <div>
                    <strong className="small">Latest saved result: {current.tier} · {current.tierName}{current.score !== null ? ` — ${current.score}%` : ''}</strong>
                    <div className="tiny muted">{current.at ? `Taken ${new Date(current.at).toLocaleDateString()}. ` : ''}Each run picks new questions. A new attempt replaces this saved rank.</div>
                  </div>
                </div>
              )}
            </section>

            <section className="card sq-scale-card">
              <div className="card-head">
                <div>
                  <div className="eyebrow"><Target size={12} /> The scale</div>
                  <h3>T0 is the top. T5 is the start.</h3>
                </div>
              </div>
              <div className="sq-ladder">
                {tiers.map((t) => {
                  const active = current?.tier === t.id;
                  return (
                    <div key={t.id} className={`sq-rung ${active ? 'active' : ''}`} style={{ ['--tier' as any]: t.color }}>
                      <span className="sq-rung-id">{t.id}</span>
                      <div className="grow min0">
                        <div className="sq-rung-name">{t.name} <span className="sq-rung-range">{t.min}-{t.max}%</span></div>
                        <div className="tiny muted">{t.blurb}</div>
                      </div>
                      {active && <span className="sq-rung-you">You</span>}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </>
      )}

      {phase === 'quiz' && question && (
        <section className="card sq-quiz-card">
          <div className="sq-progress-row">
            <span className="sq-progress-label">Question <strong>{index}</strong> of {total}</span>
            <span className="sq-levels" aria-label={`Question difficulty: Level ${question.level} of 6`}>
              {[1, 2, 3, 4, 5, 6].map((n) => <span key={n} className={`sq-level-pip ${n <= question.level ? 'on' : ''} ${n === question.level ? 'current' : ''}`} />)}
              <span className="sq-levels-label">Level {question.level} of 6</span>
            </span>
          </div>
          <div className="sq-progress-track"><div className="sq-progress-fill" style={{ width: `${(index / total) * 100}%` }} /></div>

          <div className="sq-question">
            <div className="sq-q-tags">
              <span className="sq-tag">{question.category}</span>
              <span className="sq-tag sq-tag-level">Level {question.level} · {question.level} {question.level === 1 ? 'point' : 'points'} if correct</span>
            </div>
            <h2 className="sq-q-text">{question.text}</h2>
            <div className="sq-options" role="radiogroup" aria-label="Answer choices">
              {question.options.map((opt, oi) => {
                let cls = '';
                if (feedback) {
                  if (oi === feedback.correctChoice) cls = 'is-correct';
                  else if (oi === selected) cls = 'is-wrong';
                } else if (selected === oi) cls = 'selected';
                return (
                  <button
                    key={oi}
                    type="button"
                    role="radio"
                    aria-checked={selected === oi}
                    className={`sq-option ${cls}`}
                    onClick={() => { if (!feedback) setSelected(oi); }}
                    disabled={Boolean(feedback) || submitting}
                  >
                    <span className="sq-option-letter">{LETTERS[oi]}</span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {feedback && (
            <div className={`sq-feedback ${feedback.correct ? 'right' : 'wrong'}`}>
              <div className="sq-feedback-head">
                {feedback.correct ? <CheckCircle2 size={17} /> : <XCircle size={17} />}
                <strong>
                  {feedback.correct
                    ? `Correct! +${feedback.pointsEarned} ${feedback.pointsEarned === 1 ? 'point' : 'points'}`
                    : `Not quite. The correct answer is ${LETTERS[feedback.correctChoice]}.`}
                </strong>
                <span className="sq-feedback-next">
                  {feedback.done
                    ? 'Final question answered.'
                    : feedback.nextQuestion && feedback.nextQuestion.level > question.level
                      ? `Next question: Level ${feedback.nextQuestion.level}, one level harder.`
                      : feedback.nextQuestion && feedback.nextQuestion.level < question.level
                        ? `Next question: Level ${feedback.nextQuestion.level}, one level easier.`
                        : `Next question stays at Level ${feedback.nextQuestion?.level ?? question.level}.`}
                </span>
              </div>
              <div className="sq-feedback-explain"><strong>Why:</strong> {feedback.explain}</div>
            </div>
          )}

          <div className="sq-nav">
            <span className="tiny muted sq-nav-hint sq-nav-wide">
              {feedback
                ? `Total so far: ${feedback.earnedPoints} ${feedback.earnedPoints === 1 ? 'point' : 'points'}.`
                : selected === null
                  ? 'Pick the best answer, then lock it in.'
                  : 'Check your answer. You cannot change it after you lock it in.'}
            </span>
            {!feedback ? (
              <button type="button" className="btn btn-primary" onClick={() => void lockAnswer()} disabled={selected === null || submitting}>
                {submitting ? <Spinner size={15} /> : <Lock size={15} />} Lock answer
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => void goNext()}>
                {feedback.done ? <><Trophy size={15} /> See my rank</> : <>Next question <ArrowRight size={15} /></>}
              </button>
            )}
          </div>
        </section>
      )}

      {phase === 'result' && result && (
        <>
          <section className="card sq-result-card" style={{ ['--tier' as any]: result.tier.color }}>
            <div className="sq-result-hero">
              <div className="sq-result-badge">
                <div className="sq-result-tier">{result.tierId}</div>
                <div className="sq-result-tier-name">{result.tierName}</div>
              </div>
              <div className="grow min0">
                <div className="eyebrow"><Gauge size={12} /> Your Skill Rank</div>
                <h2 className="sq-result-title">{result.tierId} · {result.tierName}</h2>
                <p className="sq-result-msg">{result.message}</p>
                <div className="sq-result-stats">
                  <span><strong>{result.percent}%</strong> weighted score</span>
                  <span><strong>{result.correct}/{result.total}</strong> correct</span>
                  <span><strong>{result.earnedPoints}/{result.maxPoints}</strong> points</span>
                  <span><strong>Level {result.reachedLevel}</strong> reached</span>
                </div>
              </div>
            </div>

            <div className="sq-result-scale">
              <div className="sq-scale-bar">
                {tiers.slice().reverse().map((t) => (
                  <div key={t.id} className={`sq-scale-seg ${result.tierId === t.id ? 'active' : ''}`} style={{ ['--tier' as any]: t.color, flex: t.max - t.min + 1 }} title={`${t.id} ${t.name}: ${t.min}-${t.max}%`}>
                    <span>{t.id}</span>
                  </div>
                ))}
              </div>
              <div className="sq-scale-marker" style={{ left: `${Math.max(2, Math.min(98, result.percent))}%` }}><span>{result.percent}%</span></div>
            </div>

            <div className="sq-result-next">
              {result.nextTier ? (
                <>
                  <div className="row gap-8"><Target size={15} className="accent-blue" /><strong className="small">Next tier: {result.nextTier.id} · {result.nextTier.name} (from {result.nextTier.min}%)</strong></div>
                  <div className="tiny muted">{result.nextTier.pointsAway === 1 ? '1 more weighted point' : `${result.nextTier.pointsAway} more weighted points`} would move you up. {result.weakest ? `Your weakest area is ${result.weakest.category} (${result.weakest.percent}%).` : ''}</div>
                </>
              ) : (
                <div className="row gap-8"><Trophy size={15} className="accent-gold" /><strong className="small">You hold the top tier, T0. There is no higher rank.</strong></div>
              )}
            </div>
          </section>

          <div className="sq-result-grid">
            <section className="card">
              <div className="card-head"><div><div className="eyebrow"><Target size={12} /> By area</div><h3>Where you are strong</h3></div></div>
              <div className="sq-areas">
                {result.breakdown.map((b) => (
                  <div key={b.category} className="sq-area">
                    <div className="sq-area-top"><span className="small strong">{b.category}</span><span className="tiny muted">{b.total > 0 ? `${b.correct}/${b.total} correct · ${b.percent}%` : 'Not asked this run'}</span></div>
                    <div className="sq-area-track"><div className="sq-area-fill" style={{ width: `${b.total > 0 ? b.percent : 0}%`, opacity: b.total > 0 ? 1 : 0.25 }} /></div>
                  </div>
                ))}
              </div>
              {result.nextTier && result.strongest && result.weakest && result.strongest.category !== result.weakest.category && (
                <p className="small muted sq-area-tip">Strongest: <strong>{result.strongest.category}</strong>. Focus next on <strong>{result.weakest.category}</strong> to climb faster.</p>
              )}
              <div className="row gap-10 sq-result-actions">
                <Link to="/learn" className="btn btn-primary"><BookOpen size={15} /> Practice lessons</Link>
                <button type="button" className="btn btn-ghost" onClick={() => setShowReview((v) => !v)}>{showReview ? 'Hide answer review' : 'Review all answers'}</button>
                <button type="button" className="btn btn-ghost" onClick={() => void startQuiz()} disabled={starting}>{starting ? <Spinner size={15} /> : <RefreshCw size={15} />} New quiz</button>
              </div>
            </section>

            <section className="card sq-saved-card">
              <div className="card-head"><div><div className="eyebrow"><CheckCircle2 size={12} /> Saved</div><h3>Your rank is saved</h3></div></div>
              <p className="small muted">This result is saved to your account. It shows on Home, Settings, and this page. A new attempt replaces it with your latest result.</p>
              <div className="sq-saved-rows">
                <div><span className="tiny muted">Tier</span><strong>{result.tierId} · {result.tierName}</strong></div>
                <div><span className="tiny muted">Weighted score</span><strong>{result.percent}%</strong></div>
                <div><span className="tiny muted">Correct answers</span><strong>{result.correct} of {result.total}</strong></div>
                <div><span className="tiny muted">Top level reached</span><strong>Level {result.reachedLevel} of 6</strong></div>
                <div><span className="tiny muted">Taken</span><strong>{new Date(result.at).toLocaleString()}</strong></div>
              </div>
              <Link to="/home" className="btn btn-ghost btn-sm"><ArrowRight size={14} /> Go to Home</Link>
            </section>
          </div>

          {showReview && (
            <section className="card sq-review">
              <div className="card-head"><div><div className="eyebrow">Answer review</div><h3>Every question, your answer, and why</h3></div></div>
              <div className="sq-review-list">
                {result.results.map((r, i) => (
                  <div key={r.id} className={`sq-review-item ${r.correct ? 'right' : 'wrong'}`}>
                    <div className="sq-review-head">
                      {r.correct ? <CheckCircle2 size={17} className="accent-green" /> : <XCircle size={17} className="accent-red" />}
                      <div className="grow min0"><div className="small strong">{i + 1}. {r.text}</div><div className="tiny muted">{r.category} · Level {r.level} · {r.level} {r.level === 1 ? 'point' : 'points'}</div></div>
                    </div>
                    <div className="sq-review-opts">
                      {r.options.map((opt, oi) => {
                        const cls = oi === r.correctChoice ? 'correct' : (oi === r.chosen && !r.correct ? 'picked-wrong' : '');
                        return (
                          <div key={oi} className={`sq-review-opt ${cls}`}>
                            <span className="sq-review-letter">{LETTERS[oi]}</span> {opt}
                            {oi === r.correctChoice && <span className="sq-review-tag">Correct answer</span>}
                            {oi === r.chosen && oi !== r.correctChoice && <span className="sq-review-tag wrong">Your answer</span>}
                          </div>
                        );
                      })}
                    </div>
                    {r.explain && <div className="sq-review-explain"><strong>Why:</strong> {r.explain}</div>}
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
