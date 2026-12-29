import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, Layers, PlayCircle, Sparkles, Zap, GraduationCap, BookOpen, Swords } from 'lucide-react';
import { get, cx } from '../lib/api';
import { Badge, ErrorBox, Loading, PageHeader, ProgressBar, ScoreRing } from '../components/UI';
import { PACK_ICONS, toneOf, type PackData } from '../lib/pack-ui';

export function PacksPage() {
  const [packs, setPacks] = useState<PackData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('All');

  const load = async () => {
    setError('');
    try { const d = await get<{ packs: PackData[] }>('/api/packs'); setPacks(d.packs || []); }
    catch (e: any) { setError(e.message || 'Could not load lesson packs.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  if (loading) return <div className="page-content"><Loading label="Opening the pack room…" /></div>;
  if (error) return <div className="page-content"><ErrorBox onRetry={() => void load()}>{error}</ErrorBox></div>;

  const categories = ['All', ...Array.from(new Set(packs.map((p) => p.category || 'General')))];
  const featured = category === 'All' ? (packs.find((p) => p.featured) || packs[0]) : null;
  const others = packs.filter((p) => p.id !== featured?.id && (category === 'All' || (p.category || 'General') === category));
  const totalSlots = packs.reduce((n, p) => n + p.total, 0);
  const shownSlots = others.reduce((n, p) => n + p.total, 0);

  return (
    <div className="page-content packs-page">
      <PageHeader
        eyebrow="Lesson Plans"
        title="Learning Packs"
        subtitle="Curated lesson plans built from real academy lessons. Pick a goal, follow the stages, and master each lesson with the same checks as the Teach Map. Your progress syncs automatically."
        actions={<>
          <Link to="/learn" className="btn btn-ghost"><GraduationCap size={15} /> Full catalog</Link>
          <Link to="/teachmap" className="btn btn-ghost"><Layers size={15} /> Teach Map</Link>
        </>}
      />

      <div className="pack-filters" role="tablist" aria-label="Pack categories">
        {categories.map((c) => {
          const count = c === 'All' ? packs.length : packs.filter((p) => (p.category || 'General') === c).length;
          return (
            <button key={c} role="tab" aria-selected={category === c} className={cx('pack-filter', category === c && 'active')} onClick={() => setCategory(c)}>
              {c}<span className="pack-filter-count">{count}</span>
            </button>
          );
        })}
      </div>

      {featured && <FeaturedPack pack={featured} />}

      {others.length > 0 && (
        <>
          <div className="section-head">
            <div><div className="eyebrow">{category === 'All' ? 'More plans' : `${category} collection`}</div><h2>{category === 'All' ? 'Pick your next mission' : `${category} packs`}</h2></div>
            <span className="tiny muted">{category === 'All' ? `${packs.length} plans` : `${others.length} of ${packs.length} plans`} · {shownSlots} guided lesson slots</span>
          </div>
          <div className="pack-grid">
            {others.map((p) => <PackCard key={p.id} pack={p} />)}
          </div>
        </>
      )}

      <div className="card packs-how">
        <div className="card-head"><div><div className="eyebrow">How packs work</div><h3>One goal, a clear route, real progress</h3></div></div>
        <div className="how-steps">
          <div className="how-step"><span className="how-num">1</span><strong>Open a plan</strong><p className="tiny muted">Each pack lists its modules, outcomes, and a self-paced schedule. No extra sign-up and no separate progress bar.</p></div>
          <div className="how-step"><span className="how-num">2</span><strong>Learn with President Louie</strong><p className="tiny muted">Every lesson opens on the live whiteboard with a quiz, a teach-back, and a debate application. Use the Scaling Lab tools alongside the PowerScaler Pack.</p></div>
          <div className="how-step"><span className="how-num">3</span><strong>Watch progress sync</strong><p className="tiny muted">Mastering a lesson updates the pack, the Teach Map, and achievements at the same time. Lesson 1 of the PowerScaler track is open from the start.</p></div>
        </div>
        <div className="how-foot">
          <Link to="/learn" className="link-btn">Browse all lessons <ArrowRight size={13} /></Link>
          <Link to="/powerscaling" className="link-btn">Open the Scaling Lab <ArrowRight size={13} /></Link>
          <Link to="/achievements" className="link-btn">See pack achievements <ArrowRight size={13} /></Link>
        </div>
      </div>
    </div>
  );
}

function FeaturedPack({ pack }: { pack: PackData }) {
  const tone = toneOf(pack);
  const Icon = PACK_ICONS[pack.icon] || Zap;
  const next = pack.nextLesson;
  const nextTo = next && !next.locked ? `/learn/${next.id}` : `/packs/${pack.id}`;
  const nextLabel = pack.isComplete ? 'Review the pack' : next && !next.locked
    ? (pack.started ? `Continue · lesson ${String(next.packIndex).padStart(2, '0')}` : 'Start lesson 01')
    : 'Open the pack plan';
  return (
    <section className="packs-hero card" style={{ ['--pack-color' as any]: tone.color }}>
      <div className="packs-hero-glow" style={{ background: tone.grad }} />
      <div className="packs-hero-copy">
        <div className="row gap-8 wrap">
          <span className="pack-flag"><Sparkles size={12} /> FLAGSHIP PACK</span>
          <Badge tone="purple">ALL LEVELS</Badge>
        </div>
        <h1 className="packs-hero-title">{pack.title}</h1>
        <p className="packs-hero-tag">{pack.tagline}</p>
        <p className="muted small packs-hero-desc">{pack.description}</p>
        <div className="packs-meta">
          <span><BookOpen size={14} /> {pack.total} lessons</span>
          <span><Layers size={14} /> {pack.modules.length} modules</span>
          <span><Clock size={14} /> ≈ {pack.hours} hours</span>
          <span><Swords size={14} /> Fiction debate ready</span>
        </div>
        <div className="pack-module-strip">
          {pack.modules.map((m, i) => (
            <div key={m.id} className="pack-strip-step">
              <span className="pack-strip-num" style={{ background: tone.soft, color: tone.color }}>{m.index}</span>
              <span className="min0"><strong>{m.title}</strong><span className="tiny muted">{m.total} lessons</span></span>
              {i < pack.modules.length - 1 && <ArrowRight size={13} className="pack-strip-arrow" />}
            </div>
          ))}
        </div>
        <div className="packs-hero-actions">
          <Link to={nextTo} className="btn btn-primary btn-lg"><PlayCircle size={18} /> {nextLabel} <ArrowRight size={16} /></Link>
          <Link to={`/packs/${pack.id}`} className="btn btn-ghost"><BookOpen size={16} /> View pack plan</Link>
          <Link to="/powerscaling" className="btn btn-ghost"><Zap size={16} /> Scaling Lab</Link>
        </div>
        {next && !next.locked && <div className="tiny muted">Next up: <strong>{next.title}</strong></div>}
      </div>
      <div className="packs-hero-art">
        <div className="packs-hero-emblem" style={{ borderColor: `${tone.color}55`, background: tone.soft, color: tone.color }}><Icon size={58} /></div>
        <div className="packs-hero-ring">
          <ScoreRing score={pack.percent} size={124} label="Mastered" />
        </div>
        <div className="packs-hero-progress">
          <div className="row between"><span className="tiny muted">Pack progress</span><strong className="small">{pack.mastered} / {pack.total} lessons</strong></div>
          <ProgressBar value={pack.percent} tone={pack.percent >= 100 ? 'green' : 'blue'} height={9} />
          <div className="tiny muted mt-4">{pack.isComplete ? 'Pack complete. Every lesson mastered.' : pack.started ? `${pack.learning} in progress · keep going` : 'Start with lesson 01 — it is unlocked now.'}</div>
        </div>
      </div>
    </section>
  );
}

function PackCard({ pack }: { pack: PackData }) {
  const tone = toneOf(pack);
  const Icon = PACK_ICONS[pack.icon] || BookOpen;
  return (
    <article className="card pack-card" style={{ ['--pack-color' as any]: tone.color }}>
      <div className="pack-card-top">
        <span className="pack-card-ico" style={{ background: tone.soft, color: tone.color }}><Icon size={26} /></span>
        <div className="grow min0">
          <div className="row gap-6 wrap"><Badge tone="gray">{pack.level}</Badge><Badge tone="gray">≈ {pack.hours}h</Badge></div>
          <h3>{pack.title}</h3>
        </div>
        {pack.isComplete ? <CheckCircle2 size={20} className="accent-green" /> : null}
      </div>
      <p className="pack-card-tag">{pack.tagline}</p>
      <p className="small muted">{pack.description}</p>
      <div className="pack-card-chips">
        {pack.modules.map((m) => <span key={m.id} className="tag">{m.index}. {m.title}</span>)}
      </div>
      <ul className="pack-outcomes-mini">
        {pack.outcomes.slice(0, 3).map((o) => <li key={o}><CheckCircle2 size={13} /> <span>{o}</span></li>)}
      </ul>
      <div className="pack-card-foot">
        <div className="grow">
          <div className="row between"><span className="tiny muted">{pack.total} lessons · {pack.mastered} mastered</span><span className="tiny" style={{ color: tone.color }}>{pack.percent}%</span></div>
          <ProgressBar value={pack.percent} tone={pack.percent >= 100 ? 'green' : 'blue'} height={6} />
        </div>
        <Link to={`/packs/${pack.id}`} className="btn btn-ghost btn-sm">Open pack <ArrowRight size={13} /></Link>
      </div>
    </article>
  );
}
