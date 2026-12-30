import { CSSProperties, FormEvent, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Award, CheckCircle2, Circle, Compass, Lightbulb, RotateCcw, Search, Shuffle, Sparkles, Trophy, X,
} from 'lucide-react';
import { get, post, cx } from '../lib/api';
import { Badge, ErrorBox, Loading, Modal, PageHeader, ProgressBar, Spinner } from '../components/UI';

type BigCategory = { id: string; name: string; color: string; blurb: string };
type BigItem = {
  id: string; number: number; category: string; title: string; gist: string; example: string;
  tryIt: string; to: string; linkLabel: string;
};
type QuizQuestion = { token: string; gist: string; category: string; categoryName: string; options: string[] };
type QuizResult = {
  correct: boolean; answer: string; gist: string; example: string; tryIt: string; item: BigItem;
};
type Best = { score: number; total: number };

const EXPLORED_KEY = 'louie_big100_explored_v1';
const BEST_KEY = 'louie_big100_best_v1';

function readExplored(): Record<string, boolean> {
  try {
    const raw = JSON.parse(localStorage.getItem(EXPLORED_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch { return {}; }
}

function readBest(): Best {
  try {
    const raw = JSON.parse(localStorage.getItem(BEST_KEY) || 'null');
    if (raw && Number.isFinite(raw.score) && Number.isFinite(raw.total)) return { score: Number(raw.score), total: Number(raw.total) };
  } catch { /* ignore */ }
  return { score: 0, total: 0 };
}

export function Big100Page() {
  const [items, setItems] = useState<BigItem[]>([]);
  const [categories, setCategories] = useState<BigCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'browse' | 'quiz'>('browse');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [explored, setExplored] = useState<Record<string, boolean>>(readExplored);
  const [selected, setSelected] = useState<BigItem | null>(null);
  const [dailyId, setDailyId] = useState('');
  const [best, setBest] = useState<Best>(readBest);

  const [quizCategory, setQuizCategory] = useState('all');
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizAnswered, setQuizAnswered] = useState(0);
  const [quizChoice, setQuizChoice] = useState<string | null>(null);
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState('');
  const [quizDone, setQuizDone] = useState(false);

  const load = async () => {
    setLoading(true); setError('');
    try {
      const d = await get<{ total: number; categories: BigCategory[]; items: BigItem[] }>('/api/big100');
      setItems(d.items || []);
      setCategories(d.categories || []);
    } catch (e: any) { setError(e.message || 'Could not load the Big 100.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  useEffect(() => {
    if (!items.length) return;
    const day = Math.floor(Date.now() / 86_400_000);
    setDailyId(items[day % items.length].id);
  }, [items]);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const exploredCount = useMemo(() => items.filter((i) => explored[i.id]).length, [items, explored]);
  const dailyItem = useMemo(() => items.find((i) => i.id === dailyId) || null, [items, dailyId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((i) => (category === 'all' || i.category === category)
      && (!q || `${i.title} ${i.gist} ${i.example} ${i.category} #${i.number}`.toLowerCase().includes(q)));
  }, [items, category, query]);

  const saveExplored = (next: Record<string, boolean>) => {
    setExplored(next);
    try { localStorage.setItem(EXPLORED_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };
  const markExplored = (id: string) => {
    if (explored[id]) return;
    saveExplored({ ...explored, [id]: true });
  };
  const toggleExplored = (id: string) => {
    const next = { ...explored };
    if (next[id]) delete next[id]; else next[id] = true;
    saveExplored(next);
  };
  const resetExplored = () => {
    saveExplored({});
    try { localStorage.removeItem(EXPLORED_KEY); } catch { /* ignore */ }
  };
  const openItem = (item: BigItem) => {
    markExplored(item.id);
    setSelected(item);
  };
  const pickRandom = () => {
    if (!items.length) return;
    const pool = items.filter((i) => i.id !== selected?.id);
    const choice = pool[Math.floor(Math.random() * pool.length)] || items[0];
    openItem(choice);
  };

  const startQuiz = async (cat = quizCategory) => {
    setQuizLoading(true); setQuizError(''); setQuizQuestions([]); setQuizIndex(0); setQuizScore(0);
    setQuizAnswered(0); setQuizChoice(null); setQuizResult(null); setQuizDone(false);
    try {
      const d = await get<{ total: number; questions: QuizQuestion[] }>(`/api/big100/quiz?count=8&category=${encodeURIComponent(cat)}`);
      if (!d.questions?.length) throw new Error('No quiz questions came back.');
      setQuizQuestions(d.questions);
    } catch (e: any) {
      setQuizError(e.message || 'Could not start the Big 100 quiz.');
    } finally { setQuizLoading(false); }
  };

  const answerQuiz = async (option: string) => {
    if (quizResult || quizChoice) return;
    const q = quizQuestions[quizIndex];
    if (!q) return;
    setQuizChoice(option);
    try {
      const res = await post<QuizResult>('/api/big100/check', { token: q.token, selected: option });
      setQuizResult(res);
      setQuizAnswered((n) => n + 1);
      if (res.correct) setQuizScore((n) => n + 1);
    } catch (e: any) {
      setQuizChoice(null);
      setQuizError(e.message || 'Could not check that answer.');
    }
  };

  const nextQuiz = () => {
    if (quizIndex + 1 >= quizQuestions.length) {
      const total = quizQuestions.length;
      setQuizDone(true);
      setBest((prev) => {
        const next = quizScore > prev.score || (quizScore === prev.score && total > prev.total) ? { score: quizScore, total } : prev;
        try { localStorage.setItem(BEST_KEY, JSON.stringify(next)); } catch { /* ignore */ }
        return next;
      });
      return;
    }
    setQuizIndex((n) => n + 1);
    setQuizChoice(null);
    setQuizResult(null);
  };

  const submitSearch = (e: FormEvent) => e.preventDefault();

  if (loading) return <div className="page-content"><Loading label="Stacking all 100 ideas…" /></div>;
  if (error) return <div className="page-content"><ErrorBox onRetry={() => void load()}>{error}</ErrorBox></div>;

  const currentQuestion = quizQuestions[quizIndex] || null;
  const progressPct = items.length ? Math.round((exploredCount / items.length) * 100) : 0;

  return (
    <div className="page-content big100-page">
      <PageHeader
        eyebrow="100 Cool Things"
        title="The Big 100"
        subtitle="One hundred ideas, moves, and habits that make you a sharper debater. Open a card to see an example and a quick way to try it. Mark the ones you explore and test yourself with a quiz."
        actions={<>
          <Link to="/logic-lab" className="btn btn-ghost"><Compass size={15} /> Logic Lab</Link>
          <Link to="/review" className="btn btn-ghost"><Lightbulb size={15} /> Review Hub</Link>
        </>}
      />

      <div className="b100-stats card">
        <div className="b100-stat"><strong>100</strong><span>cool things</span></div>
        <div className="b100-stat"><strong className="green">{exploredCount}</strong><span>explored</span></div>
        <div className="b100-stat"><strong className="blue">{categories.length}</strong><span>categories</span></div>
        <div className="b100-stat"><strong className="gold">{best.score}/{best.total || 8}</strong><span>quiz best</span></div>
        <div className="grow b100-progress">
          <div className="row between"><span className="tiny muted">Your exploration progress</span><strong className="small">{progressPct}%</strong></div>
          <ProgressBar value={progressPct} tone="green" />
          {exploredCount > 0 && <button type="button" className="link-btn mt-6" onClick={resetExplored}><RotateCcw size={12} /> Reset explored marks</button>}
        </div>
      </div>

      <div className="b100-mode-row row gap-8 wrap">
        <div className="segmented">
          <button type="button" className={cx('seg-item', mode === 'browse' && 'active')} onClick={() => setMode('browse')}>Browse all 100</button>
          <button type="button" className={cx('seg-item', mode === 'quiz' && 'active')} onClick={() => { setMode('quiz'); setQuizError(''); }}>Name that idea quiz</button>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={pickRandom}><Shuffle size={15} /> Random pick</button>
      </div>

      {mode === 'browse' && (
        <>
          {dailyItem && (
            <section className="b100-daily card">
              <div className="b100-daily-mark"><Sparkles size={24} /></div>
              <div className="grow min0">
                <div className="row gap-8 wrap">
                  <span className="pack-flag"><Sparkles size={12} /> TODAY'S PICK · #{String(dailyItem.number).padStart(3, '0')}</span>
                  <span className="b100-cat" style={{ color: categoryMap.get(dailyItem.category)?.color }}>{categoryMap.get(dailyItem.category)?.name}</span>
                </div>
                <h2>{dailyItem.title}</h2>
                <p className="small muted">{dailyItem.gist}</p>
                <div className="row gap-8 wrap mt-8">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => openItem(dailyItem)}>Open today's card <ArrowRight size={14} /></button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={pickRandom}><Shuffle size={14} /> Surprise me</button>
                </div>
              </div>
            </section>
          )}

          <div className="b100-toolbar card">
            <form className="search-box" onSubmit={submitSearch}>
              <Search size={16} />
              <input className="input" placeholder="Search all 100 ideas, examples, or numbers…" value={query} onChange={(e) => setQuery(e.target.value)} />
              {query && <button type="button" className="icon-btn" onClick={() => setQuery('')} aria-label="Clear search"><X size={14} /></button>}
            </form>
            <div className="branch-pills b100-cats">
              <button type="button" className={cx('chip', category === 'all' && 'active')} onClick={() => setCategory('all')}>All<span className="chip-count">{items.length}</span></button>
              {categories.map((c) => (
                <button key={c.id} type="button" className={cx('chip', category === c.id && 'active')} onClick={() => setCategory(c.id)}>
                  {c.name}<span className="chip-count">{items.filter((i) => i.category === c.id).length}</span>
                </button>
              ))}
            </div>
            {category !== 'all' && (
              <p className="tiny muted mt-8">{categoryMap.get(category)?.blurb} <button type="button" className="link-btn" onClick={() => setCategory('all')}>Show all categories</button></p>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="card b100-empty">
              <Compass size={34} />
              <h3>No cards match that search</h3>
              <p className="muted small">Try a shorter word, or clear the filters to see all 100 ideas.</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => { setQuery(''); setCategory('all'); }}>Show all 100</button>
            </div>
          ) : (
            <>
              <div className="row between gap-8 wrap b100-count-row">
                <span className="tiny muted">{filtered.length} of {items.length} cards shown</span>
                <span className="tiny muted"><CheckCircle2 size={12} /> Opened cards count as explored on this device.</span>
              </div>
              <div className="b100-grid">
                {filtered.map((item) => {
                  const cat = categoryMap.get(item.category);
                  const isExplored = Boolean(explored[item.id]);
                  return (
                    <button key={item.id} type="button" className={cx('b100-card', isExplored && 'explored')} onClick={() => openItem(item)} style={{ '--b100-color': cat?.color || '#4d8dff' } as CSSProperties}>
                      <div className="b100-card-top">
                        <span className="b100-num">#{String(item.number).padStart(3, '0')}</span>
                        <span className="b100-cat" style={{ color: cat?.color }}>{cat?.name || item.category}</span>
                        {isExplored ? <CheckCircle2 size={15} className="b100-check" /> : <Circle size={15} className="b100-dot" />}
                      </div>
                      <strong className="b100-title">{item.title}</strong>
                      <span className="b100-gist">{item.gist}</span>
                      <span className="b100-more">Open card <ArrowRight size={12} /></span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {mode === 'quiz' && (
        <section className="card b100-quiz">
          {quizError && <ErrorBox>{quizError}</ErrorBox>}
          {!quizQuestions.length && !quizLoading && !quizDone && (
            <div className="b100-quiz-intro">
              <div className="b100-quiz-badge"><Award size={30} /></div>
              <div className="eyebrow">Name that idea</div>
              <h2>Can you spot the idea from one clear line?</h2>
              <p className="muted small">You get eight prompts. For each one, pick the idea that matches. The server checks every answer and shows the example after you choose.</p>
              <div className="branch-pills b100-quiz-cats">
                <button type="button" className={cx('chip', quizCategory === 'all' && 'active')} onClick={() => setQuizCategory('all')}>All 100</button>
                {categories.map((c) => <button key={c.id} type="button" className={cx('chip', quizCategory === c.id && 'active')} onClick={() => setQuizCategory(c.id)}>{c.name}</button>)}
              </div>
              <button type="button" className="btn btn-primary" onClick={() => void startQuiz()}><Trophy size={16} /> Start 8-question quiz</button>
            </div>
          )}

          {quizLoading && <Loading label="Picking eight prompts…" />}

          {!quizLoading && !quizDone && currentQuestion && (
            <div className="b100-quiz-game">
              <div className="row between gap-8 wrap">
                <span className="tiny muted">Question {quizIndex + 1} of {quizQuestions.length}</span>
                <div className="row gap-8"><Badge tone="blue">{currentQuestion.categoryName}</Badge><Badge tone="gold">{quizScore} correct</Badge></div>
              </div>
              <ProgressBar value={((quizIndex + (quizResult ? 1 : 0)) / quizQuestions.length) * 100} tone="blue" height={6} />
              <p className="b100-quiz-gist">{currentQuestion.gist}</p>
              <div className="b100-quiz-options">
                {currentQuestion.options.map((opt) => {
                  const isPicked = quizChoice === opt;
                  const isAnswer = quizResult?.answer === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      className={cx('b100-option', quizResult && isAnswer && 'correct', quizResult && isPicked && !quizResult.correct && 'wrong', quizResult && !isAnswer && !isPicked && 'dim')}
                      onClick={() => void answerQuiz(opt)}
                      disabled={Boolean(quizResult) || Boolean(quizChoice)}
                    >
                      <span className="grow">{opt}</span>
                      {quizResult && isAnswer && <CheckCircle2 size={18} />}
                      {quizResult && isPicked && !quizResult.correct && <X size={18} />}
                    </button>
                  );
                })}
              </div>
              {quizResult && (
                <div className={cx('b100-quiz-result', quizResult.correct ? 'ok' : 'bad')}>
                  <strong>{quizResult.correct ? 'Correct!' : `Not quite. The answer is "${quizResult.answer}".`}</strong>
                  <p className="small">{quizResult.example}</p>
                  <p className="tiny muted">Try it: {quizResult.tryIt}</p>
                  <div className="row gap-8 wrap mt-8">
                    <button type="button" className="btn btn-primary btn-sm" onClick={nextQuiz}>
                      {quizIndex + 1 >= quizQuestions.length ? 'See my score' : 'Next question'} <ArrowRight size={14} />
                    </button>
                    <Link to={quizResult.item.to} className="btn btn-ghost btn-sm">{quizResult.item.linkLabel}</Link>
                  </div>
                </div>
              )}
            </div>
          )}

          {quizDone && (
            <div className="b100-quiz-done">
              <div className="b100-quiz-badge"><Trophy size={34} /></div>
              <div className="eyebrow">Quiz complete</div>
              <h2>{quizScore}/{quizQuestions.length} correct</h2>
              <p className="muted small">{quizScore === quizQuestions.length ? 'Perfect run. You know the Big 100 cold.' : quizScore >= Math.ceil(quizQuestions.length * 0.75) ? 'Strong run. Open the cards you missed and try again.' : 'Good start. Browse the cards, then come back for a stronger score.'}</p>
              <div className="row gap-8 wrap center-row">
                <button type="button" className="btn btn-primary" onClick={() => void startQuiz()}><RotateCcw size={15} /> Play again</button>
                <button type="button" className="btn btn-ghost" onClick={() => { setMode('browse'); setQuizQuestions([]); setQuizDone(false); }}>Back to browsing</button>
              </div>
            </div>
          )}
        </section>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? <span className="b100-modal-title">#{String(selected.number).padStart(3, '0')} · {selected.title}</span> : ''}
        footer={selected ? <>
          <button type="button" className="btn btn-ghost" onClick={() => toggleExplored(selected.id)}>
            {explored[selected.id] ? <><RotateCcw size={14} /> Mark unread</> : <><CheckCircle2 size={14} /> Mark explored</>}
          </button>
          <Link to={selected.to} className="btn btn-primary" onClick={() => setSelected(null)}>{selected.linkLabel} <ArrowRight size={14} /></Link>
        </> : undefined}
      >
        {selected && (
          <div className="b100-modal">
            <div className="row gap-8 wrap">
              <Badge tone="blue">{categoryMap.get(selected.category)?.name || selected.category}</Badge>
              {explored[selected.id] && <Badge tone="green">EXPLORED</Badge>}
            </div>
            <p className="b100-modal-gist">{selected.gist}</p>
            <div className="b100-modal-block"><div className="eyebrow">Example</div><p className="small">{selected.example}</p></div>
            <div className="b100-modal-block"><div className="eyebrow">Try it now</div><p className="small">{selected.tryIt}</p></div>
            <p className="tiny muted">{categoryMap.get(selected.category)?.blurb}</p>
          </div>
        )}
      </Modal>
    </div>
  );
}
