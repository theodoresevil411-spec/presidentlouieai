import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, Medal, Star, Scale, Crown, CheckCircle2, Search, Zap, Gauge, Swords, Shield, PenTool, Flame, Target, Clock, ArrowRight, Lock } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get, cx, formatDate } from '../lib/api';
import { Badge, ErrorBox, Loading, PageHeader, ProgressBar, ScoreRing, StatCard } from '../components/UI';

const ICONS: Record<string, any> = { medal: Medal, star: Star, scale: Scale, crown: Crown, check: CheckCircle2, search: Search, zap: Zap, gauge: Gauge, swords: Swords, shield: Shield, pen: PenTool, flame: Flame };
const TIER_COLOR: Record<string, string> = { bronze: '#cd7f32', silver: '#b8c4d9', gold: '#f2c14e', platinum: '#8fe3ff' };

export function AchievementsPage() {
  const { refreshMe } = useApp();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = async () => {
    setError('');
    try { setData(await get('/api/achievements')); } catch (e: any) { setError(e.message || 'Could not load achievements.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  if (loading) return <div className="page-content"><Loading label="Counting your honors…" /></div>;
  if (error) return <div className="page-content"><ErrorBox onRetry={() => void load()}>{error}</ErrorBox></div>;
  const achs = data?.achievements || [];
  const daily = data?.daily;
  const stats = data?.stats || {};
  const pct = data?.total ? Math.round(((data.unlockedCount || 0) / data.total) * 100) : 0;

  return (
    <div className="page-content achievements-page">
      <PageHeader eyebrow="Hall of Honors" title="Achievements" subtitle="Every badge is earned by real work. Daily challenges reset each day; your unlocked honors stay forever." actions={<Badge tone="gold"><Trophy size={13} /> {data?.unlockedCount || 0} / {data?.total || 12} unlocked</Badge>} />
      <div className="card ach-hero">
        <ScoreRing score={pct} size={128} label="Complete" />
        <div className="grow">
          <div className="eyebrow">Presidential honors</div>
          <h2>{data?.unlockedCount || 0} of {data?.total || 12} achievements unlocked</h2>
          <p className="muted small">Master lessons, analyze arguments, fire Speed Blitz rebuttals, win practice bouts, save diagrams, and finish daily challenges to fill the cabinet.</p>
          <div className="row gap-8 wrap mt-8">
            <Badge tone="gold"><Flame size={12} /> {daily?.streak || 0}-day daily streak</Badge>
            <Badge tone="blue"><Target size={12} /> {stats.lessonsMastered || 0} lessons mastered</Badge>
            <Badge tone="green"><CheckCircle2 size={12} /> {data?.unlockedCount || 0} honors earned</Badge>
          </div>
        </div>
        <div className="ach-hero-actions"><Link to="/learn" className="btn btn-primary"><Trophy size={15} /> Earn more</Link><Link to="/achievements" className="btn btn-ghost" onClick={() => { void refreshMe(); void load(); }}>Refresh</Link></div>
      </div>

      <div className="stats-grid four">
        <StatCard label="Quiz Passes" value={stats.quizPasses || 0} sub="Scores at 75% or higher" tone="blue" />
        <StatCard label="Arguments Analyzed" value={stats.debatesAnalyzed || 0} sub="Debate Analyzer reports" tone="red" />
        <StatCard label="Practice Bouts" value={stats.practiceFinished || 0} sub="Finished and judged" tone="green" />
        <StatCard label="Diagrams Saved" value={stats.diagramsSaved || 0} sub="Whiteboard diagrams" tone="gold" />
      </div>

      <div className="ach-layout">
        <div className="ach-grid">
          {achs.map((a: any) => {
            const Icon = ICONS[a.icon] || Trophy; const col = TIER_COLOR[a.tier] || '#f2c14e';
            return (
              <div key={a.id} className={cx('card ach-card', a.unlocked && 'unlocked', !a.unlocked && 'locked')} style={a.unlocked ? { borderColor: `${col}66` } : undefined}>
                <div className="ach-top">
                  <span className="ach-icon" style={{ color: col, borderColor: `${col}55`, background: `${col}14` }}>{a.unlocked ? <Icon size={24} /> : <Lock size={20} />}</span>
                  <div className="grow"><Badge tone={a.tier === 'gold' || a.tier === 'platinum' ? 'gold' : a.tier === 'silver' ? 'gray' : 'red'}>{a.tier}</Badge></div>
                  {a.unlocked && <CheckCircle2 size={19} className="accent-green" />}
                </div>
                <h3>{a.title}</h3>
                <p className="small muted">{a.description}</p>
                <div className="ach-progress"><div className="between row"><span className="tiny muted">{a.unlocked ? `Unlocked ${formatDate(a.unlockedAt)}` : 'Progress'}</span><strong className="tiny">{a.current} / {a.goal}</strong></div><ProgressBar value={a.progress} tone={a.unlocked ? 'gold' : 'blue'} height={6} /></div>
              </div>
            );
          })}
        </div>
        <aside className="card ach-daily">
          <div className="card-head"><div><div className="eyebrow">Daily Challenges</div><h3>Today’s drills</h3></div><Badge tone={daily?.allDone ? 'green' : 'blue'}>{daily?.allDone ? 'ALL DONE' : 'OPEN'}</Badge></div>
          <div className="daily-list">
            {(daily?.challenges || []).map((c: any) => (
              <div key={c.id} className={cx('daily-item', c.done && 'done')}>
                <span className={cx('daily-check', c.done && 'done')}>{c.done ? <CheckCircle2 size={18} /> : <Clock size={17} />}</span>
                <div className="grow"><div className="between row"><strong className="small">{c.title}</strong><span className="tiny gold">+{c.reward} XP</span></div><div className="tiny muted">{c.description}</div><div className="daily-bar"><ProgressBar value={(c.progress / c.goal) * 100} tone={c.done ? 'green' : 'blue'} height={5} /></div></div>
                <span className="tiny muted">{c.progress}/{c.goal}</span>
              </div>
            ))}
          </div>
          {daily?.allDone && <div className="daily-done"><Trophy size={16} /> Perfect day. Streak: {daily.streak}. Come back tomorrow for new drills.</div>}
          <div className="tiny muted mt-8">Challenges are chosen from a rotating pool. Your progress counts activity from today only.</div>
          <Link to="/practice" className="btn btn-primary btn-sm btn-block mt-12">Open Practice Arena <ArrowRight size={14} /></Link>
        </aside>
      </div>
    </div>
  );
}
