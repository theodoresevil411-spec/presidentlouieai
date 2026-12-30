import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, Layers, Lightbulb, RotateCcw, Search, Shuffle, X } from 'lucide-react';
import { get, cx } from '../lib/api';
import { ErrorBox, Loading, PageHeader, ProgressBar } from '../components/UI';

type Term = { term: string; plain: string };
type LessonLite = { id: string; title: string; branch: string; branchColor?: string; status?: string; glossary?: Term[] };
type ReviewCard = { key: string; term: string; plain: string; branch: string; color: string; lessonId: string; lessonTitle: string };

const KNOWN_KEY = 'louie_review_known_v1';

function readKnown(): Record<string, boolean> {
  try {
    const raw = JSON.parse(localStorage.getItem(KNOWN_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch { return {}; }
}

function shuffled<T>(list: T[]): T[] {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function ReviewPage() {
  const [cards, setCards] = useState<ReviewCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [branch, setBranch] = useState('All');
  const [query, setQuery] = useState('');
  const [known, setKnown] = useState<Record<string, boolean>>(readKnown);
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [round, setRound] = useState(0);
  const [hideKnown, setHideKnown] = useState(false);

  const load = async () => {
    setLoading(true); setError('');
    try {
      const d = await get<{ lessons: LessonLite[] }>('/api/lessons');
      const list: ReviewCard[] = [];
      for (const l of d.lessons || []) {
        if (l.status && l.status !== 'published') continue;
        for (const g of l.glossary || []) {
          if (!g?.term || !g?.plain) continue;
          list.push({
            key: `${l.id}:${g.term.toLowerCase()}`,
            term: g.term, plain: g.plain, branch: l.branch || 'General',
            color: l.branchColor || '#4d8dff', lessonId: l.id, lessonTitle: l.title || l.id,
          });
        }
      }
      setCards(list);
    } catch (e: any) { setError(e.message || 'Could not load the review deck.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const branches = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of cards) counts.set(c.branch, (counts.get(c.branch) || 0) + 1);
    return [{ name: 'All', count: cards.length }, ...[...counts.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([name, count]) => ({ name, count }))];
  }, [cards]);

  // `known` is read only when a new round starts (round changes), so marking a
  // card during an unknown-only round does not shuffle the deck under your feet.
  const deck = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = cards.filter((c) => (branch === 'All' || c.branch === branch)
      && (!hideKnown || !known[c.key])
      && (!q || `${c.term} ${c.plain} ${c.branch} ${c.lessonTitle}`.toLowerCase().includes(q)));
    return shuffled(filtered);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, branch, query, round, hideKnown]);

  const totalKnown = useMemo(() => cards.filter((c) => known[c.key]).length, [cards, known]);
  const deckKnown = useMemo(() => deck.filter((c) => known[c.key]).length, [deck, known]);
  const done = pos >= deck.length;
  const card = done ? null : deck[pos];

  const changeBranch = (next: string) => { setBranch(next); setPos(0); setFlipped(false); };
  const changeQuery = (next: string) => { setQuery(next); setPos(0); setFlipped(false); };
  const shuffle = () => { setRound((r) => r + 1); setPos(0); setFlipped(false); };
  const restart = () => { setPos(0); setFlipped(false); };
  const toggleHideKnown = () => { setHideKnown((v) => !v); setRound((r) => r + 1); setPos(0); setFlipped(false); };

  const mark = (got: boolean) => {
    if (!card) return;
    const next = { ...known };
    if (got) next[card.key] = true; else delete next[card.key];
    setKnown(next);
    try { localStorage.setItem(KNOWN_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    setFlipped(false);
    setPos((p) => p + 1);
  };
  const clearKnown = () => {
    setKnown({});
    setRound((r) => r + 1);
    setPos(0);
    setFlipped(false);
    try { localStorage.removeItem(KNOWN_KEY); } catch { /* ignore */ }
  };

  if (loading) return <div className="page-content"><Loading label="Collecting every key term…" /></div>;
  if (error) return <div className="page-content"><ErrorBox onRetry={() => void load()}>{error}</ErrorBox></div>;

  return (
    <div className="page-content review-page">
      <PageHeader
        eyebrow="Study Deck"
        title="Review Hub"
        subtitle="Every glossary term from every lesson in one deck. Filter by subject, flip the card, and mark what you know. Turn on Unknown only to drill your gaps. Your marks stay on this device."
        actions={<>
          <Link to="/learn" className="btn btn-ghost"><BookOpen size={15} /> Lessons</Link>
          <Link to="/rapid-fire" className="btn btn-ghost"><Layers size={15} /> Rapid Fire</Link>
        </>}
      />

      <div className="review-stats card">
        <div className="review-stat"><strong>{cards.length}</strong><span>key terms</span></div>
        <div className="review-stat"><strong className="green">{totalKnown}</strong><span>marked known</span></div>
        <div className="review-stat"><strong className="blue">{branches.length - 1}</strong><span>subjects</span></div>
        <div className="grow review-progress"><div className="row between"><span className="tiny muted">Overall memory progress</span><strong className="small">{cards.length ? Math.round((totalKnown / cards.length) * 100) : 0}%</strong></div><ProgressBar value={cards.length ? (totalKnown / cards.length) * 100 : 0} tone="green" /></div>
      </div>

      <div className="review-toolbar card">
        <div className="search-box"><Search size={16} /><input className="input" placeholder="Search terms, definitions, lessons…" value={query} onChange={(e) => changeQuery(e.target.value)} />{query && <button className="icon-btn" onClick={() => changeQuery('')} aria-label="Clear search"><X size={14} /></button>}</div>
        <div className="branch-pills review-branches">
          {branches.map((b) => <button key={b.name} className={cx('chip', branch === b.name && 'active')} onClick={() => changeBranch(b.name)}>{b.name}<span className="chip-count">{b.count}</span></button>)}
        </div>
        <div className="row between gap-8 wrap review-mode-row">
          <button type="button" className={cx('chip review-unknown-chip', hideKnown && 'active')} onClick={toggleHideKnown} aria-pressed={hideKnown}>
            <CheckCircle2 size={12} /> Unknown only<span className="chip-count">{cards.filter((c) => !known[c.key]).length}</span>
          </button>
          <span className="tiny muted">{hideKnown ? 'Known cards are hidden. A new round refreshes after you mark cards.' : 'Mark cards as known, then switch to Unknown only for a shorter drill.'}</span>
        </div>
      </div>

      {deck.length === 0 ? (
        <div className="card review-empty">
          <Lightbulb size={34} />
          <h3>{hideKnown && cards.some((c) => !known[c.key]) ? 'No unknown cards match those filters' : (hideKnown ? 'You marked every card as known' : 'No terms match those filters')}</h3>
          <p className="muted small">{hideKnown ? 'Turn off Unknown only to review everything again, or pick another subject.' : 'Clear the search or choose another subject.'}</p>
          <button className="btn btn-primary btn-sm" onClick={() => { changeQuery(''); changeBranch('All'); setHideKnown(false); setRound((r) => r + 1); }}>Show all terms</button>
        </div>
      ) : (
        <section className="card review-deck">
          <div className="flash-wrap">
            <div className="flash-top">
              <div className="row gap-8"><span className="tiny muted">{done ? 'Round complete' : `Card ${pos + 1} of ${deck.length}`}</span>{deckKnown > 0 && <span className="flash-known"><CheckCircle2 size={12} /> {deckKnown} known in this deck</span>}</div>
              <div className="flash-bar"><span style={{ width: `${(pos / Math.max(1, deck.length)) * 100}%`, background: card?.color || '#4d8dff' }} /></div>
              <button type="button" className="link-btn" onClick={shuffle}><Shuffle size={12} /> Shuffle</button>
              {totalKnown > 0 && <button type="button" className="link-btn" onClick={clearKnown} title="Clear all known marks"><RotateCcw size={12} /> Reset marks</button>}
            </div>

            {done ? (
              <div className="flash-done review-done">
                <CheckCircle2 size={34} style={{ color: '#42d392' }} />
                <strong>You reviewed all {deck.length} cards in this round.</strong>
                <span className="small muted">{deckKnown} marked as known. Shuffle for a fresh order, or narrow the deck by subject.</span>
                <div className="row gap-8 wrap center-row">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => { restart(); shuffle(); }}><Shuffle size={13} /> Shuffle and review again</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={restart}><RotateCcw size={13} /> Same order again</button>
                  {totalKnown > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { clearKnown(); restart(); }}>Clear known marks</button>}
                </div>
              </div>
            ) : card && (
              <>
                <button
                  type="button"
                  className={cx('flash-card review-card', flipped && 'flipped')}
                  onClick={() => setFlipped((f) => !f)}
                  aria-label={flipped ? 'Show term' : 'Show definition'}
                  style={{ ['--flash-color' as any]: card.color, ['--flash-soft' as any]: `${card.color}22` }}
                >
                  <span className="flash-side-label">{flipped ? 'DEFINITION' : card.branch.toUpperCase()}</span>
                  {flipped ? (
                    <>
                      <span className="flash-plain">{card.plain}</span>
                      <span className="flash-hint">{card.lessonTitle}</span>
                    </>
                  ) : (
                    <>
                      <span className="flash-term">{card.term}</span>
                      <span className="flash-hint">Tap to flip</span>
                    </>
                  )}
                </button>
                <div className="flash-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => mark(false)}><RotateCcw size={13} /> Review again</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFlipped((f) => !f)}>{flipped ? 'Show term' : 'Flip card'}</button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => mark(true)}><CheckCircle2 size={13} /> Got it</button>
                </div>
                {flipped && <div className="review-lesson-link"><Link to={`/learn/${card.lessonId}`} className="link-btn">Open lesson: {card.lessonTitle} <ArrowRight size={12} /></Link></div>}
              </>
            )}
          </div>
        </section>
      )}

      <div className="card review-tip">
        <Lightbulb size={16} />
        <p className="small muted">Use <strong>Review again</strong> when you needed to think hard, and <strong>Got it</strong> only when you recalled the definition before flipping. Revisit a subject until the known count stops growing, then return tomorrow.</p>
      </div>
    </div>
  );
}
