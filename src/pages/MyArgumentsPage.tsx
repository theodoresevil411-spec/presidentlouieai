import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  FolderOpen, Plus, Search, Copy, Trash2, Pencil, Save, CheckCircle2, X, Send, Sparkles, Calculator, GitBranch, Download, FileJson, FileText, FileSpreadsheet, ArrowRight, Scale, AlertTriangle, BookmarkPlus, ClipboardList, ListChecks, RefreshCw, ExternalLink, Upload, Info,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get, post, put, del, cx, copyText, formatDate, engineLabel } from '../lib/api';
import { buildTruthTable } from '../lib/logic';
import { Badge, ConfirmDialog, EmptyState, ErrorBox, Field, Loading, Modal, PageHeader, ProgressBar, ScoreRing, Segmented, Spinner, Tabs } from '../components/UI';

const TABS = [
  { id: 'saved', label: 'Saved Items', icon: FolderOpen },
  { id: 'builder', label: 'Argument Builder', icon: GitBranch },
  { id: 'logic', label: 'Logic Playground', icon: Calculator },
  { id: 'crossexam', label: 'Cross-Examination', icon: ListChecks },
  { id: 'export', label: 'Export Center', icon: Download },
];
const TYPE_TONE: Record<string, any> = { argument: 'blue', note: 'gold', response: 'purple', library: 'green', plan: 'red' };

export function MyArgumentsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'saved') as string;
  return (
    <div className="page-content arguments-page">
      <PageHeader eyebrow="Workspace" title="My Arguments" subtitle="Your saved arguments, notes, responses, and diagrams — plus the Argument Builder, Logic Playground, Cross-Examination Generator, and Export Center." actions={<Badge tone="blue"><FolderOpen size={13} /> Everything saved to your account</Badge>} />
      <Tabs value={tab} onChange={(t) => setParams(t === 'saved' ? {} : { tab: t })} tabs={TABS.map((t) => ({ value: t.id, label: <><t.icon size={14} /> {t.label}</> }))} />
      {tab === 'saved' && <SavedTab />}
      {tab === 'builder' && <BuilderTab />}
      {tab === 'logic' && <LogicTab />}
      {tab === 'crossexam' && <CrossExamTab />}
      {tab === 'export' && <ExportTab />}
    </div>
  );
}

