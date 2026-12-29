import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Lock, Map as MapIcon, Minus, Plus, RotateCcw, Search, Target, BookOpen, Move, CircleDot, Crown, X, PlayCircle, Sparkles, Trophy, Layers, Zap, Orbit } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get, put, cx } from '../lib/api';
import { Badge, ErrorBox, Loading, PageHeader, ProgressBar } from '../components/UI';

const NODE_W = 202, NODE_H = 94;
const LEVELS = [
  { id: 'all', label: 'All levels' },
  { id: 'beginner', label: 'Beginner' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'advanced', label: 'Advanced' },
] as const;
type LevelId = typeof LEVELS[number]['id'];
type TrackId = 'main' | 'powerscaling' | 'philosophy' | 'metaphysics';
const trackFromQuery = (value: string | null): TrackId => (value === 'powerscaling' || value === 'philosophy' || value === 'metaphysics' ? value : 'main');
const PHIL_PACK: Record<string, string> = {
  Metaphysics: 'metaphysics', Ethics: 'ethics', 'Political Philosophy': 'political-philosophy', 'Philosophy of Mind': 'philosophy-of-mind',
  'Philosophy of Language': 'philosophy-of-language', 'Philosophy of Religion': 'philosophy-of-religion', Aesthetics: 'aesthetics',
  'Philosophy of Science': 'philosophy-of-science', Rhetoric: 'rhetoric',
};

