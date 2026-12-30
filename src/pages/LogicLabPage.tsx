import { FormEvent, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, CheckCircle2, Compass, FlaskConical, Lightbulb, Plus, RotateCcw, Table2, X, XCircle,
} from 'lucide-react';
import { post, cx } from '../lib/api';
import { Badge, ErrorBox, Loading, PageHeader, Spinner } from '../components/UI';

type TruthRow = { values: Record<string, boolean>; value: boolean };
type TruthResult = {
  formula: string; variables: string[]; rows: TruthRow[]; trueRows: number; totalRows: number;
  classification: 'tautology' | 'contradiction' | 'contingent';
};
type ArgRow = { values: Record<string, boolean>; premiseValues: boolean[]; conclusion: boolean };
type ArgResult = {
  premises: string[]; conclusion: string; variables: string[]; rows: ArgRow[]; rowCount: number;
  valid: boolean; vacuous: boolean; premisesConsistent: boolean; counterexample: ArgRow | null; counterexampleCount: number;
};

const SYMBOLS = ['¬', '∧', '∨', '→', '↔', '⊕', '(', ')', 'P', 'Q', 'R'];
const TRUTH_PRESETS = [
  { label: 'Excluded middle', formula: 'P | ~P' },
  { label: "De Morgan's Law", formula: '~(P & Q) <-> (~P | ~Q)' },
  { label: "Peirce's Law", formula: '((P -> Q) -> P) -> P' },
  { label: 'Contingent claim', formula: 'P & Q' },
  { label: 'Contradiction', formula: 'P & ~P' },
  { label: 'Modus ponens form', formula: '(P & (P -> Q)) -> Q' },
];
const ARG_PRESETS = [
  { label: 'Modus Ponens', premises: ['P -> Q', 'P'], conclusion: 'Q' },
  { label: 'Modus Tollens', premises: ['P -> Q', '~Q'], conclusion: '~P' },
  { label: 'Hypothetical Syllogism', premises: ['P -> Q', 'Q -> R'], conclusion: 'P -> R' },
  { label: 'Disjunctive Syllogism', premises: ['P | Q', '~P'], conclusion: 'Q' },
  { label: 'Affirming the Consequent', premises: ['P -> Q', 'Q'], conclusion: 'P' },
  { label: 'Denying the Antecedent', premises: ['P -> Q', '~P'], conclusion: '~Q' },
];

