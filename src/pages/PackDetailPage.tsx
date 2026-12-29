import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, CheckCircle2, Circle, Clock, Copy, Layers, Lock, PlayCircle, RotateCcw, Sparkles, Target, BookOpen, Zap, GraduationCap, Map as MapIcon, PenLine, Shuffle, Lightbulb, Gauge, XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get, post, cx } from '../lib/api';
import { Badge, ErrorBox, Loading, ProgressBar, ScoreRing } from '../components/UI';
import { PACK_ICONS, toneOf, diffTone, statusOf, packPlanMarkdown, type PackData, type PackLesson, type PackTerm } from '../lib/pack-ui';
import { copyToClipboard } from '../lib/scaling';

export function PackDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useApp();
  const [pack, setPack] = useState<PackData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [checks, setChecks] = useState<boolean[]>([]);

  const load = async () => {
    if (!id) return;
    setLoading(true); setError(''); setNotFound(false);
    try {
      const d = await get<{ pack: PackData }>(`/api/packs/${id}`);
      setPack(d.pack);
      let stored: boolean[] = [];
      try { stored = JSON.parse(localStorage.getItem(`louie_pack_checks_${id}`) || '[]'); } catch { stored = []; }
      setChecks((d.pack.checklist || []).map((_, i) => Boolean(stored[i])));
    } catch (e: any) {
      if (e?.status === 404) setNotFound(true); else setError(e.message || 'Could not load this pack.');
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);

  const tone = pack ? toneOf(pack) : toneOf({});
  const Icon = pack ? (PACK_ICONS[pack.icon] || BookOpen) : BookOpen;
  const markdown = useMemo(() => (pack ? packPlanMarkdown(pack) : ''), [pack]);

  const toggleCheck = (i: number) => {
    if (!pack || !id) return;
    const next = checks.slice(); next[i] = !next[i];
    setChecks(next);
    try { localStorage.setItem(`louie_pack_checks_${id}`, JSON.stringify(next)); } catch { /* ignore */ }
  };
  const resetChecks = () => {
    if (!pack || !id) return;
    setChecks(pack.checklist.map(() => false));
    try { localStorage.removeItem(`louie_pack_checks_${id}`); } catch { /* ignore */ }
  };
  const copyPlan = async () => {
    const ok = await copyToClipboard(markdown);
    toast(ok ? 'Study plan copied as Markdown.' : 'Could not copy the plan.', ok ? 'success' : 'error');
  };

  if (loading) return <div className="page-content"><Loading label="Opening the pack…" /></div>;
  if (notFound) {
    return (
      <div className="page-content">
        <div className="card denied-card"><BookOpen size={44} /><h2>Pack not found</h2><p className="muted">That lesson pack does not exist. Choose one from the pack room.</p><Link to="/packs" className="btn btn-primary"><ArrowLeft size={15} /> Back to packs</Link></div>
      </div>
    );
  }
  if (error) return <div className="page-content"><ErrorBox onRetry={() => void load()}>{error}</ErrorBox></div>;
  if (!pack) return null;

  const next = pack.nextLesson;
  const nextTo = next && !next.locked ? `/learn/${next.id}` : null;
  const checkedCount = checks.filter(Boolean).length;

  return (
    <div className="page-content pack-detail-page" style={{ ['--pack-color' as any]: tone.color }}>
      <div className="row between wrap gap-8">
        <Link to="/packs" className="link-btn"><ArrowLeft size={14} /> All learning packs</Link>
        <span className="tiny muted">Progress syncs with the Teach Map and Achievements</span>
      </div>

      <section className="pack-hero card">
        <div className="pack-hero-glow" style={{ background: tone.grad }} />
        <div className="pack-hero-main">
          <div className="row gap-12 wrap">
            <span className="pack-hero-ico" style={{ background: tone.soft, color: tone.color, borderColor: `${tone.color}55` }}><Icon size={38} /></span>
            <div className="grow min0">
              <div className="row gap-6 wrap"><Badge tone="purple">{pack.level.toUpperCase()}</Badge><Badge tone="gray">{pack.total} LESSONS</Badge><Badge tone="gray">{pack.modules.length} MODULES</Badge><Badge tone="gray">≈ {pack.hours} HOURS</Badge></div>
              <h1 className="pack-hero-title">{pack.title}</h1>
              <p className="pack-hero-tag">{pack.tagline}</p>
            </div>
            <div className="pack-hero-ring"><ScoreRing score={pack.percent} size={108} label="Mastered" /></div>
          </div>
          <p className="muted small pack-hero-desc">{pack.description}</p>
          <div className="pack-hero-progress">
            <div className="row between"><span className="small"><strong>{pack.mastered}</strong> of {pack.total} mastered{pack.learning ? ` · ${pack.learning} in progress` : ''}</span><span className="tiny muted">{pack.percent}% complete</span></div>
            <ProgressBar value={pack.percent} tone={pack.percent >= 100 ? 'green' : 'blue'} height={9} />
          </div>
          <div className="row gap-8 wrap">
            {nextTo ? (
              <Link to={nextTo} className="btn btn-primary"><PlayCircle size={16} /> {pack.isComplete ? 'Review lesson 01' : pack.started ? `Continue · lesson ${String(next!.packIndex).padStart(2, '0')}` : 'Start lesson 01'} <ArrowRight size={15} /></Link>
            ) : next ? (
              <Link to="/teachmap" state={{ focusLesson: next.id }} className="btn btn-primary"><Lock size={15} /> Master the prerequisite to unlock lesson {String(next.packIndex).padStart(2, '0')}</Link>
            ) : null}
            <Link to={`/learn/${pack.lessons[0]?.id || ''}`} className="btn btn-ghost"><BookOpen size={15} /> Open first lesson</Link>
            {pack.id === 'powerscaler' && <Link to="/powerscaling" className="btn btn-ghost"><Zap size={15} /> Open Scaling Lab</Link>}
            <Link to="/teachmap" className="btn btn-ghost"><MapIcon size={15} /> Teach Map</Link>
          </div>
          {next && !next.locked && <div className="tiny muted">Next up: <strong>{next.title}</strong></div>}
        </div>
      </section>

      <div className="pack-detail-grid">
        <div className="pack-detail-main">
          <div className="section-head">
            <div><div className="eyebrow">Step by step</div><h2>Pack modules</h2></div>
            <span className="tiny muted">{pack.total} lessons · {pack.modules.length} modules</span>
          </div>
          {pack.modules.map((m) => (
            <section key={m.id} className="card pack-module">
              <div className="pack-module-head">
                <span className="pack-module-num" style={{ background: tone.soft, color: tone.color }}>{String(m.index).padStart(2, '0')}</span>
                <div className="grow min0">
                  <div className="tiny muted">MODULE {m.index} · {m.total} LESSONS</div>
                  <h3>{m.title}</h3>
                  <p className="small muted">{m.blurb}</p>
                </div>
                <div className="pack-module-progress"><strong>{m.mastered}/{m.total}</strong><span className="tiny muted">mastered</span><ProgressBar value={m.percent} tone={m.percent >= 100 ? 'green' : 'blue'} height={5} /></div>
              </div>
              {m.skills?.length > 0 && <div className="concept-tags">{m.skills.map((s) => <span key={s} className="tag">{s}</span>)}</div>}
              <div className="pack-lesson-list">
                {m.lessons.map((l) => <LessonRow key={l.id} lesson={l} />)}
              </div>
            </section>
          ))}

          <PackChallenge packId={pack.id} color={tone.color} soft={tone.soft} />

          {pack.terms && pack.terms.length > 0 && (
            <section className="card pack-flash">
              <div className="card-head"><div><div className="eyebrow"><Lightbulb size={12} /> Glossary flashcards</div><h2>Key terms in this pack</h2></div><span className="tiny muted">{pack.terms.length} terms · tap a card to flip</span></div>
              <FlashcardDeck terms={pack.terms} color={tone.color} soft={tone.soft} packId={pack.id} />
            </section>
          )}

          <section className="card pack-plan">
            <div className="card-head"><div><div className="eyebrow">Self-paced schedule</div><h2>Study plan</h2></div><button className="btn btn-ghost btn-sm" onClick={() => void copyPlan()}><Copy size={14} /> Copy plan</button></div>
            <div className="plan-timeline">
              {pack.plan.map((s) => (
                <div key={s.index} className="plan-stage">
                  <div className="plan-dot" style={{ background: tone.soft, color: tone.color, borderColor: `${tone.color}66` }}>{s.index}</div>
                  <div className="grow min0">
                    <div className="row gap-8 wrap"><span className="pack-flag small"><Clock size={11} /> {s.stage}</span><strong>{s.title}</strong></div>
                    <div className="small muted mt-4"><strong>Focus:</strong> {s.focus}</div>
                    <div className="small muted"><strong>Task:</strong> {s.task}</div>
                    {s.lessons.length > 0 && (
                      <div className="plan-lesson-chips">
                        {s.lessons.map((l) => l.locked
                          ? <Link key={l.id} to="/teachmap" state={{ focusLesson: l.id }} className="chip" title="View on the Teach Map"><Lock size={11} /> {String(l.packIndex).padStart(2, '0')} · {l.title}</Link>
                          : <Link key={l.id} to={`/learn/${l.id}`} className="chip">{String(l.packIndex).padStart(2, '0')} · {l.title}</Link>)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="pack-detail-side">
          {pack.drills && pack.drills.length > 0 && (
            <section className="card pack-drills">
              <div className="card-head"><div><div className="eyebrow"><PenLine size={12} /> Practice drills</div><h3>Try it in one minute</h3></div></div>
              <div className="drill-list">{pack.drills.map((d) => <div key={d.title} className="drill-item"><strong className="small">{d.title}</strong><p className="tiny muted">{d.prompt}</p></div>)}</div>
            </section>
          )}

          {pack.thinkers && pack.thinkers.length > 0 && (
            <section className="card pack-thinkers">
              <div className="card-head"><div><div className="eyebrow">Thinkers</div><h3>Who shaped these ideas</h3></div></div>
              <div className="thinker-list">{pack.thinkers.map((t) => <div key={t.name} className="thinker-item"><span className="thinker-dot" style={{ background: tone.soft, color: tone.color }}>{t.name.charAt(0)}</span><div><strong className="small">{t.name}</strong><div className="tiny muted">{t.idea}</div></div></div>)}</div>
            </section>
          )}

          <section className="card">
            <div className="card-head"><div><div className="eyebrow">Goals</div><h3>What you will be able to do</h3></div></div>
            <ul className="pack-outcomes">
              {pack.outcomes.map((o) => <li key={o}><CheckCircle2 size={15} /> <span>{o}</span></li>)}
            </ul>
          </section>

          <section className="card">
            <div className="card-head"><div><div className="eyebrow">Field kit</div><h3>Mastery checklist</h3></div><span className="tiny muted">{checkedCount}/{pack.checklist.length}</span></div>
            <ProgressBar value={pack.checklist.length ? (checkedCount / pack.checklist.length) * 100 : 0} tone={checkedCount === pack.checklist.length && pack.checklist.length > 0 ? 'green' : 'gold'} height={6} />
            <div className="pack-checklist">
              {pack.checklist.map((c, i) => (
                <button key={c} type="button" className={cx('pack-check-item', checks[i] && 'done')} onClick={() => toggleCheck(i)} aria-pressed={Boolean(checks[i])}>
                  {checks[i] ? <CheckCircle2 size={18} /> : <Circle size={18} />}
                  <span>{c}</span>
                </button>
              ))}
            </div>
            <div className="row between mt-8">
              <span className="tiny muted">Saved in this browser only.</span>
              {checkedCount > 0 && <button className="link-btn" onClick={resetChecks}><RotateCcw size={12} /> Reset</button>}
            </div>
          </section>

          {pack.tools.length > 0 && (
            <section className="card">
              <div className="card-head"><div><div className="eyebrow">Toolbox</div><h3>Use alongside the lessons</h3></div></div>
              <div className="pack-tools">
                {pack.tools.map((t) => (
                  <Link key={t.to + t.label} to={t.to} className="pack-tool">
                    <span className="pack-tool-ico" style={{ background: tone.soft, color: tone.color }}><Zap size={16} /></span>
                    <span className="grow min0"><strong>{t.label}</strong><span className="tiny muted">{t.note}</span></span>
                    <ArrowRight size={14} />
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="card pack-side-cta">
            <div className="eyebrow"><Sparkles size={12} /> Study tip</div>
            <p className="small muted">Do not rush the checks. A lesson counts as mastered only when the quiz, teach-back, and application are all passed. Master one lesson, then move to the next.</p>
            <Link to="/packs" className="btn btn-ghost btn-sm btn-block"><Layers size={14} /> Browse other packs</Link>
            <Link to="/achievements" className="btn btn-ghost btn-sm btn-block"><GraduationCap size={14} /> Pack achievements</Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

interface ChallengeQ { key: string; lessonTitle: string; category: string; question: string; options: string[] }

function PackChallenge({ packId, color, soft }: { packId: string; color: string; soft: string }) {
  const [phase, setPhase] = useState<'idle' | 'loading' | 'quiz' | 'done'>('idle');
  const [questions, setQuestions] = useState<ChallengeQ[]>([]);
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState<{ correct: boolean; correctChoice: number; explain: string } | null>(null);
  const [score, setScore] = useState(0);
  const [error, setError] = useState('');
  const letters = ['A', 'B', 'C', 'D'];
  const q = questions[idx] || null;

  const start = async () => {
    setPhase('loading'); setError(''); setScore(0); setIdx(0); setSelected(null); setFeedback(null);
    try {
      const d = await get<{ questions: ChallengeQ[] }>(`/api/packs/${packId}/challenge`);
      setQuestions(d.questions || []);
      setPhase('quiz');
    } catch (e: any) {
      setError(e.message || 'Could not load the pack challenge.'); setPhase('idle');
    }
  };
  const check = async () => {
    if (!q || selected === null || checking || feedback) return;
    setChecking(true);
    try {
      const r = await post<{ correct: boolean; correctChoice: number; explain: string }>(`/api/packs/${packId}/challenge/check`, { key: q.key, choice: selected });
      setFeedback(r);
      if (r.correct) setScore((s) => s + 1);
    } catch (e: any) { setError(e.message || 'Could not check that answer.'); }
    finally { setChecking(false); }
  };
  const next = () => {
    if (idx >= questions.length - 1) { setPhase('done'); return; }
    setIdx((i) => i + 1); setSelected(null); setFeedback(null);
  };

  return (
    <section className="card pack-challenge">
      <div className="card-head">
        <div><div className="eyebrow"><Gauge size={12} /> Pack Challenge</div><h2>Quiz yourself on this pack</h2></div>
        {phase === 'idle' && <button type="button" className="btn btn-primary btn-sm" onClick={() => void start()}><Gauge size={14} /> Start challenge</button>}
      </div>
      {phase === 'idle' && (
        <p className="small muted">Up to 10 questions pulled from the lessons in this pack. New questions each time, with instant feedback and a short explanation.</p>
      )}
      {error && <div className="tiny accent-red">{error}</div>}
      {phase === 'loading' && <div className="small muted">Picking questions…</div>}
      {phase === 'quiz' && q && (
        <div className="pack-challenge-body">
          <div className="row between wrap gap-8">
            <span className="tiny muted">Question {idx + 1} of {questions.length} · {q.lessonTitle}</span>
            <span className="tiny" style={{ color }}>Score {score}/{idx + (feedback ? 1 : 0)}</span>
          </div>
          <div className="pack-challenge-bar"><span style={{ width: `${((idx + (feedback ? 1 : 0)) / questions.length) * 100}%`, background: color }} /></div>
          <h3 className="pack-challenge-q">{q.question}</h3>
          <div className="pack-challenge-opts">
            {q.options.map((opt, oi) => {
              let cls = '';
              if (feedback) { if (oi === feedback.correctChoice) cls = 'right'; else if (oi === selected) cls = 'wrong'; }
              else if (selected === oi) cls = 'picked';
              return (
                <button key={oi} type="button" className={cx('pack-challenge-opt', cls)} style={selected === oi && !feedback ? { borderColor: color, background: soft } : undefined}
                  onClick={() => { if (!feedback) setSelected(oi); }} disabled={Boolean(feedback) || checking}>
                  <span className="pack-challenge-letter">{letters[oi]}</span><span>{opt}</span>
                </button>
              );
            })}
          </div>
          {feedback && (
            <div className={cx('pack-challenge-feedback', feedback.correct ? 'right' : 'wrong')}>
              <strong className="row gap-6">{feedback.correct ? <CheckCircle2 size={15} /> : <XCircle size={15} />}{feedback.correct ? 'Correct!' : `Not quite. The answer is ${letters[feedback.correctChoice]}.`}</strong>
              {feedback.explain && <div className="small muted mt-4">{feedback.explain}</div>}
            </div>
          )}
          <div className="row gap-8 mt-8">
            {!feedback ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => void check()} disabled={selected === null || checking}><CheckCircle2 size={14} /> Check answer</button>
            ) : (
              <button type="button" className="btn btn-primary btn-sm" onClick={next}>{idx >= questions.length - 1 ? 'See my score' : 'Next question'} <ArrowRight size={14} /></button>
            )}
            <button type="button" className="link-btn" onClick={() => setPhase('idle')}>Stop</button>
          </div>
        </div>
      )}
      {phase === 'done' && (
        <div className="pack-challenge-done">
          <div className="pack-challenge-score" style={{ color }}>{score}/{questions.length}</div>
          <strong>{score === questions.length ? 'Perfect round!' : score >= questions.length * 0.7 ? 'Strong work.' : 'Keep practicing.'}</strong>
          <span className="small muted">You answered {Math.round((score / Math.max(1, questions.length)) * 100)}% of the pack questions correctly.</span>
          <div className="row gap-8 wrap">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void start()}><RotateCcw size={14} /> New challenge</button>
            <Link to="/skill-quiz" className="btn btn-ghost btn-sm"><Gauge size={14} /> Full Skill Quiz</Link>
          </div>
        </div>
      )}
    </section>
  );
}

function FlashcardDeck({ terms, color, soft, packId }: { terms: PackTerm[]; color: string; soft: string; packId: string }) {
  const [order, setOrder] = useState<number[]>(() => terms.map((_, i) => i));
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem(`louie_flash_${packId}`) || '{}'); } catch { return {}; }
  });
  useEffect(() => { setOrder(terms.map((_, i) => i)); setPos(0); setFlipped(false); }, [packId, terms.length]);
  const total = terms.length;
  const done = pos >= total;
  const card = done ? null : terms[order[pos]];
  const knownCount = terms.filter((t) => known[t.term]).length;
  const mark = (got: boolean) => {
    if (!card) return;
    const next = { ...known };
    if (got) next[card.term] = true; else delete next[card.term];
    setKnown(next);
    try { localStorage.setItem(`louie_flash_${packId}`, JSON.stringify(next)); } catch { /* ignore */ }
    setFlipped(false);
    setPos((p) => p + 1);
  };
  const shuffle = () => {
    const next = order.slice();
    for (let i = next.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [next[i], next[j]] = [next[j], next[i]]; }
    setOrder(next); setPos(0); setFlipped(false);
  };
  return (
    <div className="flash-wrap">
      <div className="flash-top">
        <div className="row gap-8"><span className="tiny muted">{done ? 'Round complete' : `Card ${pos + 1} of ${total}`}</span>{knownCount > 0 && <span className="flash-known"><CheckCircle2 size={12} /> {knownCount} known</span>}</div>
        <div className="flash-bar"><span style={{ width: `${total ? (pos / total) * 100 : 0}%`, background: color }} /></div>
        <button type="button" className="link-btn" onClick={shuffle}><Shuffle size={12} /> Shuffle</button>
      </div>
      {done ? (
        <div className="flash-done">
          <CheckCircle2 size={30} style={{ color }} />
          <strong>You reviewed all {total} terms.</strong>
          <span className="small muted">{knownCount} marked as known. Shuffle the deck for another round.</span>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => { setPos(0); setFlipped(false); }}><RotateCcw size={13} /> Review again</button>
        </div>
      ) : card && (
        <>
          <button type="button" className={cx('flash-card', flipped && 'flipped')} onClick={() => setFlipped((f) => !f)} aria-label={flipped ? 'Show term' : 'Show definition'} style={{ ['--flash-color' as any]: color, ['--flash-soft' as any]: soft }}>
            <span className="flash-side-label">{flipped ? 'DEFINITION' : 'TERM'}</span>
            {flipped ? <span className="flash-plain">{card.plain}</span> : <><span className="flash-term">{card.term}</span><span className="flash-hint">Tap to flip</span></>}
          </button>
          <div className="flash-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => mark(false)}><RotateCcw size={13} /> Review again</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFlipped((f) => !f)}>{flipped ? 'Show term' : 'Flip card'}</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => mark(true)}><CheckCircle2 size={13} /> Got it</button>
          </div>
        </>
      )}
    </div>
  );
}

function LessonRow({ lesson }: { lesson: PackLesson }) {
  const st = statusOf(lesson);
  const mastered = st === 'mastered';
  const learning = st === 'learning';
  return (
    <div className={cx('pack-lesson', mastered && 'mastered', learning && 'learning', lesson.locked && 'locked')}>
      <span className="pack-lesson-idx">{String(lesson.packIndex).padStart(2, '0')}</span>
      <span className={cx('pack-lesson-state', mastered && 'ok', learning && 'now', lesson.locked && 'lock')}>
        {mastered ? <CheckCircle2 size={18} /> : lesson.locked ? <Lock size={16} /> : learning ? <Target size={17} /> : <Circle size={17} />}
      </span>
      <div className="grow min0">
        <div className="pack-lesson-title">{lesson.title}</div>
        <div className="tiny muted pack-lesson-meta">
          <Badge tone={diffTone(lesson.difficulty)}>{lesson.difficulty}</Badge>
          {lesson.stepsCount ? <span>{lesson.stepsCount} steps</span> : null}
          <span>≈ {lesson.duration || 10} min</span>
          {mastered ? <span className="accent-green">Skill Mastered</span> : learning ? <span className="accent-blue">Still Learning</span> : lesson.locked ? <span>Locked — master the previous lesson</span> : <span>Not started</span>}
        </div>
      </div>
      {lesson.locked ? (
        <Link to="/teachmap" state={{ focusLesson: lesson.id }} className="btn btn-ghost btn-sm"><MapIcon size={14} /> View on map</Link>
      ) : (
        <Link to={`/learn/${lesson.id}`} className={cx('btn btn-sm', mastered || learning ? 'btn-ghost' : 'btn-primary')}>{mastered ? 'Review' : learning ? 'Continue' : 'Open'} <ArrowRight size={13} /></Link>
      )}
    </div>
  );
}