export function TeachMapPage() {
  const { user, settings, toast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const focusId = (location.state as any)?.focusLesson as string | undefined;
  const isOwner = user?.role === 'owner';
  const ownerEdit = isOwner && settings?.mode === 'owner';
  const [nodes, setNodes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const queryTrack = searchParams.get('track');
  const [track, setTrack] = useState<TrackId>(trackFromQuery(queryTrack));
  const [zoom, setZoom] = useState(0.9);
  const [pan, setPan] = useState({ x: 30, y: 20 });
  const [query, setQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState<string>('All');
  const [levelFilter, setLevelFilter] = useState<LevelId>('all');
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panRef = useRef<any>(null);
  const dragRef = useRef<any>(null);
  const nodesRef = useRef<any[]>([]);
  nodesRef.current = nodes;
  const trackNodes = useMemo(() => nodes.filter((n) => (n.track || 'main') === track), [nodes, track]);
  const trackRef = useRef<any[]>([]);
  trackRef.current = trackNodes;
  const mainCount = useMemo(() => nodes.filter((n) => (n.track || 'main') === 'main').length, [nodes]);
  const powersCount = useMemo(() => nodes.filter((n) => n.track === 'powerscaling').length, [nodes]);
  const philCount = useMemo(() => nodes.filter((n) => n.track === 'philosophy').length, [nodes]);
  const metaCount = useMemo(() => nodes.filter((n) => n.track === 'metaphysics').length, [nodes]);
  const trackBranches = useMemo(() => [...new Set(trackNodes.map((n) => n.branch))], [trackNodes]);
  const world = useMemo(() => {
    let maxX = 0, maxY = 0;
    for (const n of trackNodes) { maxX = Math.max(maxX, n.x + NODE_W); maxY = Math.max(maxY, n.y + NODE_H); }
    return { w: Math.max(1560, maxX + 80), h: Math.max(900, maxY + 80) };
  }, [trackNodes]);

  const load = useCallback(async () => {
    setError('');
    try { const d = await get('/api/teachmap'); setNodes(d.nodes || []); }
    catch (e: any) { setError(e.message || 'Could not load the Teach Map.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const fitView = useCallback(() => {
    const el = wrapRef.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const ns = trackRef.current;
    let minX = 0, minY = 0, maxX = 1560, maxY = 900;
    if (ns.length) {
      minX = Math.min(...ns.map((n) => n.x));
      minY = Math.min(...ns.map((n) => n.y));
      maxX = Math.max(...ns.map((n) => n.x + NODE_W));
      maxY = Math.max(...ns.map((n) => n.y + NODE_H));
    }
    // Measure the rendered nodes so wrapped titles and taller cards stay inside the fitted view.
    const domNodes = Array.from(el.querySelectorAll<HTMLElement>('.map-world .map-node'));
    if (domNodes.length) {
      minX = Math.min(...domNodes.map((n) => n.offsetLeft));
      minY = Math.min(...domNodes.map((n) => n.offsetTop));
      maxX = Math.max(...domNodes.map((n) => n.offsetLeft + n.offsetWidth));
      maxY = Math.max(...domNodes.map((n) => n.offsetTop + n.offsetHeight));
    }
    const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
    // Reserve space for the zoom controls (top right) and the help strip (bottom left).
    const padTop = 56, padBottom = 64, padX = 36;
    const usableW = Math.max(1, r.width - padX * 2);
    const usableH = Math.max(1, r.height - padTop - padBottom);
    const z = Math.max(0.2, Math.min(1.05, Math.min(usableW / bw, usableH / bh)));
    setZoom(z);
    setPan({ x: padX + (usableW - bw * z) / 2 - minX * z, y: padTop + (usableH - bh * z) / 2 - minY * z });
  }, []);
  useEffect(() => {
    if (loading || !nodes.length) return;
    const timer = window.setTimeout(fitView, 50);
    return () => window.clearTimeout(timer);
  }, [loading, fitView, track, nodes.length]);
  // Keep the track in the URL so packs, Home, and shared links can deep-link a track.
  useEffect(() => {
    const wanted = trackFromQuery(queryTrack);
    if (wanted !== track) { setTrack(wanted); setSelected(null); setHovered(null); setBranchFilter('All'); setLevelFilter('all'); setQuery(''); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryTrack]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase(); if (!q) return null;
    return new Set(trackNodes.filter((n) => `${n.title} ${n.subtitle} ${n.branch} ${n.difficulty} ${(n.concepts || []).join(' ')} ${n.description}`.toLowerCase().includes(q)).map((n) => n.id));
  }, [query, trackNodes]);

  const focusNode = (n: any) => {
    const el = wrapRef.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const z = Math.max(0.85, Math.min(1.25, zoom));
    setZoom(z);
    setPan({ x: r.width / 2 - (n.x + NODE_W / 2) * z, y: r.height / 2 - (n.y + NODE_H / 2) * z });
    setSelected(n.id);
  };

  // Panning handlers on the background
  const onBgPointerDown = (e: React.PointerEvent) => {
    if (dragRef.current) return;
    panRef.current = { sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onBgPointerMove = (e: React.PointerEvent) => {
    const p = panRef.current; if (!p) return;
    const dx = e.clientX - p.sx, dy = e.clientY - p.sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) p.moved = true;
    setPan({ x: p.px + dx, y: p.py + dy });
  };
  const onBgPointerUp = (e: React.PointerEvent) => {
    if (panRef.current?.moved) setDragging(false);
    panRef.current = null;
    try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  };
  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const el = wrapRef.current; if (!el) return;
    const r = el.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    const nz = Math.max(0.3, Math.min(2, zoom * factor));
    const ratio = nz / zoom;
    setPan({ x: mx - (mx - pan.x) * ratio, y: my - (my - pan.y) * ratio });
    setZoom(nz);
  };

  // Deep link from the Quick Jump palette: center the requested lesson and open its details.
  useEffect(() => {
    if (loading || !nodes.length || !focusId) return;
    const target = nodes.find((n) => n.id === focusId);
    if (!target) return;
    const targetTrack: TrackId = target.track === 'powerscaling' ? 'powerscaling' : target.track === 'philosophy' ? 'philosophy' : target.track === 'metaphysics' ? 'metaphysics' : 'main';
    if (track !== targetTrack) { setTrack(targetTrack); setSearchParams(targetTrack === 'main' ? {} : { track: targetTrack }, { replace: true }); setBranchFilter('All'); setLevelFilter('all'); setQuery(''); return; }
    if (!trackNodes.some((n) => n.id === focusId)) return;
    const timer = window.setTimeout(() => { focusNode(target); navigate(location.pathname, { replace: true, state: null }); }, 220);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, nodes.length, focusId, track, trackNodes]);

  const startNodeDrag = (e: React.PointerEvent, n: any) => {
    if (!ownerEdit) return;
    e.stopPropagation();
    const start = { id: n.id, mx: e.clientX, my: e.clientY, ox: n.x, oy: n.y, moved: false };
    dragRef.current = start; setDragging(true); setSelected(n.id);
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - start.mx) / zoom, dy = (ev.clientY - start.my) / zoom;
      if (Math.abs(dx) + Math.abs(dy) > 3) start.moved = true;
      setNodes((prev) => prev.map((x) => x.id === start.id ? { ...x, x: Math.max(0, Math.min(world.w - NODE_W, Math.round(start.ox + dx))), y: Math.max(0, Math.min(world.h - NODE_H, Math.round(start.oy + dy))) } : x));
    };
    const up = async (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
      dragRef.current = null; setDragging(false);
      const cur = nodesRef.current.find((x) => x.id === start.id);
      if (start.moved && cur) {
        try { await put(`/api/owner/teachmap/${start.id}/position`, { x: cur.x, y: cur.y }); toast(`Position saved for “${cur.title}”.`, 'success'); }
        catch (err: any) { toast(err.message || 'Could not save position.', 'error'); void load(); }
      } else if (!start.moved) {
        const fresh = nodesRef.current.find((x) => x.id === start.id);
        if (fresh) { setSelected(fresh.id); }
      }
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };

  const center = (n: any) => ({ x: n.x + NODE_W / 2, y: n.y + NODE_H / 2 });
  const byId = useMemo(() => Object.fromEntries(nodes.map((n) => [n.id, n])), [nodes]);
  const counts = useMemo(() => ({ mastered: trackNodes.filter((n) => n.progress === 'mastered').length, learning: trackNodes.filter((n) => n.progress === 'learning').length, notStarted: trackNodes.filter((n) => n.progress === 'not_started').length, locked: trackNodes.filter((n) => n.locked).length }), [trackNodes]);
  const levelCounts = useMemo(() => {
    const base: Record<string, { total: number; mastered: number }> = { beginner: { total: 0, mastered: 0 }, intermediate: { total: 0, mastered: 0 }, advanced: { total: 0, mastered: 0 } };
    for (const n of trackNodes) {
      const slot = base[n.difficulty] || (base[n.difficulty] = { total: 0, mastered: 0 });
      slot.total += 1;
      if (n.progress === 'mastered') slot.mastered += 1;
    }
    return base;
  }, [trackNodes]);
  const nextUp = useMemo(() => trackNodes.filter((n) => !n.locked && n.progress !== 'mastered').sort((a, b) => a.order - b.order)[0] || null, [trackNodes]);
  const switchTrack = (nextTrack: TrackId) => {
    if (nextTrack === track) return;
    setTrack(nextTrack); setSelected(null); setHovered(null); setBranchFilter('All'); setLevelFilter('all'); setQuery('');
    setSearchParams(nextTrack === 'main' ? {} : { track: nextTrack }, { replace: true });
    navigate(location.pathname, { replace: true, state: null });
  };

  if (loading) return <div className="page-content"><Loading label="Growing the Teach Map…" /></div>;
  if (error) return <div className="page-content"><ErrorBox onRetry={() => void load()}>{error}</ErrorBox></div>;
  const selectedNode = selected ? byId[selected] : null;

  return (
    <div className="page-content map-page">
      <PageHeader
        eyebrow="Interactive Skill Tree"
        title="Teach Map"
        subtitle={track === 'powerscaling'
          ? `Optional track for power scalers and fiction debaters. ${powersCount} lessons in 3 modules, with its own unlocked starting point. Master each lesson to unlock the next, or follow the full plan in the PowerScaler Pack.`
          : track === 'philosophy'
          ? `Optional Philosophy Track: ${philCount} lessons across 9 subjects. Every lesson is open from the start, so explore in any order. Each subject has a matching Learning Pack.`
          : track === 'metaphysics'
          ? `Metaphysics Track: ${metaCount} lessons in 4 modules, ordered from foundations to frontiers. Lesson 01 is open; master each lesson to unlock the next. It also has a matching Learning Pack.`
          : `Start at lesson 01 and follow the main path from simple to hardest. ${mainCount} lessons across beginner, intermediate, and advanced levels. Your skill level unlocks lessons at the start; master each lesson to unlock the next. For power scaling, open the PowerScaler Track.`}
        actions={<>
          {nextUp && <button className="btn btn-primary" onClick={() => focusNode(nextUp)}><PlayCircle size={15} /> Next up: {nextUp.title.length > 26 ? `${nextUp.title.slice(0, 26)}…` : nextUp.title}</button>}
          <button className="btn btn-ghost" onClick={fitView}><RotateCcw size={15} /> Fit map</button>
          <button className="btn btn-ghost" onClick={() => navigate('/learn')}><BookOpen size={15} /> Lesson catalog</button>
        </>}
      />

      <div className="map-toolbar card">
        <div className="map-tracks" role="tablist" aria-label="Teach Map tracks">
          <button role="tab" aria-selected={track === 'main'} className={cx('map-track', track === 'main' && 'active')} onClick={() => switchTrack('main')}>
            <span className="map-track-ico main"><BookOpen size={17} /></span>
            <span className="min0"><strong>Main Path</strong><span className="tiny muted">{mainCount} lessons · logic, philosophy & debate</span></span>
          </button>
          <button role="tab" aria-selected={track === 'powerscaling'} className={cx('map-track violet', track === 'powerscaling' && 'active')} onClick={() => switchTrack('powerscaling')}>
            <span className="map-track-ico violet"><Zap size={17} /></span>
            <span className="min0"><strong>PowerScaler Track</strong><span className="tiny muted">{powersCount} lessons · optional pack for scalers & fiction debaters</span></span>
          </button>
          <button role="tab" aria-selected={track === 'philosophy'} className={cx('map-track philosophy', track === 'philosophy' && 'active')} onClick={() => switchTrack('philosophy')}>
            <span className="map-track-ico philosophy"><Sparkles size={17} /></span>
            <span className="min0"><strong>Philosophy Track</strong><span className="tiny muted">{philCount} lessons · 9 subjects · all open</span></span>
          </button>
          <button role="tab" aria-selected={track === 'metaphysics'} className={cx('map-track metaphysics', track === 'metaphysics' && 'active')} onClick={() => switchTrack('metaphysics')}>
            <span className="map-track-ico metaphysics"><Orbit size={17} /></span>
            <span className="min0"><strong>Metaphysics Track</strong><span className="tiny muted">{metaCount} lessons · ordered path · master to unlock</span></span>
          </button>
          {track === 'powerscaling' && <Link to="/packs/powerscaler" className="btn btn-ghost btn-sm map-track-link"><Layers size={14} /> Open pack</Link>}
          {track === 'philosophy' && branchFilter !== 'All' && PHIL_PACK[branchFilter] && <Link to={`/packs/${PHIL_PACK[branchFilter]}`} className="btn btn-ghost btn-sm map-track-link"><Layers size={14} /> Open {branchFilter} pack</Link>}
          {track === 'philosophy' && <Link to="/packs" className="btn btn-ghost btn-sm map-track-link"><Layers size={14} /> All packs</Link>}
          {track === 'metaphysics' && <Link to="/packs/metaphysics-deep" className="btn btn-ghost btn-sm map-track-link"><Layers size={14} /> Open Deep Dive pack</Link>}
        </div>
        <div className="map-toolbar-row">
          <div className="search-box"><Search size={16} /><input className="input" placeholder="Search the map: title, concept, level, branch…" value={query} onChange={(e) => setQuery(e.target.value)} />{query && <button className="icon-btn" onClick={() => setQuery('')} aria-label="Clear search"><X size={14} /></button>}</div>
          <div className="map-levels">
            {LEVELS.map((l) => {
              const c = l.id === 'all' ? { total: trackNodes.length, mastered: counts.mastered } : levelCounts[l.id] || { total: 0, mastered: 0 };
              return (
                <button
                  key={l.id} className={cx('map-level', `lvl-${l.id}`, levelFilter === l.id && 'active')}
                  onClick={() => setLevelFilter(l.id)} title={l.id === 'all' ? 'Show every level' : `Show ${l.label.toLowerCase()} lessons`}
                >
                  <i className="lvl-dot" /> <span>{l.label}</span> <span className="map-level-count">{c.mastered}/{c.total}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="map-toolbar-row">
          <div className="map-progress-mini"><Trophy size={13} /><ProgressBar value={trackNodes.length ? (counts.mastered / trackNodes.length) * 100 : 0} tone="gold" height={6} /><span className="tiny muted nowrap">{counts.mastered}/{trackNodes.length} mastered</span></div>
          <div className="map-legend">
            <span><i className="lg-dot mastered" /> Mastered {counts.mastered}</span>
            <span><i className="lg-dot learning" /> Still Learning {counts.learning}</span>
            <span><i className="lg-dot not-started" /> Not Started {counts.notStarted}</span>
            <span><Lock size={12} /> Locked {counts.locked}</span>
            <span><Sparkles size={12} /> {trackBranches.length} branch{trackBranches.length === 1 ? '' : 'es'}</span>
          </div>
          <div className="branch-pills">{['All', ...trackBranches].map((b) => <button key={b} className={cx('chip', branchFilter === b && 'active')} onClick={() => setBranchFilter(b)}>{b}<span className="chip-count">{b === 'All' ? trackNodes.length : trackNodes.filter((n) => n.branch === b).length}</span></button>)}</div>
        </div>
      </div>

      {ownerEdit && <div className="owner-map-hint"><Move size={14} /><span>Owner Mode: drag any node to rearrange the Teach Map. Positions save to the database automatically.</span></div>}
      {matches && (
        <div className="search-results-bar">
          <span className="small">{matches.size} match{matches.size === 1 ? '' : 'es'}</span>
          {trackNodes.filter((n) => matches.has(n.id)).slice(0, 8).map((n) => <button key={n.id} className="chip" onClick={() => focusNode(n)}>{n.title}</button>)}
          {matches.size > 8 && <span className="small muted">+{matches.size - 8} more</span>}
          {matches.size === 0 && <span className="small muted">No lessons match “{query}”.</span>}
        </div>
      )}

      <div className={cx('map-viewport card', dragging && 'dragging')} ref={wrapRef} onPointerDown={onBgPointerDown} onPointerMove={onBgPointerMove} onPointerUp={onBgPointerUp} onPointerCancel={onBgPointerUp} onWheel={onWheel}>
        <div className="map-grid-bg" />
        <div className="map-world" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, width: world.w, height: world.h }}>
          <svg className="map-lines" width={world.w} height={world.h} viewBox={`0 0 ${world.w} ${world.h}`}>
            <defs>
              <marker id="map-arrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#4d8dff" /></marker>
              <marker id="map-arrow-green" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#42d392" /></marker>
              <marker id="map-arrow-gold" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#f2c14e" /></marker>
            </defs>
            {trackNodes.flatMap((n) => (n.prereqs || []).map((pid: string) => {
              const p = byId[pid]; if (!p) return null;
              const a = center(p), b = center(n);
              const dx = b.x - a.x, dy = b.y - a.y; const len = Math.hypot(dx, dy) || 1;
              // trim line to node edges
              const sx = a.x + (dx / len) * 100, sy = a.y + (dy / len) * 45;
              const ex = b.x - (dx / len) * 112, ey = b.y - (dy / len) * 54;
              const mx = (sx + ex) / 2, my = (sy + ey) / 2;
              const levelOk = levelFilter === 'all' || n.difficulty === levelFilter || p.difficulty === levelFilter;
              const active = (matches ? (matches.has(n.id) || matches.has(pid)) : (branchFilter === 'All' || p.branch === branchFilter || n.branch === branchFilter)) && levelOk;
              const col = n.progress === 'mastered' ? '#42d392' : n.progress === 'learning' ? '#f2c14e' : '#4d8dff';
              const marker = n.progress === 'mastered' ? 'url(#map-arrow-green)' : n.progress === 'learning' ? 'url(#map-arrow-gold)' : 'url(#map-arrow)';
              return <path key={`${pid}-${n.id}`} className={cx('map-edge', active && 'active', !n.locked && n.progress !== 'not_started' && 'flowing')} d={`M ${sx} ${sy} Q ${mx} ${my - 18} ${ex} ${ey}`} fill="none" stroke={col} strokeWidth={active ? 2.2 : 1} strokeDasharray={n.locked ? '7 6' : undefined} opacity={active ? 0.78 : 0.16} markerEnd={active ? marker : undefined} />;
            }))}
          </svg>
          {trackNodes.map((n) => {
            const isMatch = matches ? matches.has(n.id) : true;
            const branchDim = branchFilter !== 'All' && n.branch !== branchFilter;
            const levelDim = levelFilter !== 'all' && n.difficulty !== levelFilter;
            const dim = !isMatch || branchDim || levelDim;
            const status = n.progress as string;
            const showDetail = selected === n.id || hovered === n.id;
            return (
              <div
                key={n.id}
                className={cx('map-node', `status-${status}`, `diff-${n.difficulty}`, n.locked && 'locked', dim && 'dim', selected === n.id && 'selected', n.status === 'draft' && 'draft', ownerEdit && 'draggable')}
                style={{ left: n.x, top: n.y, width: NODE_W, minHeight: NODE_H, borderColor: selected === n.id ? n.branchColor : undefined, ['--node-color' as any]: n.branchColor }}
                onPointerDown={(e) => startNodeDrag(e, n)}
                onClick={(e) => { e.stopPropagation(); if (!dragRef.current) { setSelected(n.id); } }}
                onDoubleClick={(e) => { e.stopPropagation(); if (!ownerEdit) navigate(`/learn/${n.id}`); }}
                onMouseEnter={() => setHovered(n.id)} onMouseLeave={() => setHovered(null)}
                title={n.locked ? `Locked. Master: ${n.prereqs.map((p: string) => byId[p]?.title || p).join(', ')}` : n.title}
              >
                <div className="map-node-top">
                  <span className="map-node-branch" style={{ color: n.branchColor }}><span className="map-node-order">{n.track === 'powerscaling' && n.trackIndex ? `P${String(n.trackIndex).padStart(2, '0')}` : n.track === 'philosophy' && n.trackIndex ? `PH${String(n.trackIndex).padStart(2, '0')}` : n.track === 'metaphysics' && n.trackIndex ? `MT${String(n.trackIndex).padStart(2, '0')}` : String(n.order ?? 0).padStart(2, '0')}</span><CircleDot size={11} /> {n.branch}</span>
                  {status === 'mastered' ? <CheckCircle2 size={15} className="accent-green" /> : n.locked ? <Lock size={14} className="muted" /> : status === 'learning' ? <Target size={14} className="accent-blue" /> : <span className="tiny muted">OPEN</span>}
                </div>
                <div className="map-node-title">{n.title}</div>
                <div className="map-node-status">
                  <span className={`st st-${status}`}>{n.locked ? 'Locked' : status === 'mastered' ? 'Skill Mastered' : status === 'learning' ? 'Still Learning' : 'Not Started'}</span>
                  {n.status === 'draft' && <Badge tone="purple">DRAFT</Badge>}
                  {n.quizScore > 0 && <span className="tiny muted">Quiz {n.quizScore}%</span>}
                </div>
                {showDetail && (
                  <div className="map-node-pop">
                    <div className="map-pop-sub">{n.subtitle}</div>
                    <div className="map-pop-meta">{n.track === 'powerscaling' && n.trackIndex ? `PowerScaler ${String(n.trackIndex).padStart(2, '0')}` : n.track === 'philosophy' && n.trackIndex ? `Philosophy ${String(n.trackIndex).padStart(2, '0')}` : n.track === 'metaphysics' && n.trackIndex ? `Metaphysics ${String(n.trackIndex).padStart(2, '0')}` : `Lesson ${n.order}`} · {n.stepsCount} steps · <span className={`pop-level pop-${n.difficulty}`}>{n.difficulty}</span></div>
                    {(n.prereqs || []).length > 0 && <div className="map-pop-needs">Needs: {n.prereqs.map((p: string) => byId[p]?.title || p).join(', ')}</div>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="map-zoom">
          <button className="icon-btn" onClick={() => setZoom((z) => Math.max(0.3, z / 1.15))} title="Zoom out"><Minus size={16} /></button>
          <span>{Math.round(zoom * 100)}%</span>
          <button className="icon-btn" onClick={() => setZoom((z) => Math.min(2, z * 1.15))} title="Zoom in"><Plus size={16} /></button>
          <button className="icon-btn" onClick={fitView} title="Fit map"><RotateCcw size={15} /></button>
        </div>
        {selectedNode && (
          <div className="map-detail card" onPointerDown={(e) => e.stopPropagation()}>
            <div className="row between"><span className="tiny" style={{ color: selectedNode.branchColor }}>{selectedNode.track === 'powerscaling' && selectedNode.trackIndex ? `POWERSCALER LESSON ${String(selectedNode.trackIndex).padStart(2, '0')}` : selectedNode.track === 'philosophy' && selectedNode.trackIndex ? `PHILOSOPHY LESSON ${String(selectedNode.trackIndex).padStart(2, '0')}` : selectedNode.track === 'metaphysics' && selectedNode.trackIndex ? `METAPHYSICS LESSON ${String(selectedNode.trackIndex).padStart(2, '0')}` : `LESSON ${String(selectedNode.order ?? 0).padStart(2, '0')}`} · {selectedNode.branch.toUpperCase()}</span><button className="icon-btn" onClick={() => setSelected(null)} aria-label="Close lesson details"><X size={14} /></button></div>
            <h3>{selectedNode.title}</h3>
            <p className="small muted">{selectedNode.subtitle || selectedNode.description}</p>
            <div className="row gap-6 wrap">
              <Badge tone={selectedNode.progress === 'mastered' ? 'green' : selectedNode.progress === 'learning' ? 'blue' : 'gray'}>{selectedNode.progress === 'mastered' ? 'Skill Mastered' : selectedNode.progress === 'learning' ? 'Still Learning' : 'Not Started'}</Badge>
              <Badge tone={selectedNode.difficulty === 'beginner' ? 'green' : selectedNode.difficulty === 'intermediate' ? 'gold' : 'red'}>{selectedNode.difficulty}</Badge>
              {(selectedNode.prereqs || []).length > 0 && <Badge tone={selectedNode.locked ? 'red' : 'gray'}>{selectedNode.locked ? 'Locked' : 'Prerequisites met'}</Badge>}
            </div>
            <p className="small muted mt-8">{selectedNode.description}</p>
            <div className="concept-tags">{(selectedNode.concepts || []).slice(0, 6).map((c: string) => <span key={c} className="tag">{c}</span>)}</div>
            {(selectedNode.prereqs || []).length > 0 && <div className="tiny muted">Prerequisites: {selectedNode.prereqs.map((p: string) => byId[p]?.title || p).join(', ')}</div>}
            <div className="row gap-8 wrap mt-12">
              <button className="btn btn-primary grow" onClick={() => navigate(`/learn/${selectedNode.id}`)} disabled={selectedNode.locked}>{selectedNode.locked ? <><Lock size={15} /> Master prerequisites first</> : <><BookOpen size={15} /> Open lesson</>}</button>
              {selectedNode.track === 'powerscaling' && <Link to="/packs/powerscaler" className="btn btn-ghost" title="Open the PowerScaler Pack" aria-label="Open the PowerScaler Pack"><Layers size={15} /></Link>}
              {selectedNode.track === 'philosophy' && PHIL_PACK[selectedNode.branch] && <Link to={`/packs/${PHIL_PACK[selectedNode.branch]}`} className="btn btn-ghost" title={`Open the ${selectedNode.branch} Pack`} aria-label={`Open the ${selectedNode.branch} Pack`}><Layers size={15} /></Link>}
              {selectedNode.track === 'metaphysics' && <Link to="/packs/metaphysics-deep" className="btn btn-ghost" title="Open the Metaphysics Deep Dive Pack" aria-label="Open the Metaphysics Deep Dive Pack"><Layers size={15} /></Link>}
              <button className="btn btn-ghost" onClick={() => focusNode(selectedNode)} title="Center this lesson"><Target size={15} /></button>
            </div>
            {isOwner && settings?.mode === 'owner' && <div className="tiny muted mt-8"><Crown size={11} /> Owner: drag this node to move it. You can preview any lesson regardless of locks.</div>}
          </div>
        )}
        <div className="map-help"><MapIcon size={13} /> Drag to pan · Scroll to zoom · Click a node for details · Double-click to open</div>
      </div>
    </div>
  );
}
