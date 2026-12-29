import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Search, BookmarkPlus, Check, Copy, Languages, Sparkles, X, ArrowRight, Scale, Filter } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get, post, cx, copyText } from '../lib/api';
import { Badge, EmptyState, ErrorBox, Loading, Modal, PageHeader, Tabs } from '../components/UI';

const CAT_ICONS: Record<string, string> = { Fallacies: '⚠', 'Inference Rules': '∴', 'Philosophy & Logic': 'Φ', Powerscaling: '★', 'Argument Examples': '✎' };

export function KnowledgeLibraryPage() {
  const [tab, setTab] = useState<'library' | 'jargon'>('library');
  return (
    <div className="page-content library-page">
      <PageHeader eyebrow="Reference Wing" title="Knowledge Library" subtitle="Searchable explanations, fallacies, inference rules, philosophical concepts, powerscaling terms, and worked argument examples — plus a plain-English jargon translator." actions={<Badge tone="gold"><BookOpen size={13} /> Save anything to My Arguments</Badge>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'library', label: <><BookOpen size={15} /> Library</> }, { value: 'jargon', label: <><Languages size={15} /> Jargon Translator</> }]} />
      {tab === 'library' ? <LibraryTab /> : <JargonTab />}
    </div>
  );
}

function LibraryTab() {
  const { toast } = useApp();
  const [entries, setEntries] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>(['All']);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [open, setOpen] = useState<any>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set());

  const load = async () => {
    setError('');
    try { const d = await get('/api/library'); setEntries(d.entries || []); setCategories(d.categories || ['All']); setTotal(d.total || 0); }
    catch (e: any) { setError(e.message || 'Could not load the library.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return entries.filter((e) => {
      if (cat !== 'All' && e.category !== cat) return false;
      if (!query) return true;
      return `${e.title} ${e.subtitle} ${e.body} ${e.why || ''} ${e.example || ''} ${e.counter || ''} ${(e.tags || []).join(' ')}`.toLowerCase().includes(query);
    });
  }, [entries, q, cat]);
  const counts = useMemo(() => { const m: Record<string, number> = {}; for (const e of entries) m[e.category] = (m[e.category] || 0) + 1; return m; }, [entries]);

  const saveEntry = async (e: any) => {
    try {
      const content = [e.body, e.example ? `Example: ${e.example}` : '', e.why ? `Why it matters: ${e.why}` : '', e.counter ? `Counter / use: ${e.counter}` : ''].filter(Boolean).join('\n\n');
      await post('/api/saved', { type: 'library', title: e.title, content, tags: ['library', e.category, ...(e.tags || []).slice(0, 3)], source: `Knowledge Library · ${e.category}` });
      setSaved((s) => new Set(s).add(e.id)); toast(`“${e.title}” saved to My Arguments.`, 'success');
    } catch (err: any) { toast(err.message || 'Could not save entry.', 'error'); }
  };

  if (loading) return <Loading label="Opening the library…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;

  return (
    <>
      <div className="card library-filter-card">
        <div className="search-box grow"><Search size={16} /><input className="input" placeholder={`Search ${total} entries: validity, straw man, modus ponens, tiering, a priori…`} value={q} onChange={(e) => setQ(e.target.value)} />{q && <button className="icon-btn" onClick={() => setQ('')}><X size={14} /></button>}</div>
        <div className="branch-pills">{categories.map((c) => <button key={c} className={cx('chip', cat === c && 'active')} onClick={() => setCat(c)}>{c !== 'All' && (CAT_ICONS[c] || '◆')} {c} <span className="chip-count">{c === 'All' ? total : (counts[c] || 0)}</span></button>)}</div>
      </div>
      <div className="row between"><span className="small muted">{filtered.length} entr{filtered.length === 1 ? 'y' : 'ies'} shown</span><span className="tiny muted"><Filter size={12} /> Category: {cat}</span></div>
      {filtered.length === 0 && <EmptyState icon="🔎" title="No entries match">Try a shorter word or choose another category.</EmptyState>}
      <div className="library-grid">
        {filtered.map((e) => (
          <article key={e.id} className="card library-card">
            <div className="row between gap-8"><Badge tone={e.category === 'Fallacies' ? 'red' : e.category === 'Inference Rules' ? 'blue' : e.category === 'Powerscaling' ? 'purple' : e.category === 'Argument Examples' ? 'green' : 'gold'}>{CAT_ICONS[e.category] || '◆'} {e.category}</Badge><button className="icon-btn" title="Save to My Arguments" onClick={() => void saveEntry(e)} disabled={saved.has(e.id)}>{saved.has(e.id) ? <Check size={15} className="accent-green" /> : <BookmarkPlus size={15} />}</button></div>
            <h3 className="library-title">{e.title}</h3>
            {e.subtitle && <div className="tiny muted">{e.subtitle}</div>}
            <p className="small muted library-excerpt">{e.body}</p>
            {e.example && <div className="library-example"><span className="tiny muted">EXAMPLE</span><p className="small">{e.example}</p></div>}
            <button className="link-btn mt-8" onClick={() => setOpen(e)}>Read full entry <ArrowRight size={13} /></button>
          </article>
        ))}
      </div>
      <Modal open={Boolean(open)} onClose={() => setOpen(null)} title={open?.title || ''} wide footer={open ? <><button className="btn btn-ghost" onClick={() => setOpen(null)}>Close</button><button className="btn btn-primary" onClick={() => void saveEntry(open)} disabled={saved.has(open.id)}>{saved.has(open.id) ? <Check size={15} /> : <BookmarkPlus size={15} />} {saved.has(open.id) ? 'Saved' : 'Save to My Arguments'}</button></> : null}>
        {open && (
          <div className="entry-detail">
            <div className="row gap-8 wrap"><Badge tone="blue">{open.category}</Badge>{(open.tags || []).slice(0, 5).map((t: string) => <span key={t} className="tag">{t}</span>)}</div>
            {open.subtitle && <div className="small muted mt-8">{open.subtitle}</div>}
            <p className="entry-body">{open.body}</p>
            {open.example && <div className="library-example"><span className="tiny muted">EXAMPLE</span><p className="small">{open.example}</p></div>}
            {open.why && <div className="hassump"><strong className="tiny">WHY IT MATTERS</strong><p className="small">{open.why}</p></div>}
            {open.counter && <div className="fallacy-counter"><strong className="tiny">HOW TO USE IT IN DEBATE</strong><p className="small">{open.counter}</p></div>}
          </div>
        )}
      </Modal>
    </>
  );
}

