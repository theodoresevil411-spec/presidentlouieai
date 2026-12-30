import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sparkles, Zap, Copy, Save, CheckCircle2, ChevronLeft, ChevronRight, FileText, Download, ArrowRight, BookmarkPlus, RefreshCw, Gavel, Info } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { post, cx, copyText, downloadText, engineLabel } from '../lib/api';
import { Badge, EmptyState, ErrorBox, Loading, PageHeader, Spinner } from '../components/UI';

const MODES = [
  { id: 'concise', label: 'Concise Rebuttal', blurb: 'Short, direct, and hard to dodge.', icon: '⚡' },
  { id: 'formal', label: 'Formal Logical Rebuttal', blurb: 'Names the form or formal error and states what must change.', icon: '∴' },
  { id: 'philosophical', label: 'Philosophical Rebuttal', blurb: 'Exposes hidden assumptions and conceptual problems.', icon: 'Φ' },
  { id: 'premise-by-premise', label: 'Premise-by-Premise Dismantling', blurb: 'Tests every premise and the inference in order.', icon: '≡' },
  { id: 'counterargument', label: 'Counterargument', blurb: 'Builds a direct case against the conclusion.', icon: '⇆' },
  { id: 'counterexample', label: 'Counterexample', blurb: 'Constructs a case where premises hold but the conclusion fails.', icon: '⊘' },
  { id: 'burden-challenge', label: 'Burden Challenge', blurb: 'Returns the burden of proof to the claimant.', icon: '⚖' },
  { id: 'cross-examination', label: 'Cross-Examination Questions', blurb: 'Sharp questions that expose weak links.', icon: '?' },
  { id: 'steelman', label: 'Steelman', blurb: 'Rebuilds the argument in its strongest fair form.', icon: '⬆' },
  { id: 'rebunk', label: 'Rebunk', blurb: 'Concede what is fair, then rebuild your case after a rebuttal.', icon: '↺' },
];
const SAMPLE = 'Social media causes depression in teenagers. Everyone is online now, and my cousin got sad after using it, so the platforms are to blame. We should ban phones for everyone under eighteen immediately.';