export function LogicLabPage() {
  const [formula, setFormula] = useState('~(P & Q) <-> (~P | ~Q)');
  const [truth, setTruth] = useState<TruthResult | null>(null);
  const [truthError, setTruthError] = useState('');
  const [truthBusy, setTruthBusy] = useState(false);
  const formulaRef = useRef<HTMLInputElement>(null);

  const [premises, setPremises] = useState<string[]>(['P -> Q', 'P']);
  const [conclusion, setConclusion] = useState('Q');
  const [arg, setArg] = useState<ArgResult | null>(null);
  const [argError, setArgError] = useState('');
  const [argBusy, setArgBusy] = useState(false);

  const insertSymbol = (sym: string) => {
    const el = formulaRef.current;
    const start = el?.selectionStart ?? formula.length;
    const end = el?.selectionEnd ?? formula.length;
    const next = formula.slice(0, start) + sym + formula.slice(end);
    setFormula(next);
    requestAnimationFrame(() => {
      el?.focus();
      const pos = start + sym.length;
      el?.setSelectionRange(pos, pos);
    });
  };

  const runTruth = async (value = formula) => {
    if (!value.trim()) { setTruthError('Enter a formula first.'); setTruth(null); return; }
    setTruthBusy(true); setTruthError('');
    try {
      const res = await post<TruthResult>('/api/logic/truth-table', { formula: value });
      setTruth(res);
    } catch (e: any) { setTruth(null); setTruthError(e.message || 'Could not build that truth table.'); }
    finally { setTruthBusy(false); }
  };

  const applyTruthPreset = (value: string) => {
    setFormula(value);
    void runTruth(value);
  };

  const updatePremise = (idx: number, value: string) => setPremises((prev) => prev.map((p, i) => (i === idx ? value : p)));
  const addPremise = () => setPremises((prev) => (prev.length >= 8 ? prev : [...prev, '']));
  const removePremise = (idx: number) => setPremises((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));

  const runCheck = async (nextPremises = premises, nextConclusion = conclusion) => {
    const list = nextPremises.map((p) => p.trim()).filter(Boolean);
    if (!list.length) { setArgError('Add at least one premise.'); setArg(null); return; }
    if (!nextConclusion.trim()) { setArgError('Add a conclusion.'); setArg(null); return; }
    setArgBusy(true); setArgError('');
    try {
      const res = await post<ArgResult>('/api/logic/check', { premises: list, conclusion: nextConclusion.trim() });
      setArg(res);
    } catch (e: any) { setArg(null); setArgError(e.message || 'Could not check that argument.'); }
    finally { setArgBusy(false); }
  };

  const applyArgPreset = (preset: typeof ARG_PRESETS[number]) => {
    setPremises(preset.premises);
    setConclusion(preset.conclusion);
    void runCheck(preset.premises, preset.conclusion);
  };

  const submitTruth = (e: FormEvent) => { e.preventDefault(); void runTruth(); };

  const classificationTone = truth?.classification === 'tautology' ? 'green' : truth?.classification === 'contradiction' ? 'red' : 'gold';
  const classificationText = truth?.classification === 'tautology' ? 'Tautology · always true' : truth?.classification === 'contradiction' ? 'Contradiction · always false' : 'Contingent · true in some rows';

  return (
    <div className="page-content logic-page">
      <PageHeader
        eyebrow="Logic Lab"
        title="Truth tables and validity checks"
        subtitle="Type a formula, build its truth table, and see instantly whether it is always true, always false, or depends on the facts. Then test a full argument for validity and see the exact row that breaks it."
        actions={<>
          <Link to="/big100" className="btn btn-ghost"><Compass size={15} /> Big 100</Link>
          <Link to="/review" className="btn btn-ghost"><Lightbulb size={15} /> Review Hub</Link>
        </>}
      />

      <div className="card logic-help">
        <div className="eyebrow"><FlaskConical size={12} /> How to write a formula</div>
        <p className="small muted">Use single letters for claims: <code>P</code>, <code>Q</code>, <code>R</code>. Use <code>~</code> for not, <code>&amp;</code> for and, <code>|</code> for or, <code>^</code> for exclusive or, <code>-&gt;</code> for if-then, and <code>&lt;-&gt;</code> for if and only if. Words like <code>not</code>, <code>and</code>, <code>or</code>, <code>implies</code>, and <code>iff</code> also work. Up to 4 variables gives a table of 16 rows or fewer.</p>
      </div>

      <section className="card logic-tool">
        <div className="card-head">
          <div><div className="eyebrow"><Table2 size={12} /> Truth table builder</div><h3>Is this formula always true?</h3></div>
          {truth && <Badge tone={classificationTone}>{classificationText}</Badge>}
        </div>
        <form onSubmit={submitTruth}>
          <div className="logic-input-row">
            <input ref={formulaRef} className="input logic-formula-input" value={formula} onChange={(e) => setFormula(e.target.value)} placeholder="e.g. (P & Q) -> P" aria-label="Logic formula" spellCheck={false} autoComplete="off" />
            <button type="submit" className="btn btn-primary" disabled={truthBusy}>{truthBusy ? <Spinner size={15} /> : <Table2 size={15} />} Build table</button>
          </div>
        </form>
        <div className="logic-symbols" aria-label="Insert symbol">
          {SYMBOLS.map((s) => <button key={s} type="button" className="chip" onClick={() => insertSymbol(s)} title={`Insert ${s}`}>{s}</button>)}
        </div>
        <div className="row gap-8 wrap logic-presets">
          <span className="tiny muted">Try:</span>
          {TRUTH_PRESETS.map((p) => <button key={p.label} type="button" className="chip" onClick={() => applyTruthPreset(p.formula)}>{p.label}</button>)}
        </div>
        {truthError && <div className="mt-12"><ErrorBox>{truthError}</ErrorBox></div>}
        {truthBusy && !truth && <Loading label="Building the table…" />}
        {truth && (
          <div className="logic-result">
            <div className="row gap-8 wrap">
              <Badge tone={classificationTone}>{classificationText}</Badge>
              <span className="tiny muted">True in {truth.trueRows} of {truth.totalRows} rows.</span>
              {truth.variables.length === 0 && <span className="tiny muted">No letter variables: the formula is a constant.</span>}
            </div>
            <div className="truth-table-wrap">
              <table className="truth-table">
                <thead>
                  <tr>
                    <th>#</th>
                    {truth.variables.map((v) => <th key={v}>{v}</th>)}
                    <th className="truth-result-col">{truth.formula}</th>
                  </tr>
                </thead>
                <tbody>
                  {truth.rows.map((row, i) => (
                    <tr key={i} className={row.value ? 'truth-true' : 'truth-false'}>
                      <td className="muted">{i + 1}</td>
                      {truth.variables.map((v) => <td key={v}><span className={cx('truth-bit', row.values[v] ? 't' : 'f')}>{row.values[v] ? 'T' : 'F'}</span></td>)}
                      <td className="truth-result-col"><span className={cx('truth-bit', row.value ? 't' : 'f')}>{row.value ? 'T' : 'F'}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="tiny muted mt-8">
              {truth.classification === 'tautology' ? 'Every row is true, so the formula holds under every assignment. No counterexample exists.' : truth.classification === 'contradiction' ? 'Every row is false, so the formula can never hold.' : `Some rows are true and some are false. The false rows are counterexamples to the claim that the formula is always true.`}
            </p>
          </div>
        )}
      </section>

      <section className="card logic-tool">
        <div className="card-head">
          <div><div className="eyebrow"><CheckCircle2 size={12} /> Validity checker</div><h3>Does the conclusion follow from the premises?</h3></div>
          {arg && <Badge tone={arg.valid ? 'green' : 'red'}>{arg.valid ? (arg.vacuous ? 'VALID · VACUOUS' : 'VALID') : 'INVALID'}</Badge>}
        </div>
        <p className="small muted">Write each premise as a formula using the same rules. The checker tests every possible true/false assignment and looks for a row where every premise is true and the conclusion is false.</p>
        <div className="logic-arg-grid">
          <div>
            <div className="field-label">Premises</div>
            {premises.map((p, i) => (
              <div key={i} className="logic-premise-row">
                <span className="premise-id">P{i + 1}</span>
                <input className="input" value={p} onChange={(e) => updatePremise(i, e.target.value)} placeholder="e.g. P -> Q" aria-label={`Premise ${i + 1}`} spellCheck={false} autoComplete="off" />
                <button type="button" className="icon-btn danger-hover" onClick={() => removePremise(i)} disabled={premises.length <= 1} title="Remove premise"><X size={15} /></button>
              </div>
            ))}
            {premises.length < 8 && <button type="button" className="btn btn-ghost btn-sm" onClick={addPremise}><Plus size={14} /> Add premise</button>}
          </div>
          <div>
            <label className="field">
              <span className="field-label">Conclusion</span>
              <input className="input" value={conclusion} onChange={(e) => setConclusion(e.target.value)} placeholder="e.g. Q" spellCheck={false} autoComplete="off" />
            </label>
            <div className="logic-arg-presets">
              <div className="tiny muted">Try a classic form:</div>
              {ARG_PRESETS.map((preset) => <button key={preset.label} type="button" className="chip" onClick={() => applyArgPreset(preset)}>{preset.label}</button>)}
            </div>
          </div>
        </div>
        <div className="row gap-8 wrap mt-12">
          <button type="button" className="btn btn-primary" onClick={() => void runCheck()} disabled={argBusy}>{argBusy ? <Spinner size={15} /> : <CheckCircle2 size={15} />} Check validity</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setPremises(['P -> Q', 'P']); setConclusion('Q'); setArg(null); setArgError(''); }}><RotateCcw size={14} /> Reset fields</button>
        </div>
        {argError && <div className="mt-12"><ErrorBox>{argError}</ErrorBox></div>}
        {arg && (
          <div className="logic-arg-result">
            <div className={cx('logic-verdict', arg.valid ? 'valid' : 'invalid')}>
              {arg.valid ? <CheckCircle2 size={22} /> : <XCircle size={22} />}
              <div>
                <strong>{arg.valid ? 'The argument is valid.' : 'The argument is invalid.'}</strong>
                {arg.valid && arg.vacuous && <p className="small muted">The premises cannot all be true at the same time. There is no row with all premises true, so no counterexample can exist. Debates usually need consistent premises to be useful.</p>}
                {arg.valid && !arg.vacuous && <p className="small muted">In every row where all premises are true, the conclusion is also true. No counterexample exists across {arg.rowCount} row{arg.rowCount === 1 ? '' : 's'}.</p>}
                {!arg.valid && <p className="small muted">There {arg.counterexampleCount === 1 ? 'is 1 row' : `are ${arg.counterexampleCount} rows`} where every premise is true and the conclusion is false. One counterexample is enough to prove invalidity.{arg.counterexampleCount > 1 ? ` The box below shows the first of ${arg.counterexampleCount} rows.` : ''}</p>}
              </div>
            </div>
            {!arg.valid && arg.counterexample && (
              <div className="logic-counterexample">
                <div className="eyebrow">Counterexample</div>
                <p className="small">Use this true/false assignment. Every premise comes out true and the conclusion comes out false:</p>
                <div className="row gap-8 wrap mt-8">
                  {arg.variables.map((v) => (
                    <span key={v} className={cx('logic-assignment', arg.counterexample?.values[v] ? 't' : 'f')}>
                      {v} = {arg.counterexample?.values[v] ? 'T' : 'F'}
                    </span>
                  ))}
                </div>
                <div className="row gap-8 wrap mt-8">
                  {arg.premises.map((p, i) => <span key={i} className="logic-formula-chip">P{i + 1}: {p} = T</span>)}
                  <span className="logic-formula-chip false">Conclusion: {arg.conclusion} = F</span>
                </div>
              </div>
            )}
            <div className="row gap-8 wrap mt-12">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setFormula(arg.premises[0] || 'P'); void runTruth(arg.premises[0] || 'P'); }}><Table2 size={14} /> Build a table for premise 1</button>
              <Link to="/big100" className="btn btn-ghost btn-sm">Learn the forms in the Big 100 <ArrowRight size={13} /></Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