function SavedTab() {
  const { toast, refreshMe } = useApp();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [modal, setModal] = useState<{ open: boolean; mode: 'new' | 'edit'; id?: string; title: string; type: string; content: string; tags: string }>({ open: false, mode: 'new', title: '', type: 'argument', content: '', tags: '' });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = async () => {
    setError('');
    try { const d = await get('/api/saved'); setItems(d.items || []); } catch (e: any) { setError(e.message || 'Could not load saved items.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const filtered = useMemo(() => items.filter((i) => (type === 'all' || i.type === type) && (!q.trim() || `${i.title} ${i.content} ${(i.tags || []).join(' ')}`.toLowerCase().includes(q.toLowerCase().trim()))), [items, q, type]);
  const counts = useMemo(() => { const m: Record<string, number> = { all: items.length }; for (const i of items) m[i.type] = (m[i.type] || 0) + 1; return m; }, [items]);

  const openNew = () => setModal({ open: true, mode: 'new', title: '', type: 'argument', content: '', tags: '' });
  const openEdit = (i: any) => setModal({ open: true, mode: 'edit', id: i.id, title: i.title, type: i.type, content: i.content, tags: (i.tags || []).join(', ') });
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!modal.title.trim() || !modal.content.trim()) { toast('Title and content are required.', 'info'); return; }
    setSaving(true);
    const tags = modal.tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8);
    try {
      if (modal.mode === 'new') await post('/api/saved', { type: modal.type, title: modal.title, content: modal.content, tags, source: 'My Arguments' });
      else await put(`/api/saved/${modal.id}`, { title: modal.title, content: modal.content, tags });
      setModal((m) => ({ ...m, open: false })); toast(modal.mode === 'new' ? 'Saved to My Arguments.' : 'Item updated.', 'success'); void load(); void refreshMe();
    } catch (err: any) { toast(err.message || 'Could not save item.', 'error'); } finally { setSaving(false); }
  };
  const remove = async () => {
    const target = deleteTarget; setDeleteTarget(null); if (!target) return;
    try { await del(`/api/saved/${target.id}`); toast(`Deleted “${target.title}”.`, 'success'); void load(); void refreshMe(); } catch (e: any) { toast(e.message || 'Could not delete item.', 'error'); }
  };

  return (
    <>
      <div className="card library-filter-card">
        <div className="search-box grow"><Search size={16} /><input className="input" placeholder="Search your saved arguments, notes, and responses…" value={q} onChange={(e) => setQ(e.target.value)} />{q && <button className="icon-btn" onClick={() => setQ('')}><X size={14} /></button>}</div>
        <div className="branch-pills">{[['all', 'All'], ['argument', 'Arguments'], ['note', 'Notes'], ['response', 'Responses'], ['library', 'Library'], ['plan', 'Plans']].map(([id, label]) => <button key={id} className={cx('chip', type === id && 'active')} onClick={() => setType(id)}>{label} <span className="chip-count">{counts[id] || 0}</span></button>)}</div>
        <button className="btn btn-primary" onClick={openNew}><Plus size={15} /> New item</button>
      </div>
      {loading ? <Loading label="Loading saved items…" /> : error ? <ErrorBox onRetry={() => void load()}>{error}</ErrorBox> : filtered.length === 0 ? (
        <div className="card"><EmptyState icon="📁" title={items.length ? 'Nothing matches those filters' : 'Your argument folder is empty'} action={<button className="btn btn-primary" onClick={openNew}><Plus size={15} /> Write your first argument</button>}>{items.length ? 'Clear the search or choose another type.' : 'Save analyses, responses, notes, and library entries — or build a structured argument in the Argument Builder tab.'}</EmptyState></div>
      ) : (
        <div className="saved-grid">
          {filtered.map((i) => (
            <article key={i.id} className="card saved-card">
              <div className="row between gap-8"><Badge tone={TYPE_TONE[i.type] || 'gray'}>{i.type.toUpperCase()}</Badge><span className="tiny muted">{formatDate(i.updatedAt)}</span></div>
              <h3>{i.title}</h3>
              <div className={cx('saved-content small', expanded === i.id && 'open')}>{i.content}</div>
              {(i.tags || []).length > 0 && <div className="concept-tags">{(i.tags || []).map((t: string) => <span key={t} className="tag">{t}</span>)}</div>}
              <div className="row between gap-6 mt-8">
                <div className="row gap-4"><button className="btn btn-ghost btn-xs" onClick={() => setExpanded((x) => x === i.id ? null : i.id)}>{expanded === i.id ? 'Show less' : 'Read more'}</button>{i.source && <span className="tiny muted">from {i.source}</span>}</div>
                <div className="row gap-2"><button className="icon-btn" title="Copy" onClick={() => { void copyText(`${i.title}\n\n${i.content}`); toast('Copied.', 'success'); }}><Copy size={14} /></button><button className="icon-btn" title="Edit" onClick={() => openEdit(i)}><Pencil size={14} /></button><button className="icon-btn danger-hover" title="Delete" onClick={() => setDeleteTarget(i)}><Trash2 size={14} /></button></div>
              </div>
            </article>
          ))}
        </div>
      )}
      <Modal open={modal.open} onClose={() => setModal((m) => ({ ...m, open: false }))} title={modal.mode === 'new' ? 'New saved item' : 'Edit saved item'} footer={<><button className="btn btn-ghost" onClick={() => setModal((m) => ({ ...m, open: false }))}>Cancel</button><button className="btn btn-primary" form="saved-form" type="submit" disabled={saving}>{saving ? <Spinner size={15} /> : <Save size={15} />} Save</button></>}>
        <form id="saved-form" className="stack gap-10" onSubmit={save}>
          <div className="form-row two">
            <Field label="Title" required><input className="input" value={modal.title} onChange={(e) => setModal((m) => ({ ...m, title: e.target.value }))} maxLength={120} required /></Field>
            <Field label="Type"><select className="input" value={modal.type} disabled={modal.mode === 'edit'} onChange={(e) => setModal((m) => ({ ...m, type: e.target.value }))}><option value="argument">Argument</option><option value="note">Note</option><option value="response">Response</option><option value="plan">Plan</option><option value="library">Library</option></select></Field>
          </div>
          <Field label="Content" required><textarea className="input" rows={9} value={modal.content} onChange={(e) => setModal((m) => ({ ...m, content: e.target.value }))} required /></Field>
          <Field label="Tags" hint="Comma-separated, up to 8 tags."><input className="input" value={modal.tags} onChange={(e) => setModal((m) => ({ ...m, tags: e.target.value }))} placeholder="logic, free speech, round 2" /></Field>
        </form>
      </Modal>
      <ConfirmDialog open={Boolean(deleteTarget)} title={`Delete “${deleteTarget?.title || ''}”?`} message="This saved item will be removed permanently. This cannot be undone." confirmLabel="Delete" danger onConfirm={() => void remove()} onCancel={() => setDeleteTarget(null)} />
    </>
  );
}