export function ResponseGeneratorPage() {
  const { config, toast } = useApp();
  const navigate = useNavigate();
  const [text, setText] = useState(() => sessionStorage.getItem('louie:rebuttal-input') || '');
  const [mode, setMode] = useState('concise');
  const [blitz, setBlitz] = useState(false);
  const [useAI, setUseAI] = useState(config?.ai?.enabled !== false && config?.ai?.available !== false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const [saved, setSaved] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const resRef = useRef<HTMLDivElement>(null);

  useEffect(() => { sessionStorage.removeItem('louie:rebuttal-input'); }, []);
  useEffect(() => { if (config?.ai?.enabled === false || config?.ai?.available === false) setUseAI(false); }, [config?.ai?.enabled, config?.ai?.available]);

  const selected = MODES.find((m) => m.id === mode)!;
  const run = async () => {
    if (text.trim().length < 10) { setError('Paste an argument or claim to rebut (at least 10 characters).'); return; }
    setBusy(true); setError(''); setResult(null); setSaved(false);
    try {
      const res = await post('/api/debate/generate', { text, mode, speedBlitz: blitz, useAI: useAI && config?.ai?.enabled !== false && config?.ai?.available !== false });
      setResult(res); setTimeout(() => resRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    } catch (e: any) { setError(e.message || 'Response generation failed.'); }
    finally { setBusy(false); }
  };
  return (
    <div className="page-content generator-page">
      <PageHeader
        eyebrow="Debate Lab"
        title="Response Generator"
        subtitle="Ten rebuttal formats plus Speed Blitz. Louie finds the weak joint in the argument and gives you the words to press on it."
        actions={<Badge tone="red"><Sparkles size={13} /> 10 formats + Speed Blitz</Badge>}
      />

      <div className="generator-layout">
        <div className="card generator-input-card">
          <div className="card-head"><div><div className="eyebrow">The argument to answer</div><h3>Paste what your opponent said</h3></div><button className="btn btn-ghost btn-sm" onClick={() => setText(SAMPLE)}><FileText size={14} /> Load example</button></div>
          <textarea className="input analyzer-textarea" rows={6} placeholder="Paste an argument, claim, or opposing speech here…" value={text} onChange={(e) => setText(e.target.value)} maxLength={10000} />
          <div className="tiny muted mt-6">{text.trim().length.toLocaleString()} / 10,000 characters</div>
          {error && <ErrorBox>{error}</ErrorBox>}
          <div className="row gap-8 wrap mt-12">
            <button className={cx('blitz-toggle', blitz && 'active')} onClick={() => setBlitz((b) => !b)} title="Speed Blitz gives ultra-short, highly targeted lines. Use it when you need a fast answer mid-debate."><Zap size={17} /><span><strong>SPEED BLITZ MODE</strong><small>{blitz ? 'On — short, targeted lines (about 28 words each)' : 'Off — full responses'}</small></span><i className="switch-dot" /></button>
            <label className="toggle-inline small"><input type="checkbox" checked={useAI} disabled={config?.ai?.enabled === false || config?.ai?.available === false} onChange={(e) => setUseAI(e.target.checked)} /> AI enhancement {config?.ai?.enabled === false || config?.ai?.available === false ? '(offline)' : ''}</label>
            <div className="grow" />
            <button className="btn btn-primary btn-lg" onClick={() => void run()} disabled={busy}>{busy ? <Spinner size={17} /> : blitz ? <Zap size={17} /> : <Sparkles size={17} />} {busy ? 'Generating…' : blitz ? 'Fire Speed Blitz' : 'Generate response'}</button>
          </div>
        </div>

        <div className="card generator-modes-card">
          <div className="eyebrow">Choose a format</div>
          <div className="mode-list">
            {MODES.map((m) => (
              <button key={m.id} className={cx('gen-mode', mode === m.id && 'active')} onClick={() => setMode(m.id)}>
                <span className="gen-mode-icon">{m.icon}</span>
                <span className="grow min0"><strong className="small block">{m.label}</strong><span className="tiny muted">{m.blurb}</span></span>
                {mode === m.id && <CheckCircle2 size={15} className="accent-blue" />}
              </button>
            ))}
          </div>
        </div>
      </div>

      {busy && (
        <div className="card generator-loading"><Spinner size={24} /><div><strong>{blitz ? 'Speed Blitz is sharpening one clean strike…' : `Building your ${selected.label.toLowerCase()}…`}</strong><div className="muted small">Structure check, fallacy scan, and {selected.label.toLowerCase()} format.</div></div></div>
      )}

      {!result && !busy && (
        <div className="card"><EmptyState icon="✍️" title="Pick a format and generate"><span>Every output names its engine. AI enhancement uses your configured model; the local reasoning engine always produces a usable draft if AI is offline.</span></EmptyState></div>
      )}

      {result && (
        <div className="generator-output" ref={resRef}>
          <div className="card result-head">
            <div className="grow">
              <div className="row gap-8 wrap">
                <Badge tone={blitz ? 'red' : 'blue'}>{blitz ? <><Zap size={12} /> SPEED BLITZ</> : <><Sparkles size={12} /> {selected.label}</>}</Badge>
                <Badge tone="purple">{engineLabel(result.engine || result.result?.engine)}</Badge>
                {typeof result.result?.analysis?.strength === 'number' && <Badge tone="gold">Source strength {result.result.analysis.strength}/100</Badge>}
              </div>
              <h2 className="mt-8">{result.result?.title || selected.label}</h2>
              {result.result?.analysis && <div className="tiny muted">Target claim: “{result.result.analysis.claim}” {result.result.analysis.fallacy ? `· Detected: ${result.result.analysis.fallacy}` : ''} {result.result.analysis.formal ? `· Form: ${result.result.analysis.formal}` : ''}</div>}
            </div>
            <div className="row gap-8 wrap">
              <button className="btn btn-ghost btn-sm" onClick={() => { void copyText((result.result?.sections || []).map((s: any) => `${s.title}\n${s.content}`).join('\n\n')); toast('Full response copied.', 'success'); }}><Copy size={14} /> Copy all</button>
              <button className="btn btn-ghost btn-sm" onClick={() => void (async () => { try { await post('/api/saved', { type: 'response', title: result.result?.title || selected.label, content: (result.result?.sections || []).map((s: any) => `${s.title}\n${s.content}`).join('\n\n'), tags: [mode, ...(blitz ? ['speed-blitz'] : [])], source: 'Response Generator' }); setSaved(true); toast('Saved to My Arguments.', 'success'); } catch (e: any) { toast(e.message || 'Could not save response.', 'error'); } })()} disabled={saved}>{saved ? <CheckCircle2 size={14} /> : <Save size={14} />} {saved ? 'Saved' : 'Save to My Arguments'}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => downloadText('response.md', `# ${result.result?.title}\n\n${(result.result?.sections || []).map((s: any) => `## ${s.title}\n\n${s.content}`).join('\n\n')}`, 'text/markdown')}><Download size={14} /> Export</button>
            </div>
          </div>
          <div className="sections-grid">
            {(result.result?.sections || []).map((s: any, i: number) => (
              <div key={i} className={cx('card response-section', blitz && i === 0 && 'blitz-section')}>
                <div className="between row gap-8"><div className="row gap-8"><span className="section-no">{i + 1}</span><h3>{s.title}</h3></div><button className="icon-btn" title="Copy this section" onClick={() => { void copyText(`${s.title}\n${s.content}`); setCopiedIdx(i); toast('Section copied.', 'success'); setTimeout(() => setCopiedIdx(null), 1600); }}>{copiedIdx === i ? <CheckCircle2 size={15} className="accent-green" /> : <Copy size={15} />}</button></div>
                <div className="section-body">{String(s.content || '').split('\n').map((line: string, j: number) => <p key={j} className="small">{line}</p>)}</div>
                {s.title === 'SPEED BLITZ' && blitz && <div className="tiny muted">Use this line now. Then hit them with the short follow-up section below.</div>}
              </div>
            ))}
          </div>
          <div className="card next-step-card"><div className="row gap-10 wrap"><Info size={18} className="accent-blue" /><div className="grow"><strong className="small">Want to judge the whole exchange?</strong><div className="tiny muted">Score your speech across 10 categories, or test these rebuttals against an AI opponent.</div></div><Link to="/analyzer?tab=score" className="btn btn-ghost btn-sm"><Gavel size={14} /> Open Debate Scoring</Link><Link to="/practice" className="btn btn-primary btn-sm">Practice Arena <ArrowRight size={14} /></Link></div></div>
        </div>
      )}
    </div>
  );
}
