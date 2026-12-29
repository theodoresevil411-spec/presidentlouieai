import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, Clock, GraduationCap, Lock, Map as MapIcon, Search, Target, GitBranch, Layers, PlayCircle } from 'lucide-react';
import { get, cx, difficultyColor } from '../lib/api';
import { LessonSummary } from '../types';
import { Badge, EmptyState, ErrorBox, Loading, PageHeader, ProgressBar, Segmented, Tabs } from '../components/UI';

const STATUS_OPTIONS = [{ value: 'all', label: 'All' }, { value: 'not_started', label: 'Not Started' }, { value: 'learning', label: 'Still Learning' }, { value: 'mastered', label: 'Skill Mastered' }];

export function LearnPage() {
  const [data, setData] = useState<{ lessons: LessonSummary[]; stats: any } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [branch, setBranch] = useState('All');
  const [status, setStatus] = useState('all');
  const [view, setView] = useState<'catalog' | 'dependencies'>('catalog');

  const load = async () => {
    setLoading(true); setError('');
    try { setData(await get('/api/lessons')); } catch (e: any) { setError(e.message || 'Could not load lessons.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const lessons = data?.lessons || [];
  const branches = useMemo(() => ['All', ...Array.from(new Set(lessons.map((l) => l.branch)))], [lessons]);
  const published = lessons.filter((l) => l.status === 'published');
  const filtered = useMemo(() => lessons.filter((l) => {
    if (branch !== 'All' && l.branch !== branch) return false;
    if (status !== 'all' && l.progress.status !== status) return false;
    if (q.trim()) { const s = `${l.title} ${l.subtitle} ${l.description} ${(l.concepts || []).join(' ')} ${l.branch}`.toLowerCase(); if (!s.includes(q.toLowerCase().trim())) return false; }
    return true;
  }), [lessons, branch, status, q]);
  const groups = useMemo(() => { const map = new Map<string, LessonSummary[]>(); for (const l of filtered) { if (!map.has(l.branch)) map.set(l.branch, []); map.get(l.branch)!.push(l); } return Array.from(map.entries()); }, [filtered]);

  if (loading) return <div className="page-content"><Loading label="Loading curriculum…" /></div>;
  if (error) return <div className="page-content"><ErrorBox onRetry={() => void load()}>{error}</ErrorBox></div>;

  return (
    <div className="page-content learn-page">
      <PageHeader
        eyebrow="Lessons"
        title="Learn debate, step by step"
        subtitle="Start with lesson 01. Press Play Louie, watch the board, and finish three small checks to master the lesson and unlock the next one."
        actions={<><Link to="/teachmap" className="btn btn-ghost"><MapIcon size={16} /> Teach Map</Link><Link to="/whiteboard" className="btn btn-ghost"><Target size={16} /> Whiteboard</Link></>}
      />

      <div className="learn-stats card">
        <div className="learn-stat"><strong>{published.length}</strong><span>Lessons published</span></div>
        <div className="learn-stat"><strong className="green">{published.filter((l) => l.progress.status === 'mastered').length}</strong><span>Skill Mastered</span></div>
        <div className="learn-stat"><strong className="blue">{published.filter((l) => l.progress.status === 'learning').length}</strong><span>Still Learning</span></div>
        <div className="learn-stat"><strong className="muted">{published.filter((l) => l.progress.status === 'not_started').length}</strong><span>Not Started</span></div>
        <div className="grow" />
        <div className="learn-overall"><div className="row between"><span className="tiny muted">Curriculum mastery</span><strong className="small">{published.length ? Math.round((published.filter((l) => l.progress.status === 'mastered').length / published.length) * 100) : 0}%</strong></div><ProgressBar value={published.length ? (published.filter((l) => l.progress.status === 'mastered').length / published.length) * 100 : 0} tone="gold" /></div>
      </div>

      <Tabs value={view} onChange={setView} tabs={[{ value: 'catalog', label: <><BookOpen size={15} /> All lessons</> }, { value: 'dependencies', label: <><GitBranch size={15} /> What unlocks what</> }]} />

      {view === 'catalog' ? (
        <>
          <div className="learn-howto card">
            <div className="learn-howto-item"><span className="learn-howto-num">1</span><p><strong>Open a lesson.</strong> Press <em>Play Louie</em> to hear it and see the board.</p></div>
            <div className="learn-howto-item"><span className="learn-howto-num">2</span><p><strong>Finish three checks.</strong> A quiz, explain it back, and one short example.</p></div>
            <div className="learn-howto-item"><span className="learn-howto-num">3</span><p><strong>Unlock the next lesson.</strong> A mastered lesson opens the next stop on the Teach Map.</p></div>
          </div>
          <div className="filter-bar">
            <div className="search-box"><Search size={16} /><input className="input" placeholder="Search lessons, concepts, branches…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <div className="branch-pills">{branches.map((b) => <button key={b} className={cx('chip', branch === b && 'active')} onClick={() => setBranch(b)}>{b}</button>)}</div>
            <Segmented size="sm" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
          </div>
          {filtered.length === 0 && <EmptyState icon="🔎" title="No lessons match those filters">Clear the search or pick another branch.</EmptyState>}
          <div className="lesson-groups">
            {groups.map(([branchName, items]) => {
              const color = items[0]?.branchColor || '#4d8dff';
              return (
                <section key={branchName} className="branch-section">
                  <div className="branch-head"><span className="branch-line" style={{ background: color }} /><h2>{branchName}</h2><span className="muted small">{items.length} lesson{items.length > 1 ? 's' : ''}</span></div>
                  <div className="lesson-cards">
                    {items.map((l) => <LessonCard key={l.id} lesson={l} />)}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      ) : (
        <div className="card dependency-map">
          <div className="card-head"><div><div className="eyebrow">What unlocks what</div><h3>Lesson order</h3><p className="muted small">A lesson unlocks when the lesson before it is mastered — or when the owner grants an unlock.</p></div></div>
          <div className="dep-legend"><span className="req-chip ok"><CheckCircle2 size={12} /> Skill Mastered</span><span className="req-chip"><Target size={12} /> Still Learning</span><span className="req-chip"><Lock size={12} /> Not Started</span></div>
          <div className="dep-list">
            {lessons.map((l) => {
              const dependents = lessons.filter((x) => (x.prereqs || []).includes(l.id));
              const prereqs = l.prereqs.map((p) => lessons.find((x) => x.id === p)).filter(Boolean) as LessonSummary[];
              return (
                <div key={l.id} className="dep-row">
                  <Link to={`/learn/${l.id}`} className={cx('dep-node', `status-${l.progress.status}`, l.locked && 'locked')} style={{ borderColor: `${l.branchColor}66` }}>
                    <span className="dep-dot" style={{ background: l.branchColor }} />
                    <div className="min0"><strong className="small">{l.title}</strong><div className="tiny muted">{l.branch} · {l.progress.status === 'mastered' ? 'Skill Mastered' : l.progress.status === 'learning' ? 'Still Learning' : 'Not Started'}{l.locked ? ' · Locked' : ''}</div></div>
                    {l.locked ? <Lock size={14} /> : l.progress.status === 'mastered' ? <CheckCircle2 size={15} className="accent-green" /> : <PlayCircle size={15} className="muted" />}
                  </Link>
                  <div className="dep-relations">
                    <div className="dep-rel"><span className="tiny muted label">Needs</span>{prereqs.length === 0 ? <span className="tag">None — start here</span> : prereqs.map((p) => <Link key={p.id} to={`/learn/${p.id}`} className="tag link-tag">{p.title}</Link>)}</div>
                    <div className="dep-rel"><span className="tiny muted label">Unlocks</span>{dependents.length === 0 ? <span className="tag ghost">Capstone / open end</span> : dependents.map((p) => <Link key={p.id} to={`/learn/${p.id}`} className="tag link-tag">{p.title}</Link>)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function LessonCard({ lesson: l }: { lesson: LessonSummary }) {
  const status = l.progress.status;
  const statusLabel = status === 'mastered' ? 'SKILL MASTERED' : status === 'learning' ? 'STILL LEARNING' : 'NOT STARTED';
  const cta = l.locked ? 'Locked' : status === 'mastered' ? 'Review lesson' : status === 'learning' ? 'Continue lesson' : 'Start lesson';
  const tone = status === 'mastered' ? 'green' : status === 'learning' ? 'blue' : 'gray';
  return (
    <article className={cx('lesson-card card', l.locked && 'locked', l.status === 'draft' && 'draft')} style={{ borderTopColor: l.branchColor }}>
      <div className="lesson-card-top">
        <span className="lesson-order" style={{ color: l.branchColor }}>{String(l.order).padStart(2, '0')}</span>
        <div className="row gap-6 wrap">
          <Badge tone={l.difficulty === 'beginner' ? 'green' : l.difficulty === 'intermediate' ? 'gold' : 'red'}>{l.difficulty}</Badge>
          <Badge tone={tone}>{status === 'mastered' && <CheckCircle2 size={11} />}{statusLabel}</Badge>
          {l.prereqs.length === 0 && l.order === 1 && status !== 'mastered' && <Badge tone="gold">START HERE</Badge>}
          {l.status === 'draft' && <Badge tone="purple">DRAFT</Badge>}
        </div>
      </div>
      <h3>{l.title}</h3>
      <p className="small muted lesson-desc">{l.description}</p>
      <div className="concept-tags">{(l.concepts || []).slice(0, 4).map((c) => <span key={c} className="tag">{c}</span>)}</div>
      <div className="lesson-meta"><span><Layers size={13} /> {l.stepsCount} easy steps</span><span><Clock size={13} /> ≈ {l.duration} min</span>{status !== 'not_started' && <span>{l.progress.quizScore > 0 ? `Quiz ${l.progress.quizScore}%` : 'Quiz pending'}</span>}</div>
      {status !== 'not_started' && <div className="lesson-progress"><ProgressBar value={status === 'mastered' ? 100 : ((l.progress.quizScore >= 75 ? 34 : 0) + (l.progress.teachbackScore >= 60 ? 33 : 0) + (l.progress.applicationScore >= 60 ? 33 : 0))} tone={status === 'mastered' ? 'green' : 'blue'} height={5} /></div>}
      <Link to={`/learn/${l.id}`} className={cx('btn btn-block', l.locked ? 'btn-ghost' : status === 'not_started' || status === 'learning' ? 'btn-primary' : 'btn-ghost')}>
        {l.locked ? <><Lock size={15} /> Locked — finish the earlier lesson first</> : <><PlayCircle size={16} /> {cta} <ArrowRight size={14} /></>}
      </Link>
    </article>
  );
}