function JargonTab() {
  const { toast } = useApp();
  const [jargon, setJargon] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [input, setInput] = useState('');
  useEffect(() => { get('/api/tools/jargon').then((d) => setJargon(d.jargon || [])).catch((e) => setError(e.message || 'Could not load jargon.')).finally(() => setLoading(false)); }, []);

  const results = useMemo(() => {
    const q = input.trim().toLowerCase();
    if (!q) return jargon;
    if (/\s/.test(q)) return jargon.filter((j) => q.includes(j.term.toLowerCase()));
    return jargon.filter((j) => j.term.toLowerCase().includes(q) || j.plain.toLowerCase().includes(q) || (j.example || '').toLowerCase().includes(q));
  }, [jargon, input]);
  const isSentence = /\s/.test(input.trim());

  if (loading) return <Loading label="Loading jargon…" />;
  if (error) return <ErrorBox>{error}</ErrorBox>;

  return (
    <div className="jargon-layout">
      <div className="card jargon-input-card">
        <div className="card-head"><div><div className="eyebrow"><Languages size={12} /> Jargon Translator</div><h3>Turn philosophy-speak into plain English</h3></div><Badge tone="blue">{jargon.length} terms</Badge></div>
        <textarea className="input" rows={3} placeholder="Type a term like “a priori”, or paste a sentence like “Her argument is valid but not sound because the premise is contingent.”" value={input} onChange={(e) => setInput(e.target.value)} />
        <div className="row gap-8 mt-8 wrap">
          {['valid', 'sound', 'a priori', 'contingent', 'steelman', 'tier', 'outlier', 'fallacy'].map((t) => <button key={t} className="chip" onClick={() => setInput(t)}>{t}</button>)}
          {input && <button className="chip" onClick={() => setInput('')}>Clear</button>}
        </div>
        <div className="tiny muted mt-8">{isSentence ? `Detected ${results.length} jargon term${results.length === 1 ? '' : 's'} in your sentence.` : `Showing ${results.length} of ${jargon.length} terms. Add a space to switch to sentence detection.`}</div>
      </div>
      <div className="jargon-results">
        {results.length === 0 && <div className="card"><EmptyState icon="🔤" title="No matching jargon">Try a single word, or paste a sentence that contains a known term like “valid”, “sound”, “prior”, “modal”, “tier”, or “steelman”.</EmptyState></div>}
        {results.map((j, i) => (
          <div key={i} className="card jargon-card">
            <div className="between row gap-8"><h3>{j.term}</h3><button className="icon-btn" title="Copy translation" onClick={() => { void copyText(`${j.term}: ${j.plain}${j.example ? ` Example: ${j.example}` : ''}`); toast('Translation copied.', 'success'); }}><Copy size={14} /></button></div>
            <p className="jargon-plain">{j.plain}</p>
            {j.example && <div className="library-example"><span className="tiny muted">EXAMPLE</span><p className="small">{j.example}</p></div>}
          </div>
        ))}
      </div>
    </div>
  );
}
