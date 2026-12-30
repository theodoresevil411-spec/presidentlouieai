import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ScanSearch, Upload, FileText, Headphones, Sparkles, Loader, Copy, Save, ArrowRight, Scale, ShieldAlert, AlertTriangle, ListTree, Dna, Gauge, CheckCircle2, XCircle, HelpCircle, Crosshair, Layers, MessageSquare, Send, BookmarkPlus, Gavel, RefreshCw, ChevronDown, ChevronUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get, post, cx, copyText, downloadText, engineLabel } from '../lib/api';
import { fileToWav, transcribeBlob } from '../lib/audio';
import { Badge, EmptyState, ErrorBox, Loading, PageHeader, ProgressBar, ScoreRing, Segmented, Spinner, Tabs } from '../components/UI';

const ANALYZE_MODES = [
  { id: 'full', label: 'Full Report', blurb: 'Everything: structure, validity, soundness, fallacies, assumptions, DNA, and strength.' },
  { id: 'premises', label: 'Premise Extractor', blurb: 'Pull out premises, conclusion, and the hidden assumptions that hold them together.' },
  { id: 'fallacies', label: 'Fallacy Detector', blurb: 'Find named fallacies, burden violations, contradictions, and ambiguous terms.' },
  { id: 'dna', label: 'Argument DNA', blurb: 'The argument’s genetic code: claim, structure type, warrants, and weaknesses.' },
  { id: 'strength', label: 'Strength Tester', blurb: 'Score the argument’s overall strength and grade how well it survives attack.' },
];
const SAMPLE = 'All great leaders ban criticism, and our mayor never allows criticism, so the mayor is a great leader. Everyone knows this, and anyone who disagrees is just jealous. If we allow one protest, society will collapse. Prove me wrong.';
const LOADING_STEPS = ['Extracting premises and conclusion…', 'Testing validity and soundness…', 'Scanning for fallacies and hidden assumptions…', 'Building Argument DNA and strength score…'];

export function DebateAnalyzerPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') === 'score' ? 'score' : 'analyze') as 'analyze' | 'score';
  return (
    <div className="page-content analyzer-page">
      <PageHeader
        eyebrow="Debate Lab"
        title="Debate Analyzer"
        subtitle="Paste an argument, upload a transcript, or upload a recording. President Louie shows exactly where the logic holds — and where it breaks."
        actions={<Badge tone="blue"><ScanSearch size={13} /> Premise · Validity · Fallacies · DNA</Badge>}
      />
      <Tabs value={tab} onChange={(t) => setParams(t === 'score' ? { tab: 'score' } : {})} tabs={[{ value: 'analyze', label: <><ScanSearch size={15} /> Argument Analyzer</> }, { value: 'score', label: <><Gavel size={15} /> Debate Scoring</> }]} />
      {tab === 'analyze' ? <AnalyzerPanel /> : <ScorerPanel />}
    </div>
  );
}

