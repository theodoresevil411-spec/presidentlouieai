import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { History, Search, Play, Pause, SkipBack, SkipForward, RotateCcw, Trash2, Copy, Save, CheckCircle2, ChevronLeft, ChevronRight, ScanSearch, Sparkles, Gavel, Swords, Clock, X, Film, ListTree, Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get, post, del, cx, copyText, formatDate, timeAgo, engineLabel } from '../lib/api';
import { Badge, ConfirmDialog, EmptyState, ErrorBox, Loading, PageHeader, ProgressBar, ScoreRing, Spinner } from '../components/UI';

const KIND_META: Record<string, { label: string; tone: any; icon: any }> = {
  analysis: { label: 'Analysis', tone: 'blue', icon: ScanSearch },
  generation: { label: 'Response', tone: 'red', icon: Sparkles },
  scoring: { label: 'Scorecard', tone: 'gold', icon: Gavel },
};
const FILTERS = [{ id: 'all', label: 'All' }, { id: 'analysis', label: 'Analyses' }, { id: 'generation', label: 'Responses' }, { id: 'scoring', label: 'Scorecards' }];

export function DebateHistoryPage() {
  const { toast, refreshMe } = useApp();
  const [debates, setDebates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replay, setReplay] = useState<{ active: boolean; index: number; playing: boolean }>({ active: false, index: 0, playing: false });
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  const load = async () => {
    setError('');
    try { const d = await get('/api/debates'); setDebates(d.debates || []); } catch (e: any) { setError(e.message || 'Could not load debate history.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const filtered = useMemo(() => debates.filter((d) => (kind === 'all' || d.kind === kind) && (!q.trim() || `${d.title} ${d.topic || ''} ${d.inputText || ''}`.toLowerCase().includes(q.toLowerCase().trim()))), [debates, kind, q]);
  const selected = debates.find((d) => d.id === selectedId) || null;
  const counts = useMemo(() => { const m: Record<string, number> = { all: debates.length }; for (const d of debates) m[d.kind] = (m[d.kind] || 0) + 1; return m; }, [debates]);

  const generationSections = selected?.kind === 'generation' ? (selected.result?.sections || []) : [];
  const totalFrames = generationSections.length;
  useEffect(() => {
    if (!replay.active || !replay.playing || !totalFrames) return;
    const t = window.setInterval(() => setReplay((p) => { if (!p.active) return p; if (p.index >= totalFrames) return { ...p, playing: false }; return { ...p, index: p.index + 1 }; }), 2200);
    return () => window.clearInterval(t);
  }, [replay.active, replay.playing, totalFrames]);

  const openDebate = (d: any) => {
    if (selectedId === d.id) { setSelectedId(null); return; }
    setSelectedId(d.id); setReplay({ active: false, index: 0, playing: false }); setSavedId(null);
    try { const full = d.kind === 'generation' ? d.result?.sections || [] : []; void fetch(`/api/debates/${d.id}`, { credentials: 'include' }).then((r) => r.json()).then((j) => { if (j.debate) setDebates((prev) => prev.map((x) => x.id === j.debate.id ? j.debate : x)); }).catch(() => { void full; }); } catch { /* ignore */ }
    setTimeout(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80);
  };
  const startReplay = () => {
    if (!totalFrames) { toast('This response has no sections to replay.', 'info'); return; }
    setReplay({ active: true, index: 0, playing: true });
    setTimeout(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };
  const removeDebate = async () => {
    const target = deleteTarget; setDeleteTarget(null); if (!target) return;
    try { await del(`/api/debates/${target.id}`); if (selectedId === target.id) setSelectedId(null); toast('Deleted from debate history.', 'success'); void load(); void refreshMe(); }
    catch (e: any) { toast(e.message || 'Could not delete entry.', 'error'); }
  };
  const copyDebate = (d: any) => {
    let text = `${d.title}\n${formatDate(d.createdAt)}\n\nInput:\n${d.inputText}\n\n`;
    const r = d.result || {};
    if (d.kind === 'generation') text += (r.sections || []).map((s: any) => `${s.title}\n${s.content}`).join('\n\n');
    else if (d.kind === 'analysis') text += `Strength: ${r.strength?.score}/100 (${r.strength?.grade})\nValidity: ${r.validity?.label}\nSoundness: ${r.soundness?.label}\nPremises:\n${(r.structure?.premises || []).map((p: any) => `${p.id}: ${p.text}`).join('\n')}\nConclusion: ${r.structure?.conclusion}\nFallacies: ${(r.fallacies || []).map((f: any) => f.name).join(', ') || 'none detected'}`;
    else if (d.kind === 'scoring') text += `Overall: ${r.overall}/100 (${r.grade}) — ${r.verdict}\n${(r.categories || []).map((c: any) => `${c.label}: ${c.score}`).join('\n')}`;
    void copyText(text); toast('Copied to clipboard.', 'success');
  };
  const saveDebate = async (d: any) => {
    const r = d.result || {};
    let content = '';
    if (d.kind === 'generation') content = (r.sections || []).map((s: any) => `${s.title}\n${s.content}`).join('\n\n');
    else if (d.kind === 'analysis') content = `Input: ${d.inputText}\n\nClaim: ${r.dna?.claim || r.structure?.conclusion}\nStrength: ${r.strength?.score}/100 (${r.strength?.grade})\nValidity: ${r.validity?.label}\nSoundness: ${r.soundness?.label}\nFallacies: ${(r.fallacies || []).map((f: any) => f.name).join(', ') || 'none detected'}`;
    else content = `Overall: ${r.overall}/100 (${r.grade}) — ${r.verdict}\n\n${(r.categories || []).map((c: any) => `${c.label}: ${c.score} — ${c.reason}`).join('\n')}`;
    try { await post('/api/saved', { type: d.kind === 'generation' ? 'response' : 'note', title: d.title, content, tags: ['history', d.kind], source: 'Debate History' }); setSavedId(d.id); toast('Saved to My Arguments.', 'success'); }
    catch (e: any) { toast(e.message || 'Could not save.', 'error'); }
  };

  if (loading) return <div className="page-content"><Loading label="Loading debate history…" /></div>;
  if (error) return <div className="page-content"><ErrorBox onRetry={() => void load()}>{error}</ErrorBox></div>;

  return (
    <div className="page-content history-page">
      <PageHeader eyebrow="Record Book" title="Debate History" subtitle="Every analysis, generated response, scorecard, and practice bout result is saved here. Use Debate Replay to walk through a response one section at a time." actions={<Badge tone="blue"><History size={13} /> {debates.length} saved records</Badge>} />
      <div className="card library-filter-card">
        <div className="search-box grow"><Search size={16} /><input className="input" placeholder="Search history by title, topic, or text…" value={q} onChange={(e) => setQ(e.target.value)} />{q && <button className="icon-btn" onClick={() => setQ('')}><X size={14} /></button>}</div>
        <div className="branch-pills">{FILTERS.map((f) => <button key={f.id} className={cx('chip', kind === f.id && 'active')} onClick={() => setKind(f.id)}>{f.label} <span className="chip-count">{counts[f.id] || 0}</span></button>)}</div>
      </div>
      <div className="row gap-8 wrap quick-links"><Link to="/analyzer" className="btn btn-ghost btn-sm"><ScanSearch size={14} /> New analysis</Link><Link to="/generator" className="btn btn-ghost btn-sm"><Sparkles size={14} /> New response</Link><Link to="/analyzer?tab=score" className="btn btn-ghost btn-sm"><Gavel size={14} /> New scorecard</Link><Link to="/practice" className="btn btn-ghost btn-sm"><Swords size={14} /> Practice Arena</Link></div>
      {filtered.length === 0 && <div className="card"><EmptyState icon="🗂️" title={debates.length ? 'No records match those filters' : 'No debate history yet'} action={<Link to="/analyzer" className="btn btn-primary">Open Debate Analyzer</Link>}>{debates.length ? 'Clear the search or pick another type.' : 'Analyze an argument, generate a response, or score a speech. Your results will appear here, saved across web and desktop.'}</EmptyState></div>}
      <div className="history-layout">
        <div className="history-list">
          {filtered.map((d) => {
            const meta = KIND_META[d.kind] || KIND_META.analysis; const Icon = meta.icon; const active = selectedId === d.id;
            return (
              <button key={d.id} className={cx('card history-row', active && 'active')} onClick={() => openDebate(d)}>
                <span className={`history-ico tone-${meta.tone}`}><Icon size={18} /></span>
                <div className="grow min0">
                  <div className="row gap-6 wrap"><Badge tone={meta.tone}>{meta.label}</Badge>{d.score !== null && d.score !== undefined && <span className="tiny muted">Score {d.score}</span>}<span className="tiny muted">{timeAgo(d.createdAt)}</span></div>
                  <strong className="small block ellipsis mt-4">{d.title}</strong>
                  <div className="tiny muted ellipsis">{d.topic ? `${d.topic} · ` : ''}{String(d.inputText || '').slice(0, 110)}</div>
                </div>
                <ChevronRight size={16} className="muted" />
              </button>
            );
          })}
        </div>

        {selected && (
          <div className="card history-detail" ref={detailRef}>
            <div className="row between gap-8 wrap"><div className="row gap-8"><Badge tone={(KIND_META[selected.kind] || KIND_META.analysis).tone}>{(KIND_META[selected.kind] || KIND_META.analysis).label}</Badge><span className="tiny muted">{formatDate(selected.createdAt, true)}</span></div><button className="icon-btn" onClick={() => setSelectedId(null)} title="Close detail"><X size={16} /></button></div>
            <h2>{selected.title}</h2>
            {selected.result?.engine && <div className="tiny muted mb-6">Engine: {engineLabel(selected.result.engine)}{selected.result.mode ? ` · Format: ${selected.result.mode}` : ''}</div>}
            <div className="history-input"><div className="eyebrow">Input</div><p className="small">{selected.inputText}</p></div>
            <div className="row gap-8 wrap mb-12">
              <button className="btn btn-ghost btn-sm" onClick={() => copyDebate(selected)}><Copy size={14} /> Copy</button>
              <button className="btn btn-ghost btn-sm" onClick={() => void saveDebate(selected)} disabled={savedId === selected.id}>{savedId === selected.id ? <CheckCircle2 size={14} /> : <Save size={14} />} {savedId === selected.id ? 'Saved' : 'Save to My Arguments'}</button>
              {selected.kind === 'generation' && <button className="btn btn-primary btn-sm" onClick={startReplay}><Film size={14} /> Debate Replay</button>}
              {selected.kind === 'analysis' && <button className="btn btn-primary btn-sm" onClick={() => { sessionStorage.setItem('louie:rebuttal-input', selected.inputText || ''); window.location.href = '/generator'; }}><Sparkles size={14} /> Rebut this argument</button>}
              <button className="btn btn-ghost btn-sm danger-hover" onClick={() => setDeleteTarget(selected)}><Trash2 size={14} /> Delete</button>
            </div>
            <DetailBody debate={selected} replay={replay} setReplay={setReplay} totalFrames={totalFrames} sections={generationSections} />
          </div>
        )}
      </div>
      <ConfirmDialog open={Boolean(deleteTarget)} title="Delete this history record?" message="This analysis, response, or scorecard will be removed permanently. Saved copies in My Arguments are not affected." confirmLabel="Delete record" danger onConfirm={() => void removeDebate()} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}

function DetailBody({ debate, replay, setReplay, totalFrames, sections }: { debate: any; replay: any; setReplay: any; totalFrames: number; sections: any[] }) {
  const { toast } = useApp();
  const r = debate.result || {};
  if (debate.kind === 'generation') {
    const visible = replay.active ? sections.slice(0, replay.index) : sections;
    return (
      <div className="replay-box">
        {replay.active && (
          <div className="replay-bar">
            <button className="btn btn-ghost btn-sm" onClick={() => setReplay({ active: false, index: 0, playing: false })}><X size={14} /> Exit replay</button>
            <button className="icon-btn" onClick={() => setReplay((p: any) => ({ ...p, playing: false, index: Math.max(0, p.index - 1) }))} disabled={replay.index === 0} title="Previous"><SkipBack size={16} /></button>
            <button className="btn btn-primary btn-sm" onClick={() => { if (replay.playing) setReplay((p: any) => ({ ...p, playing: false })); else setReplay((p: any) => ({ ...p, index: p.index >= totalFrames ? 0 : p.index, playing: true })); }}>{replay.playing ? <Pause size={14} /> : <Play size={14} />} {replay.playing ? 'Pause' : 'Play'}</button>
            <button className="icon-btn" onClick={() => setReplay((p: any) => ({ ...p, playing: false, index: Math.min(totalFrames, p.index + 1) }))} disabled={replay.index >= totalFrames} title="Next"><SkipForward size={16} /></button>
            <input className="replay-slider" type="range" min={0} max={totalFrames} value={replay.index} onChange={(e) => setReplay((p: any) => ({ ...p, index: Number(e.target.value), playing: false }))} />
            <span className="tiny muted nowrap">{replay.index} / {totalFrames} sections</span>
          </div>
        )}
        {replay.active && <div className="replay-progress-label"><Volume2 size={13} /> Rebuilding the answer section by section. The original input stays visible above.</div>}
        {visible.map((s: any, i: number) => (
          <div key={i} className={cx('card response-section replay-section', replay.active && i === replay.index - 1 && 'current')}>
            <div className="between row gap-8"><div className="row gap-8"><span className="section-no">{i + 1}</span><h3>{s.title}</h3></div><button className="icon-btn" title="Copy section" onClick={() => { void copyText(`${s.title}\n${s.content}`); toast('Section copied.', 'success'); }}><Copy size={14} /></button></div>
            <div className="section-body">{String(s.content || '').split('\n').map((line: string, j: number) => <p key={j} className="small">{line}</p>)}</div>
          </div>
        ))}
        {replay.active && visible.length === 0 && <div className="replay-wait"><Play size={18} /><span className="small muted">Press Play to reveal the first section, or use Next. Each step adds one part of the response.</span></div>}
        {replay.active && visible.length < sections.length && <div className="tiny muted">Next: {sections[visible.length]?.title}</div>}
        {!replay.active && sections.length === 0 && <div className="muted small">No sections stored.</div>}
      </div>
    );
  }
  if (debate.kind === 'analysis') {
    return (
      <div className="history-analysis">
        <div className="row gap-12 wrap"><ScoreRing score={r.strength?.score || 0} size={86} label={`Grade ${r.strength?.grade || '—'}`} /><div className="grow"><div className="row gap-6 wrap"><Badge tone={r.validity?.verdict === 'valid' ? 'green' : r.validity?.verdict === 'invalid' ? 'red' : 'gold'}>{r.validity?.label || 'Validity undetermined'}</Badge><Badge tone={r.soundness?.verdict === 'sound' ? 'green' : r.soundness?.verdict === 'unsound' ? 'red' : 'gold'}>{r.soundness?.label || 'Soundness undetermined'}</Badge></div><p className="small muted mt-6">{r.strength?.summary}</p></div></div>
        <div className="history-section"><div className="eyebrow"><ListTree size={12} /> Premises and conclusion</div>{(r.structure?.premises || []).map((p: any, i: number) => <div key={i} className="premise-item"><span className="premise-id">{p.id || `P${i + 1}`}</span><span className="small grow">{p.text}</span>{p.supported ? <Badge tone="green">support</Badge> : <Badge tone="gold">asserted</Badge>}</div>)}<div className="premise-item conclusion"><span className="premise-id">C</span><span className="small strong grow">{r.structure?.conclusion || '—'}</span></div></div>
        {(r.fallacies || []).length > 0 && <div className="history-section"><div className="eyebrow">Fallacies</div>{r.fallacies.map((f: any, i: number) => <div key={i} className="mini-issue"><Badge tone="red">{f.name}</Badge>{f.evidence && <div className="small muted mt-4">“{f.evidence}”</div>}<div className="tiny muted">{f.why}</div></div>)}</div>}
        {(r.hiddenAssumptions || []).length > 0 && <div className="history-section"><div className="eyebrow">Hidden assumptions</div>{r.hiddenAssumptions.slice(0, 3).map((h: any, i: number) => <div key={i} className="tiny muted mt-4">• {h.assumption || h}</div>)}</div>}
      </div>
    );
  }
  if (debate.kind === 'scoring') {
    return (
      <div className="history-analysis">
        <div className="row gap-12 wrap"><ScoreRing score={r.overall || 0} size={90} label={`Grade ${r.grade || '—'}`} /><div className="grow"><h3>{r.verdict || 'Scorecard'}</h3><div className="tiny muted">{debate.topic ? `Motion: ${debate.topic}` : ''}</div></div></div>
        <div className="category-grid compact mt-12">{(r.categories || []).map((c: any) => <div key={c.key || c.label} className="cat-row"><div className="between row"><strong className="small">{c.label}</strong><span className={cx('cat-score', c.score >= 80 ? 'green' : c.score >= 60 ? 'gold' : 'red')}>{c.score}</span></div><ProgressBar value={c.score} tone={c.score >= 80 ? 'green' : c.score >= 60 ? 'gold' : 'red'} height={5} /><div className="tiny muted mt-4">{c.reason}</div></div>)}</div>
        <div className="analysis-grid three mt-12"><div><div className="eyebrow">Strengths</div>{(r.strengths || []).map((s: any, i: number) => <div key={i} className="tiny mt-4"><CheckCircle2 size={12} className="accent-green" /> {s.note || s.category || s}</div>)}</div><div><div className="eyebrow">Weaknesses</div>{(r.weaknesses || []).map((s: any, i: number) => <div key={i} className="tiny mt-4">• {s.note || s.category || s}</div>)}</div><div><div className="eyebrow">Recommendations</div>{(r.recommendations || []).map((s: any, i: number) => <div key={i} className="tiny mt-4">• {s.tip || s.category || s}</div>)}</div></div>
      </div>
    );
  }
  return <div className="muted small">No preview available for this record type.</div>;
}