function BuilderTab() {
  const { toast, config } = useApp();
  const navigate = useNavigate();
  const [claim, setClaim] = useState('');
  const [premises, setPremises] = useState<string[]>(['', '']);
  const [useAI, setUseAI] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [test, setTest] = useState<any>(null);
  const [title, setTitle] = useState('');
  const filled = premises.map((p) => p.trim()).filter(Boolean);
  const built = useMemo(() => { const lines = filled.map((p, i) => `P${i + 1}: ${p}`); if (claim.trim()) lines.push(`C: Therefore, ${claim.trim()}`); return lines.join('\n'); }, [filled, claim]);
  const updatePremise = (idx: number, val: string) => setPremises((prev) => prev.map((p, i) => i === idx ? val : p));

  const runTest = async () => {
    if (filled.length === 0 || claim.trim().length < 3) { setError('Add at least one premise and a conclusion before testing.'); return; }
    setBusy(true); setError('');
    try { const res = await post('/api/debate/analyze', { text: built, mode: 'premises', useAI: useAI && config?.ai?.enabled !== false && config?.ai?.available !== false }); setTest(res); }
    catch (e: any) { setError(e.message || 'Could not test the argument.'); } finally { setBusy(false); }
  };
  const saveArgument = async () => {
    if (filled.length === 0 || claim.trim().length < 3) { toast('Add a premise and a conclusion first.', 'info'); return; }
    try {
      await post('/api/saved', { type: 'argument', title: title.trim() || claim.trim().slice(0, 80), content: `${built}${test?.analysis?.strength ? `\n\n---\nStrength: ${test.analysis.strength.score}/100 (${test.analysis.strength.grade})\nValidity: ${test.analysis.validity?.label || '—'}\nSoundness: ${test.analysis.soundness?.label || '—'}` : ''}`, tags: ['built-argument'], source: 'Argument Builder' });
      toast('Argument saved to Saved Items.', 'success');
    } catch (e: any) { toast(e.message || 'Could not save argument.', 'error'); }
  };
  const sendToGenerator = () => { if (!built) return; sessionStorage.setItem('louie:rebuttal-input', built); navigate('/generator'); };
  const a = test?.analysis;

  return (
    <div className="builder-layout">
      <div className="card">
        <div className="card-head"><div><div className="eyebrow"><GitBranch size={12} /> Argument Builder</div><h3>Build a clean argument, premise by premise</h3></div><button className="btn btn-ghost btn-sm" onClick={() => { setClaim('All mammals are mortal.'); setPremises(['Socrates is a mammal.', 'Mammals are mortal beings.']); setTest(null); }}>Load example</button></div>
        <label className="field"><span className="field-label">Title (optional)</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Socrates is mortal — practice case" /></label>
        <div className="builder-premises">
          {premises.map((p, i) => (
            <div key={i} className="builder-premise"><span className="premise-id">P{i + 1}</span><input className="input" value={p} placeholder={i === 0 ? 'First premise…' : i === 1 ? 'Second premise…' : 'Another premise…'} onChange={(e) => updatePremise(i, e.target.value)} /><button className="icon-btn danger-hover" disabled={premises.length <= 1} onClick={() => setPremises((prev) => prev.filter((_, j) => j !== i))} title="Remove premise"><X size={15} /></button></div>
          ))}
          <button className="btn btn-ghost btn-sm" onClick={() => setPremises((prev) => [...prev, ''])}><Plus size={14} /> Add premise</button>
        </div>
        <label className="field mt-12"><span className="field-label">Conclusion</span><div className="conclusion-input"><span className="premise-id conclusion-id">C</span><span className="small muted nowrap">Therefore,</span><input className="input" value={claim} onChange={(e) => setClaim(e.target.value)} placeholder="the conclusion you want to establish…" /></div></label>
        <div className="builder-preview"><div className="eyebrow">Your argument</div><pre>{built || 'P1: …\nP2: …\nC: Therefore, …'}</pre></div>
        {error && <ErrorBox>{error}</ErrorBox>}
        <div className="row gap-8 wrap mt-12">
          <button className="btn btn-primary" onClick={() => void runTest()} disabled={busy}>{busy ? <Spinner size={15} /> : <Scale size={15} />} Test with Analyzer</button>
          <button className="btn btn-ghost" onClick={() => void saveArgument()}><Save size={15} /> Save argument</button>
          <button className="btn btn-ghost" onClick={sendToGenerator} disabled={!built}>Rebuttal practice <ArrowRight size={14} /></button>
          {config?.ai?.enabled !== false && config?.ai?.available !== false && <label className="toggle-inline tiny"><input type="checkbox" checked={useAI} onChange={(e) => setUseAI(e.target.checked)} /> AI enhancement on test</label>}
        </div>
      </div>
      <div className="card">
        <div className="card-head"><div><div className="eyebrow">Live check</div><h3>Analyzer verdict</h3></div>{test && <Badge tone="purple">{engineLabel(test.engine)}</Badge>}</div>
        {!test && !busy && <EmptyState icon="⚖️" title="Test your structure">Add premises and a conclusion, then press <b>Test with Analyzer</b> to check validity, hidden assumptions, and fallacies.</EmptyState>}
        {busy && <div className="loading-block"><Spinner size={22} /><span>Checking your argument…</span></div>}
        {a && (
          <div className="builder-result">
            <div className="row gap-12"><ScoreRing score={a.strength?.score || 0} size={86} label={`Grade ${a.strength?.grade || '—'}`} /><div className="grow"><Badge tone={a.validity?.verdict === 'valid' ? 'green' : a.validity?.verdict === 'invalid' ? 'red' : 'gold'}>{a.validity?.label || 'Validity undetermined'}</Badge><p className="small muted mt-4">{a.strength?.summary}</p></div></div>
            <div className="mini-issue"><strong className="small">Soundness: {a.soundness?.label}</strong><div className="tiny muted">{a.soundness?.explanation}</div></div>
            {a.formal && <div className="mini-issue"><strong className="small">Formal form: {a.formal.form}</strong><div className="tiny muted">{a.formal.explanation}</div></div>}
            {(a.fallacies || []).length > 0 ? <div><div className="eyebrow mt-8">Fallacies detected</div>{a.fallacies.map((f: any, i: number) => <div key={i} className="mini-issue"><Badge tone="red">{f.name}</Badge><div className="tiny muted mt-4">{f.why}</div></div>)}</div> : <div className="tiny muted mt-8"><CheckCircle2 size={12} className="accent-green" /> No named fallacies detected by the local rules.</div>}
            {(a.hiddenAssumptions || []).length > 0 && <div><div className="eyebrow mt-8">Hidden assumptions</div>{a.hiddenAssumptions.slice(0, 3).map((h: any, i: number) => <div key={i} className="tiny muted mt-4">• {h.assumption}{h.challenge ? ` — Ask: ${h.challenge}` : ''}</div>)}</div>}
            {(a.unsupportedAssertions || []).length > 0 && <div><div className="eyebrow mt-8">Needs support</div>{a.unsupportedAssertions.map((u: any, i: number) => <div key={i} className="tiny muted mt-4">• {u.premise}: “{u.text}”</div>)}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

const LOGIC_EXAMPLES = [
  { label: 'Modus Ponens (tautology)', expr: '((P -> Q) & P) -> Q' },
  { label: 'Affirming the Consequent (not valid)', expr: '((P -> Q) & Q) -> P' },
  { label: 'Modus Tollens (tautology)', expr: '((P -> Q) & ~Q) -> ~P' },
  { label: 'Law of Excluded Middle', expr: 'P | ~P' },
  { label: 'De Morgan (equivalence)', expr: '~(P & Q) <-> (~P | ~Q)' },
  { label: 'Contradiction', expr: 'P & ~P' },
];

function LogicTab() {
  const [expr, setExpr] = useState('((P -> Q) & P) -> Q');
  const table = useMemo(() => buildTruthTable(expr), [expr]);
  return (
    <div className="logic-layout">
      <div className="card">
        <div className="card-head"><div><div className="eyebrow"><Calculator size={12} /> Logic Playground</div><h3>Propositional truth-table machine</h3></div><Badge tone="blue">Runs in your browser</Badge></div>
        <p className="small muted">Type a propositional formula. Letters are propositions (P, Q, R). Operators: <code>~</code> or <code>!</code> NOT · <code>&amp;</code> AND · <code>|</code> OR · <code>^</code> XOR · <code>-&gt;</code> IMPLIES · <code>&lt;-&gt;</code> IFF. Parentheses are your friend.</p>
        <label className="field mt-8"><span className="field-label">Formula</span><input className={cx('input formula-input', !table.ok && 'invalid')} value={expr} onChange={(e) => setExpr(e.target.value)} placeholder="(P -> Q) & P -> Q" spellCheck={false} autoCapitalize="characters" /></label>
        <div className="row gap-8 wrap">{LOGIC_EXAMPLES.map((ex) => <button key={ex.label} className="chip" onClick={() => setExpr(ex.expr)}>{ex.label}</button>)}</div>
        {!table.ok && <div className="logic-error"><AlertTriangle size={14} /> {table.error}</div>}
        {table.ok && (
          <div className="logic-result">
            <div className="row gap-8 wrap"><Badge tone={table.classification === 'Tautology' ? 'green' : table.classification === 'Contradiction' ? 'red' : 'gold'}>{table.classification?.toUpperCase()}</Badge><span className="tiny muted">{table.vars.length} variable{table.vars.length === 1 ? '' : 's'} · {table.rows.length} row{table.rows.length === 1 ? '' : 's'}</span></div>
            <p className="small muted mt-8">{table.classification === 'Tautology' ? 'True under every possible assignment. As an inference form, the corresponding argument pattern is valid.' : table.classification === 'Contradiction' ? 'False under every assignment. No possible case makes this formula true.' : 'True in some rows and false in others. If you expected a valid inference form, look for a row where the premises are true and the conclusion false.'}</p>
          </div>
        )}
      </div>
      <div className="card">
        <div className="card-head"><div><div className="eyebrow">Truth table</div><h3>{table.ok ? 'Every possible case' : 'Waiting for a valid formula'}</h3></div></div>
        {!table.ok ? <EmptyState icon="🧮" title="Fix the formula to build the table">{table.error}</EmptyState> : (
          <div className="table-scroll">
            <table className="truth-table">
              <thead><tr>{table.vars.map((v) => <th key={v}>{v}</th>)}<th className="result-col">{expr.trim()}</th></tr></thead>
              <tbody>
                {table.rows.map((row, i) => (
                  <tr key={i} className={row.result ? 'row-true' : 'row-false'}>{table.vars.map((v) => <td key={v}>{row.values[v] ? 'T' : 'F'}</td>)}<td className={cx('result-col', row.result ? 'true' : 'false')}>{row.result ? 'T' : 'F'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="tiny muted mt-8">T = true, F = false. Rows are in binary counting order. This playground evaluates propositional (truth-functional) logic only; predicate, modal, and quantifier arguments need the Analyzer or a full proof system.</div>
      </div>
    </div>
  );
}

function CrossExamTab() {
  const { config, toast } = useApp();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const [useAI, setUseAI] = useState(config?.ai?.enabled !== false && config?.ai?.available !== false);
  const [saved, setSaved] = useState(false);
  const run = async () => {
    if (text.trim().length < 10) { setError('Paste the opponent’s argument (at least 10 characters).'); return; }
    setBusy(true); setError(''); setResult(null); setSaved(false);
    try { const res = await post('/api/debate/generate', { text, mode: 'cross-examination', speedBlitz: false, useAI: useAI && config?.ai?.enabled !== false && config?.ai?.available !== false }); setResult(res); }
    catch (e: any) { setError(e.message || 'Could not generate questions.'); } finally { setBusy(false); }
  };
  const sections = result?.result?.sections || [];
  const questions = useMemo(() => sections.flatMap((s: any) => String(s.content || '').split('\n').map((l: string) => l.replace(/^\d+\.\s*/, '').trim()).filter(Boolean)), [sections]);
  const savePlan = async () => {
    try { await post('/api/saved', { type: 'plan', title: `Cross-examination: ${result?.result?.analysis?.claim?.slice(0, 56) || 'opponent argument'}`, content: sections.map((s: any) => `${s.title}\n${s.content}`).join('\n\n'), tags: ['cross-examination', 'questions'], source: 'Cross-Examination Generator' }); setSaved(true); toast('Question plan saved to Saved Items.', 'success'); }
    catch (e: any) { toast(e.message || 'Could not save plan.', 'error'); }
  };
  return (
    <div className="crossexam-layout">
      <div className="card">
        <div className="card-head"><div><div className="eyebrow"><ListChecks size={12} /> Cross-Examination Generator</div><h3>Ask questions that open the argument up</h3></div></div>
        <p className="small muted">Paste an opponent’s claim or argument. Louie writes sharp, fair questions that test each premise, the inference, ambiguous terms, and burden of proof — without making personal attacks.</p>
        <textarea className="input analyzer-textarea" rows={6} placeholder="Paste the argument you need to cross-examine…" value={text} onChange={(e) => setText(e.target.value)} />
        {error && <ErrorBox>{error}</ErrorBox>}
        <div className="row gap-8 wrap mt-12">
          <button className="btn btn-primary" onClick={() => void run()} disabled={busy}>{busy ? <Spinner size={15} /> : <ClipboardList size={15} />} {busy ? 'Writing questions…' : 'Generate questions'}</button>
          {config?.ai?.enabled !== false && config?.ai?.available !== false && <label className="toggle-inline tiny"><input type="checkbox" checked={useAI} onChange={(e) => setUseAI(e.target.checked)} /> AI enhancement</label>}
          <button className="btn btn-ghost" onClick={() => { setText(''); setResult(null); setError(''); }}>Clear</button>
        </div>
      </div>
      <div className="card">
        <div className="card-head"><div><div className="eyebrow">Question plan</div><h3>{result ? `${questions.length} questions ready` : 'Your questions will appear here'}</h3></div>{result && <Badge tone="purple">{engineLabel(result.engine || result.result?.engine)}</Badge>}</div>
        {!result && <EmptyState icon="❓" title="Cross-examination is preparation, not ambush">Ask one question at a time. Let the answer land. Then use it to show the premise is unsupported, the term is ambiguous, or the conclusion does not follow.</EmptyState>}
        {result && (
          <>
            <div className="question-list">{questions.map((q: string, i: number) => <div key={i} className="question-item"><span className="section-no">{i + 1}</span><span className="small grow">{q}</span><button className="icon-btn" title="Copy question" onClick={() => { void copyText(q); toast('Question copied.', 'success'); }}><Copy size={14} /></button></div>)}</div>
            {result.result?.analysis?.claim && <div className="tiny muted mt-8">Target claim: “{result.result.analysis.claim}” {result.result.analysis.fallacy ? `· Watch: ${result.result.analysis.fallacy}` : ''}</div>}
            <div className="row gap-8 mt-12 wrap"><button className="btn btn-ghost btn-sm" onClick={() => { void copyText(questions.map((q: string, i: number) => `${i + 1}. ${q}`).join('\n')); toast('All questions copied.', 'success'); }}><Copy size={14} /> Copy all</button><button className="btn btn-primary btn-sm" onClick={() => void savePlan()} disabled={saved}>{saved ? <CheckCircle2 size={14} /> : <Save size={14} />} {saved ? 'Saved' : 'Save question plan'}</button></div>
          </>
        )}
      </div>
    </div>
  );
}

function ExportTab() {
  const { user, toast, config } = useApp();
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const download = async (format: 'json' | 'csv' | 'md') => {
    setBusy(format); setNote('');
    try {
      const res = await fetch(`/api/export?format=${format}`, { credentials: 'include' });
      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error || `Export failed (${res.status})`); }
      const blob = await res.blob();
      const disp = res.headers.get('Content-Disposition') || '';
      const m = /filename="?([^";]+)"?/i.exec(disp); const filename = m?.[1] || `president-louie-export.${format}`;
      const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
      setNote(`Downloaded ${filename} (${(blob.size / 1024).toFixed(1)} KB).`); toast('Export downloaded.', 'success');
    } catch (e: any) { toast(e.message || 'Export failed.', 'error'); } finally { setBusy(''); }
  };
  return (
    <div className="export-layout">
      <div className="card export-hero">
        <div className="eyebrow"><Download size={12} /> Export Center</div>
        <h2>Take your work with you</h2>
        <p className="muted small">Download a full copy of your President Louie AI data for <strong>@{user?.username}</strong>. Exports are generated on the server from your live account and download directly to your computer.</p>
        <div className="export-cards">
          <div className="export-card"><span className="tool-ico blue"><FileJson size={24} /></span><h3>Full JSON Archive</h3><p className="small muted">Everything: profile, progress, saved items, debates, response generations, scorecards, diagrams with replay frames, achievements, and conversations.</p><button className="btn btn-primary btn-block" onClick={() => void download('json')} disabled={busy !== ''}>{busy === 'json' ? <Spinner size={15} /> : <FileJson size={15} />} Download JSON</button></div>
          <div className="export-card"><span className="tool-ico green"><FileSpreadsheet size={24} /></span><h3>Progress CSV</h3><p className="small muted">A clean spreadsheet of every lesson: branch, status, quiz score, Teach Back score, application score, attempts, start date, and mastery date. Opens in Excel, Sheets, and Numbers.</p><button className="btn btn-primary btn-block" onClick={() => void download('csv')} disabled={busy !== ''}>{busy === 'csv' ? <Spinner size={15} /> : <FileSpreadsheet size={15} />} Download CSV</button></div>
          <div className="export-card"><span className="tool-ico gold"><FileText size={24} /></span><h3>Study Report (Markdown)</h3><p className="small muted">A readable report: learning progress, saved arguments and notes, achievements, and generated responses. Great for sharing with a coach or study group.</p><button className="btn btn-primary btn-block" onClick={() => void download('md')} disabled={busy !== ''}>{busy === 'md' ? <Spinner size={15} /> : <FileText size={15} />} Download Markdown</button></div>
        </div>
        {note && <div className="file-note"><CheckCircle2 size={14} /> {note}</div>}
        <div className="tiny muted mt-12"><Info size={12} /> Exports never include your password hash, session cookie, recovery code, or AI provider API keys.</div>
      </div>
      <div className="card">
        <div className="card-head"><h3>Other export tools</h3></div>
        <div className="settings-links">
          <Link to="/whiteboard" className="tool-tile"><span className="tool-ico green"><ExternalLink size={19} /></span><strong>Whiteboard diagrams</strong><span className="tiny muted">Open the Whiteboard Studio to export individual diagrams as PNG, SVG, or JSON — with replay frames.</span></Link>
          <Link to="/history" className="tool-tile"><span className="tool-ico red"><ExternalLink size={19} /></span><strong>Debate History</strong><span className="tiny muted">Replay and copy individual analyses, generated responses, and scorecards.</span></Link>
          <Link to="/arguments" className="tool-tile"><span className="tool-ico blue"><ExternalLink size={19} /></span><strong>Saved Items</strong><span className="tiny muted">Copy or edit any saved argument, note, response, or plan.</span></Link>
        </div>
      </div>
    </div>
  );
}