function AnalyzerPanel() {
  const { config, toast } = useApp();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [mode, setMode] = useState('full');
  const [useAI, setUseAI] = useState(config?.ai?.enabled !== false && config?.ai?.available !== false);
  const [busy, setBusy] = useState(false);
  const [loadStep, setLoadStep] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const [fileBusy, setFileBusy] = useState('');
  const [fileNote, setFileNote] = useState('');
  const [saved, setSaved] = useState(false);
  const transcriptInput = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => { let t: any; if (busy) { setLoadStep(0); t = setInterval(() => setLoadStep((s) => (s + 1) % LOADING_STEPS.length), 2200); } return () => clearInterval(t); }, [busy]);

  const run = async () => {
    if (text.trim().length < 15) { setError('Paste at least 15 characters of an argument to analyze.'); return; }
    setBusy(true); setError(''); setResult(null); setSaved(false);
    try {
      const res = await post('/api/debate/analyze', { text, title: title.trim(), mode, useAI: useAI && config?.ai?.enabled !== false && config?.ai?.available !== false });
      setResult(res); setSaved(false);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
    } catch (e: any) { setError(e.message || 'Analysis failed.'); }
    finally { setBusy(false); }
  };

  const onTranscript = async (file: File) => {
    if (file.size > 2_000_000) { toast('Transcript file is too large. Use a file under 2 MB.', 'error'); return; }
    try {
      const t = await file.text();
      setText(t.slice(0, 12000)); if (!title) setTitle(file.name.replace(/\.[^.]+$/, ''));
      setFileNote(`Loaded transcript from ${file.name} (${t.length.toLocaleString()} characters).`);
    } catch { toast('Could not read that transcript file.', 'error'); }
  };
  const onAudio = async (file: File) => {
    if (file.size > 40_000_000) { toast('Recording is too large. Use a file under 40 MB.', 'error'); return; }
    setFileBusy('Decoding audio…'); setFileNote('');
    try {
      const wav = await fileToWav(file);
      setFileBusy('Transcribing recording with speech recognition…');
      const out = await transcribeBlob(wav, file.name.replace(/\.[^.]+$/, '') + '.wav');
      if (out.text?.trim()) { setText(out.text.trim()); if (!title) setTitle(file.name.replace(/\.[^.]+$/, '')); setFileNote(`Transcribed ${file.name} (${out.text.length.toLocaleString()} characters) using ${out.engine || 'speech recognition'}.`); }
      else { setFileNote('No speech was recognized in that recording. Try a clearer clip.'); toast('No speech recognized in the recording.', 'info'); }
    } catch (e: any) { setFileNote(e.message || 'Could not transcribe that recording.'); toast(e.message || 'Could not transcribe that recording.', 'error'); }
    finally { setFileBusy(''); }
  };

  const analysis = result?.analysis;
  const summaryText = useMemo(() => {
    if (!analysis) return '';
    const lines = [`Argument Analysis${title ? `: ${title}` : ''}`, `Claim: ${analysis.dna?.claim || analysis.structure?.conclusion || ''}`, `Structure: ${analysis.dna?.structureType || ''}`, `Validity: ${analysis.validity?.label || ''} — ${analysis.validity?.explanation || ''}`, `Soundness: ${analysis.soundness?.label || ''} — ${analysis.soundness?.explanation || ''}`, '', 'Premises:'];
    (analysis.structure?.premises || []).forEach((p: any) => lines.push(`${p.id || 'P'}: ${p.text} [${p.supported ? 'support cited' : 'no cited support'}]`));
    lines.push(`Conclusion: ${analysis.structure?.conclusion || ''}`, '');
    if (analysis.fallacies?.length) { lines.push('Fallacies:'); analysis.fallacies.forEach((f: any) => lines.push(`- ${f.name}${f.location?.excerpt ? ` ("${f.location.excerpt}")` : ''}: ${f.why || ''}`)); }
    if (analysis.hiddenAssumptions?.length) { lines.push('', 'Hidden assumptions:'); analysis.hiddenAssumptions.forEach((h: any) => lines.push(`- ${h.assumption || h}`)); }
    lines.push('', `Strength: ${analysis.strength?.score}/100 (${analysis.strength?.grade}) — ${analysis.strength?.summary || ''}`);
    return lines.join('\n');
  }, [analysis, title]);

  const save = async () => {
    if (!result) return;
    try {
      await post('/api/saved', { type: 'note', title: title.trim() || `Analysis: ${analysis.dna?.claim?.slice(0, 50) || 'argument'}`, content: summaryText, tags: ['analysis', mode], source: 'Debate Analyzer' });
      setSaved(true); toast('Analysis saved to My Arguments → Saved Notes.', 'success');
    } catch (e: any) { toast(e.message || 'Could not save analysis.', 'error'); }
  };
  const sendToGenerator = () => { sessionStorage.setItem('louie:rebuttal-input', text); navigate('/generator'); };

  return (
    <>
      <div className="card analyzer-input-card">
        <div className="analyzer-mode-row">
          {ANALYZE_MODES.map((m) => (
            <button key={m.id} className={cx('mode-card', mode === m.id && 'active')} onClick={() => setMode(m.id)} title={m.blurb}>
              <strong>{m.label}</strong><span>{m.blurb}</span>
            </button>
          ))}
        </div>
        <div className="analyzer-fields">
          <input className="input" placeholder="Optional title (e.g. Mayor's speech, Round 2)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
          <div className="row gap-8 wrap">
            <button className="btn btn-ghost btn-sm" onClick={() => transcriptInput.current?.click()}><FileText size={14} /> Upload transcript (.txt)</button>
            <button className="btn btn-ghost btn-sm" onClick={() => audioInput.current?.click()} disabled={Boolean(fileBusy)}>{fileBusy ? <Spinner size={14} /> : <Headphones size={14} />} {fileBusy ? 'Processing…' : 'Upload recording (audio)'}</button>
            <button className="btn btn-ghost btn-sm" onClick={() => { setText(SAMPLE); setTitle('Sample: The Mayor’s Great Leadership'); }}><Sparkles size={14} /> Load example</button>
            <input ref={transcriptInput} type="file" hidden accept=".txt,.md,.text,text/plain" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onTranscript(f); e.target.value = ''; }} />
            <input ref={audioInput} type="file" hidden accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm,.flac" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onAudio(f); e.target.value = ''; }} />
          </div>
        </div>
        {fileNote && <div className="file-note"><CheckCircle2 size={14} /> {fileNote}</div>}
        <textarea className="input analyzer-textarea" rows={7} placeholder="Paste an argument here. Example: All great leaders ban criticism, and the mayor never allows criticism, so the mayor is a great leader…" value={text} onChange={(e) => setText(e.target.value)} maxLength={12000} />
        <div className="analyzer-actions">
          <div className="row gap-10 wrap">
            <span className="tiny muted">{text.trim().length.toLocaleString()} / 12,000 characters</span>
            <label className="toggle-inline small" title="Use the configured AI model for the full report. Local analysis always runs first."><input type="checkbox" checked={useAI && mode === 'full'} disabled={mode !== 'full' || config?.ai?.enabled === false || config?.ai?.available === false} onChange={(e) => setUseAI(e.target.checked)} /> AI enhancement {mode !== 'full' ? '(full report only)' : config?.ai?.enabled === false || config?.ai?.available === false ? '(AI offline)' : ''}</label>
          </div>
          <div className="row gap-8">
            <button className="btn btn-ghost" onClick={() => { setText(''); setTitle(''); setResult(null); setError(''); setFileNote(''); }} disabled={busy}><XCircle size={15} /> Clear</button>
            <button className="btn btn-primary" onClick={() => void run()} disabled={busy || Boolean(fileBusy)}>{busy ? <Spinner size={16} /> : <ScanSearch size={16} />} {busy ? 'Analyzing…' : 'Analyze argument'}</button>
          </div>
        </div>
        {error && <ErrorBox>{error}</ErrorBox>}
        {busy && <div className="analysis-loading"><Spinner size={22} /><div><strong>President Louie is reading the argument…</strong><div className="muted small">{LOADING_STEPS[loadStep]}</div></div></div>}
      </div>

      {!result && !busy && (
        <div className="card analyzer-empty">
          <EmptyState icon="⚖️" title="Put any argument on the table">
            Louie will extract every premise and the conclusion. He checks valid and invalid forms, hidden assumptions, contradictions, named fallacies, ambiguous terms, burden violations, unsupported assertions, and builds the argument’s DNA. You can also upload a text transcript or an audio recording to transcribe first.
          </EmptyState>
        </div>
      )}

      {result && analysis && (
        <div className="analysis-results" ref={resultRef}>
          <div className="card analysis-summary">
            <div className="analysis-summary-top">
              <div className="grow">
                <div className="row gap-8 wrap"><Badge tone="blue"><ScanSearch size={12} /> {ANALYZE_MODES.find((m) => m.id === mode)?.label}</Badge><Badge tone="purple"><Sparkles size={12} /> {engineLabel(result.engine)}</Badge>{analysis.formal && <Badge tone={analysis.formal.valid ? 'green' : 'red'}>{analysis.formal.form}</Badge>}</div>
                <h2 className="analysis-claim">{title || 'Analysis report'}</h2>
                <div className="claim-box"><span className="eyebrow">Central claim</span><p>{analysis.dna?.claim || analysis.structure?.conclusion || 'No clear conclusion was found.'}</p></div>
                <div className="verdict-row">
                  <VerdictCard label="Validity" verdict={analysis.validity?.verdict} title={analysis.validity?.label} text={analysis.validity?.explanation} />
                  <VerdictCard label="Soundness" verdict={analysis.soundness?.verdict} title={analysis.soundness?.label} text={analysis.soundness?.explanation} />
                </div>
              </div>
              <div className="analysis-score-col">
                <ScoreRing score={analysis.strength?.score || 0} size={124} label={`Grade ${analysis.strength?.grade || '—'}`} />
                <div className="tiny muted center-text">{analysis.strength?.summary || ''}</div>
                <div className="analysis-btns">
                  <button className="btn btn-primary btn-sm btn-block" onClick={sendToGenerator}><Sparkles size={14} /> Generate response</button>
                  <button className="btn btn-ghost btn-sm btn-block" onClick={() => void save()} disabled={saved}>{saved ? <CheckCircle2 size={14} /> : <Save size={14} />} {saved ? 'Saved to notes' : 'Save analysis'}</button>
                  <div className="row gap-6">
                    <button className="btn btn-ghost btn-sm grow" onClick={() => { void copyText(summaryText); toast('Analysis copied.', 'success'); }}><Copy size={13} /> Copy</button>
                    <button className="btn btn-ghost btn-sm grow" onClick={() => downloadText('argument-analysis.md', summaryText, 'text/markdown')}><FileText size={13} /> .md</button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {(mode === 'full' || mode === 'premises') && (
            <div className="analysis-grid two">
              <div className="card">
                <div className="card-head"><div><div className="eyebrow"><ListTree size={12} /> Premise Extractor</div><h3>Structure</h3></div><Badge tone="blue">{(analysis.structure?.premises || []).length} premises</Badge></div>
                <div className="premise-list">
                  {(analysis.structure?.premises || []).length === 0 && <p className="muted small">No premises were identified. The text may only assert a claim. Ask: “What reasons support that?”</p>}
                  {(analysis.structure?.premises || []).map((p: any, i: number) => (
                    <div key={i} className="premise-item"><span className="premise-id">{p.id || `P${i + 1}`}</span><div className="grow"><div className="small">{p.text}</div><div className="row gap-6 mt-4">{p.supported ? <Badge tone="green">Support cited</Badge> : <Badge tone="gold">No cited support</Badge>}{p.supportNote && <span className="tiny muted">{p.supportNote}</span>}</div></div></div>
                  ))}
                  <div className="premise-item conclusion"><span className="premise-id">C</span><div className="grow"><div className="small strong">{analysis.structure?.conclusion || '—'}</div><Badge tone="red">Conclusion</Badge></div></div>
                </div>
                {analysis.formal && (
                  <div className="formal-box"><div className="row gap-8"><Scale size={15} className="accent-blue" /><strong className="small">Formal pattern: {analysis.formal.form}</strong><Badge tone={analysis.formal.valid ? 'green' : 'red'}>{analysis.formal.valid ? 'VALID' : 'INVALID'}</Badge></div><p className="small muted mt-4">{analysis.formal.explanation}</p>{analysis.formal.conditional?.sentence && <div className="tiny muted">Pattern: {analysis.formal.conditional.sentence} / {analysis.formal.second} / therefore {analysis.formal.form === 'Affirming the Consequent' ? 'the antecedent' : analysis.formal.form === 'Denying the Antecedent' ? 'the negation of the antecedent' : 'the conclusion'}.</div>}</div>
                )}
              </div>
              <div className="card">
                <div className="card-head"><div><div className="eyebrow">Unstated links</div><h3>Hidden assumptions</h3></div><Badge tone="gold">{(analysis.hiddenAssumptions || []).length}</Badge></div>
                {(analysis.hiddenAssumptions || []).length === 0 && <p className="muted small">No hidden assumptions were flagged by the local rules. Still ask what must be true for the premises to connect to the conclusion.</p>}
                <div className="stack gap-8">
                  {(analysis.hiddenAssumptions || []).map((h: any, i: number) => (
                    <div key={i} className="hassump"><div className="row gap-6 wrap">{h.kind && <Badge tone="purple">{h.kind}</Badge>}</div><strong className="small block mt-4">{h.assumption || h}</strong>{h.why && <p className="small muted">{h.why}</p>}{h.challenge && <div className="challenge-line"><Crosshair size={13} /> <span>{h.challenge}</span></div>}</div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {(mode === 'full' || mode === 'fallacies') && (
            <>
              <div className="card">
                <div className="card-head"><div><div className="eyebrow"><ShieldAlert size={12} /> Fallacy Detector</div><h3>Fallacies and logical errors</h3></div><Badge tone={(analysis.fallacies || []).length ? 'red' : 'green'}>{(analysis.fallacies || []).length} found</Badge></div>
                {(analysis.fallacies || []).length === 0 && <div className="all-clear"><CheckCircle2 size={18} /><div><strong>No named fallacies detected by the local pattern rules.</strong><div className="small muted">That does not prove the argument is good. Check validity and whether the premises are actually true.</div></div></div>}
                <div className="fallacy-list">
                  {(analysis.fallacies || []).map((f: any, i: number) => (
                    <div key={i} className="fallacy-card">
                      <div className="row between gap-8 wrap"><div className="row gap-8 wrap"><Badge tone="red">{f.category || 'Fallacy'}</Badge><strong>{f.name}</strong></div>{f.location?.excerpt && <span className="tiny muted">Location: {f.location.excerpt}</span>}</div>
                      {f.evidence && <blockquote className="evidence-quote">“{f.evidence}”</blockquote>}
                      <div className="fallacy-why"><strong className="tiny">WHY IT FAILS</strong><p className="small">{f.why}</p></div>
                      {f.counter && <div className="fallacy-counter"><strong className="tiny">HOW TO ANSWER IT</strong><p className="small">{f.counter}</p></div>}
                    </div>
                  ))}
                </div>
              </div>
              <div className="analysis-grid three">
                <div className="card">
                  <div className="card-head"><h3>Burden violations</h3><Badge tone={(analysis.burdenViolations || []).length ? 'red' : 'green'}>{(analysis.burdenViolations || []).length}</Badge></div>
                  {(analysis.burdenViolations || []).length === 0 ? <p className="muted small">No burden-of-proof violations detected. The speaker does not demand disproof instead of giving evidence.</p> : (analysis.burdenViolations || []).map((b: any, i: number) => <div key={i} className="mini-issue"><em>“{b.quote}”</em><div className="small">{b.issue}</div><div className="tiny muted">Fix: {b.fix}</div></div>)}
                </div>
                <div className="card">
                  <div className="card-head"><h3>Contradictions</h3><Badge tone={(analysis.contradictions || []).length ? 'red' : 'green'}>{(analysis.contradictions || []).length}</Badge></div>
                  {(analysis.contradictions || []).length === 0 ? <p className="muted small">No direct contradictions detected. The claims do not openly affirm and deny the same thing.</p> : (analysis.contradictions || []).map((c: any, i: number) => <div key={i} className="mini-issue"><div className="small strong">{Array.isArray(c.statements) ? c.statements.join('  ↔  ') : c.issue}</div><div className="tiny muted">{c.issue} Fix: {c.fix}</div></div>)}
                </div>
                <div className="card">
                  <div className="card-head"><h3>Ambiguous terms</h3><Badge tone={(analysis.ambiguities || []).length ? 'gold' : 'green'}>{(analysis.ambiguities || []).length}</Badge></div>
                  {(analysis.ambiguities || []).length === 0 ? <p className="muted small">No ambiguous key terms detected by the local dictionary. Define your central terms anyway.</p> : (analysis.ambiguities || []).map((a: any, i: number) => <div key={i} className="mini-issue"><div className="row gap-6"><HelpCircle size={13} className="accent-gold" /><strong className="small">{a.term}</strong></div><div className="tiny muted">{a.issue}</div>{Array.isArray(a.senses) && <div className="tiny muted">Senses: {a.senses.join(' · ')}</div>}<div className="tiny ask-line">Ask: {a.question}</div></div>)}
                </div>
              </div>
              <div className="card">
                <div className="card-head"><div><div className="eyebrow">Evidence gaps</div><h3>Unsupported assertions</h3></div><Badge tone={(analysis.unsupportedAssertions || []).length ? 'gold' : 'green'}>{(analysis.unsupportedAssertions || []).length}</Badge></div>
                {(analysis.unsupportedAssertions || []).length === 0 ? <p className="muted small">Every identified premise cites some support or is definitional. Verify that the support is accurate and in scope.</p> : <div className="analysis-grid two">{(analysis.unsupportedAssertions || []).map((u: any, i: number) => <div key={i} className="unsupported-card"><Badge tone="gold">{u.premise}</Badge><div className="small strong mt-4">“{u.text}”</div><div className="small muted mt-4">{u.issue}</div><div className="tiny muted mt-4">Fix: {u.fix}</div></div>)}</div>}
              </div>
            </>
          )}

          {(mode === 'full' || mode === 'dna') && (
            <div className="card dna-card">
              <div className="card-head"><div><div className="eyebrow"><Dna size={12} /> Argument DNA</div><h3>The argument’s genetic code</h3></div><Badge tone="purple">{analysis.dna?.structureType || 'Argument'}</Badge></div>
              <div className="dna-grid">
                <div className="dna-block"><span className="eyebrow">Structure type</span><strong>{analysis.dna?.structureType || '—'}</strong></div>
                <div className="dna-block"><span className="eyebrow">Claim</span><strong>{analysis.dna?.claim || '—'}</strong></div>
                <div className="dna-block"><span className="eyebrow">Quality</span><strong>{analysis.strength?.score ?? '—'}/100 · Grade {analysis.strength?.grade || '—'}</strong></div>
              </div>
              <div className="analysis-grid two mt-12">
                <div><div className="eyebrow">Warrants (what must be true)</div><ul className="dot-list">{(analysis.dna?.warrants || []).length ? analysis.dna.warrants.map((w: string, i: number) => <li key={i}>{w}</li>) : <li className="muted">No warrants listed.</li>}</ul></div>
                <div><div className="eyebrow">Weaknesses (where to attack)</div><ul className="dot-list red">{((analysis.dna?.weaknesses?.length ? analysis.dna.weaknesses : analysis.strength?.weaknesses) || []).map((w: any, i: number) => <li key={i}>{typeof w === 'string' ? w : `${w.category || ''}: ${w.note || w.tip || ''}`}</li>)}</ul></div>
              </div>
            </div>
          )}

          {(mode === 'full' || mode === 'strength') && (
            <div className="card strength-card">
              <div className="card-head"><div><div className="eyebrow"><Gauge size={12} /> Strength Tester</div><h3>Overall argument strength</h3></div><Badge tone={(analysis.strength?.score || 0) >= 75 ? 'green' : (analysis.strength?.score || 0) >= 50 ? 'gold' : 'red'}>Grade {analysis.strength?.grade || '—'}</Badge></div>
              <div className="strength-row">
                <ScoreRing score={analysis.strength?.score || 0} size={110} label="Strength" />
                <div className="grow">
                  <p className="small">{analysis.strength?.summary || ''}</p>
                  <div className="tiny muted mb-6">Where to improve</div>
                  <div className="stack gap-6">
                    {(analysis.strength?.weaknesses || []).slice(0, 4).map((w: any, i: number) => <div key={i} className="improve-line"><AlertTriangle size={13} /><span className="small">{typeof w === 'string' ? w : w.note || w.category}</span></div>)}
                    {(!analysis.strength?.weaknesses?.length) && <div className="small muted">No major weaknesses were listed. Verify the truth of every premise.</div>}
                  </div>
                </div>
              </div>
            </div>
          )}
          <div className="tiny muted center-text">Saved automatically to Debate History. The local rules engine always runs; AI enhancement can add deeper reading when enabled.</div>
        </div>
      )}
    </>
  );
}

function VerdictCard({ label, verdict, title, text }: { label: string; verdict?: string; title?: string; text?: string }) {
  const v = (verdict || 'undetermined').toLowerCase();
  const tone = v === 'valid' || v === 'sound' ? 'green' : v === 'invalid' || v === 'unsound' ? 'red' : 'gold';
  const Icon = tone === 'green' ? CheckCircle2 : tone === 'red' ? XCircle : HelpCircle;
  return (
    <div className={cx('verdict-card', `tone-${tone}`)}>
      <div className="row gap-6"><Icon size={15} /><span className="eyebrow">{label}</span><Badge tone={tone as any}>{v.toUpperCase()}</Badge></div>
      <strong className="small block">{title || '—'}</strong>
      <p className="tiny muted">{text}</p>
    </div>
  );
}

function ScorerPanel() {
  const { config, toast } = useApp();
  const [topic, setTopic] = useState('');
  const [text, setText] = useState('');
  const [opponentText, setOpponentText] = useState('');
  const [useAI, setUseAI] = useState(config?.ai?.enabled !== false && config?.ai?.available !== false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const [saved, setSaved] = useState(false);
  const resRef = useRef<HTMLDivElement>(null);

  const judge = async () => {
    if (text.trim().length < 25) { setError('Paste at least 25 characters of your speech or case.'); return; }
    setBusy(true); setError(''); setResult(null); setSaved(false);
    try { const res = await post('/api/debate/score', { topic, text, opponentText, useAI: useAI && config?.ai?.enabled !== false && config?.ai?.available !== false }); setResult(res); setTimeout(() => resRef.current?.scrollIntoView({ behavior: 'smooth' }), 80); }
    catch (e: any) { setError(e.message || 'Scoring failed.'); }
    finally { setBusy(false); }
  };
  const r = result?.result;
  const cats = r?.categories || [];
  const saveCard = async () => {
    if (!r) return;
    const lines = [`Debate Scorecard${topic ? `: ${topic}` : ''}`, `Overall: ${r.overall}/100 (${r.grade}) — ${r.verdict}`, '', ...cats.map((c: any) => `${c.label}: ${c.score} — ${c.reason || ''}`), '', 'Strengths:', ...(r.strengths || []).map((s: any) => `- ${typeof s === 'string' ? s : s.note || s.category}`), '', 'Weaknesses:', ...(r.weaknesses || []).map((s: any) => `- ${typeof s === 'string' ? s : s.note || s.category}`), '', 'Recommendations:', ...(r.recommendations || []).map((s: any) => `- ${typeof s === 'string' ? s : s.tip || s.category}`)];
    try { await post('/api/saved', { type: 'note', title: `Scorecard: ${topic || text.slice(0, 48)}`, content: lines.join('\n'), tags: ['scorecard', 'debate'], source: 'Debate Scoring' }); setSaved(true); toast('Scorecard saved to My Arguments.', 'success'); }
    catch (e: any) { toast(e.message || 'Could not save scorecard.', 'error'); }
  };

  return (
    <>
      <div className="card scorer-input-card">
        <div className="card-head"><div><div className="eyebrow"><Gavel size={12} /> Debate Scoring</div><h3>Judge my case</h3><p className="muted small">Louie scores ten categories, names strengths and weaknesses, and gives concrete improvements. Paste your speech and, if you have it, the opponent’s material.</p></div></div>
        <div className="form-row two">
          <label className="field"><span className="field-label">Topic or motion</span><input className="input" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. This house would ban homework" maxLength={200} /></label>
          <label className="field"><span className="field-label">Opponent material (optional)</span><input className="input" value={opponentText} onChange={(e) => setOpponentText(e.target.value)} placeholder="Paste what you are responding to for a responsiveness check" /></label>
        </div>
        <label className="field"><span className="field-label">Your speech or case</span><textarea className="input" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste at least 25 characters of your debate case, opening, or rebuttal…" /></label>
        {error && <ErrorBox>{error}</ErrorBox>}
        <div className="between row wrap gap-8">
          <label className="toggle-inline small"><input type="checkbox" checked={useAI} disabled={config?.ai?.enabled === false || config?.ai?.available === false} onChange={(e) => setUseAI(e.target.checked)} /> AI enhancement {config?.ai?.enabled === false || config?.ai?.available === false ? '(offline)' : ''}</label>
          <button className="btn btn-primary" onClick={() => void judge()} disabled={busy}>{busy ? <Spinner size={16} /> : <Gavel size={16} />} {busy ? 'Judging…' : 'Score my debate'}</button>
        </div>
        {busy && <div className="analysis-loading"><Spinner size={22} /><div><strong>President Louie is judging every category…</strong><div className="muted small">Structure, validity, evidence, rebuttals, consistency, clarity, responsiveness, burden, depth.</div></div></div>}
      </div>
      {!result && !busy && <div className="card"><EmptyState icon="🏛️" title="Ten categories. One honest scorecard.">Logical structure · Validity · Premise justification · Evidence · Rebuttals · Consistency · Clarity · Responsiveness · Burden management · Philosophical depth. Every scorecard is saved in Debate History.</EmptyState></div>}
      {r && (
        <div className="scorecard" ref={resRef}>
          <div className="card scorecard-top">
            <ScoreRing score={r.overall} size={130} label={`Grade ${r.grade}`} />
            <div className="grow">
              <div className="row gap-8 wrap"><Badge tone="blue"><Gavel size={12} /> Debate Scorecard</Badge>{result.engine && <Badge tone="purple">{engineLabel(result.engine)}</Badge>}</div>
              <h2 className="mt-8">{r.verdict || 'Scorecard'}</h2>
              {topic && <div className="small muted">Motion: {topic}</div>}
              <div className="row gap-8 mt-12 wrap"><button className="btn btn-ghost btn-sm" onClick={() => void saveCard()} disabled={saved}>{saved ? <CheckCircle2 size={14} /> : <BookmarkPlus size={14} />} {saved ? 'Saved' : 'Save scorecard'}</button><button className="btn btn-ghost btn-sm" onClick={() => { void copyText(cats.map((c: any) => `${c.label}: ${c.score} — ${c.reason || ''}`).join('\n') + `\nOverall: ${r.overall}/100`); toast('Scores copied.', 'success'); }}><Copy size={14} /> Copy scores</button></div>
            </div>
          </div>
          <div className="card">
            <div className="card-head"><h3>Category scores</h3><span className="tiny muted">0–100 each</span></div>
            <div className="category-grid">
              {cats.map((c: any) => (
                <div key={c.key || c.label} className="cat-row">
                  <div className="between row"><strong className="small">{c.label}</strong><span className={cx('cat-score', c.score >= 80 ? 'green' : c.score >= 60 ? 'gold' : 'red')}>{c.score}</span></div>
                  <ProgressBar value={c.score} tone={c.score >= 80 ? 'green' : c.score >= 60 ? 'gold' : 'red'} height={6} />
                  <div className="tiny muted mt-4">{c.reason}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="analysis-grid three">
            <div className="card"><div className="card-head"><h3>Strengths</h3><CheckCircle2 size={17} className="accent-green" /></div><div className="stack gap-8">{(r.strengths || []).map((s: any, i: number) => <div key={i} className="fb-line good"><strong className="small">{s.category || s.title || 'Strength'}{typeof s.score === 'number' ? ` · ${s.score}` : ''}</strong><div className="small">{s.note || s.tip || (typeof s === 'string' ? s : '')}</div></div>)}{(!r.strengths?.length) && <p className="muted small">No strengths listed yet.</p>}</div></div>
            <div className="card"><div className="card-head"><h3>Weaknesses</h3><AlertTriangle size={17} className="accent-gold" /></div><div className="stack gap-8">{(r.weaknesses || []).map((s: any, i: number) => <div key={i} className="fb-line warn"><strong className="small">{s.category || s.title || 'Weakness'}{typeof s.score === 'number' ? ` · ${s.score}` : ''}</strong><div className="small">{s.note || s.tip || (typeof s === 'string' ? s : '')}</div></div>)}{(!r.weaknesses?.length) && <p className="muted small">No weaknesses listed.</p>}</div></div>
            <div className="card"><div className="card-head"><h3>Recommendations</h3><Sparkles size={17} className="accent-blue" /></div><div className="stack gap-8">{(r.recommendations || []).map((s: any, i: number) => <div key={i} className="fb-line info"><strong className="small">{s.category || s.title || 'Next step'}</strong><div className="small">{s.tip || s.note || (typeof s === 'string' ? s : '')}</div></div>)}{(!r.recommendations?.length) && <p className="muted small">No recommendations listed.</p>}</div></div>
          </div>
        </div>
      )}
    </>
  );
}
