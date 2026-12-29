import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Calculator, Gauge, Ruler, Layers, BookOpen, Copy, Trash2, Save, RotateCcw, Search, Info, Sparkles, Swords, Zap, ArrowRight, History,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { cx } from '../lib/api';
import { PageHeader, Segmented, Badge } from '../components/UI';
import {
  C_LIGHT, ENERGY_BANDS, MASS_PRESETS, MASS_UNITS, SPEED_PRESETS, SPEED_UNITS, DIST_UNITS, TIME_UNITS, GLOSSARY, GLOSSARY_CATEGORIES, VERDICT_CATEGORIES, WIN_CONDITIONS,
  toNumber, fmtNum, fmtSci, fmtJoules, formatTNT, bandFor, kineticEnergy, speedConversions, formatSpeed, pixelScale, emptyVerdictDraft, sampleVerdictDraft, buildVerdictMarkdown, copyToClipboard,
  type VerdictDraft,
} from '../lib/scaling';

type LabTab = 'calc' | 'tiers' | 'verdict' | 'guide';
const LAB_TABS: { id: LabTab; label: string; icon: any; sub: string }[] = [
  { id: 'calc', label: 'Feat Calculator', icon: Calculator, sub: 'Energy, speed, pixels' },
  { id: 'tiers', label: 'Tier Ladder', icon: Layers, sub: 'Energy bands' },
  { id: 'verdict', label: 'Verdict Builder', icon: Swords, sub: 'Write a matchup call' },
  { id: 'guide', label: 'Field Guide', icon: BookOpen, sub: 'Glossary' },
];

const DRAFT_KEY = 'louie_verdict_draft_v1';
const SAVED_KEY = 'louie_verdicts_v1';
const KNOWN_UNITS = [{ value: 'm', label: 'meters', factor: 1 }, { value: 'cm', label: 'centimeters', factor: 0.01 }, { value: 'km', label: 'kilometers', factor: 1000 }, { value: 'ft', label: 'feet', factor: 0.3048 }, { value: 'in', label: 'inches', factor: 0.0254 }];
const FINDER_UNITS = [
  { value: 'J', label: 'J', factor: 1 }, { value: 'kJ', label: 'kJ', factor: 1e3 }, { value: 'MJ', label: 'MJ', factor: 1e6 }, { value: 'GJ', label: 'GJ', factor: 1e9 },
  { value: 'ton', label: 'tons TNT', factor: 4.184e9 }, { value: 'kt', label: 'kilotons TNT', factor: 4.184e12 }, { value: 'Mt', label: 'megatons TNT', factor: 4.184e15 }, { value: 'Gt', label: 'gigatons TNT', factor: 4.184e18 },
];

export function ScalingLabPage() {
  const { toast } = useApp();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab') || '';
  const tab: LabTab = (['calc', 'tiers', 'verdict', 'guide'].includes(tabParam) ? tabParam : 'calc') as LabTab;
  const setTab = (t: LabTab) => {
    const next = new URLSearchParams(params);
    if (t === 'calc') next.delete('tab'); else next.set('tab', t);
    setParams(next, { replace: true });
  };
  const copy = async (text: string, label: string) => {
    const ok = await copyToClipboard(text);
    toast(ok ? `${label} copied to the clipboard.` : 'Could not copy. Select the text and copy it manually.', ok ? 'success' : 'error');
  };
  const current = LAB_TABS.find((t) => t.id === tab) || LAB_TABS[0];

  return (
    <div className="page-content lab-page">
      <PageHeader
        eyebrow="Scaling Lab"
        title="Feat calculators & verdict builder"
        subtitle="Turn scenes into numbers, check your math against clear anchors, and write matchup verdicts people can actually follow. Every tool runs in your browser."
        actions={<>
          <Link to="/packs/powerscaler" className="btn btn-primary"><Zap size={15} /> PowerScaler Pack</Link>
          <Link to="/teachmap" className="btn btn-ghost"><Layers size={15} /> Teach Map</Link>
        </>}
      />

      <div className="lab-tabs" role="tablist" aria-label="Scaling Lab sections">
        {LAB_TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={cx('lab-tab', tab === t.id && 'active')} onClick={() => setTab(t.id)}>
              <span className="lab-tab-ico"><Icon size={17} /></span>
              <span className="min0"><strong>{t.label}</strong><span className="tiny muted">{t.sub}</span></span>
            </button>
          );
        })}
        <span className="lab-tab-current"><Sparkles size={13} /> {current.label}</span>
      </div>

      {tab === 'calc' && <FeatCalculator copy={copy} />}
      {tab === 'tiers' && <TierLadder />}
      {tab === 'verdict' && <VerdictBuilder copy={copy} toast={toast} />}
      {tab === 'guide' && <FieldGuide />}
    </div>
  );
}

/* ============================== FEAT CALCULATOR ============================== */
function FeatCalculator({ copy }: { copy: (text: string, label: string) => Promise<void> }) {
  const [sub, setSub] = useState<'energy' | 'speed' | 'pixel'>('energy');
  return (
    <div className="lab-panel">
      <div className="lab-subtabs">
        <Segmented
          value={sub}
          onChange={setSub}
          options={[
            { value: 'energy', label: <><Zap size={13} /> Kinetic energy & TNT</> },
            { value: 'speed', label: <><Gauge size={13} /> Speed</> },
            { value: 'pixel', label: <><Ruler size={13} /> Pixel scaling</> },
          ]}
        />
        <span className="tiny muted">All results update as you type. Inputs accept scientific notation like 7.342e22.</span>
      </div>
      {sub === 'energy' && <EnergyCalc copy={copy} />}
      {sub === 'speed' && <SpeedCalc copy={copy} />}
      {sub === 'pixel' && <PixelCalc copy={copy} />}
      <div className="lab-disclaimer"><Info size={14} /><span>A calculation is only as strong as its inputs. State your source scene, mass or size estimate, and speed measurement. Use ranges when the scene is unclear, and remember that calc stacking multiplies uncertainty.</span></div>
    </div>
  );
}

const selectCls = 'input lab-select';
const inputCls = 'input lab-input';

function EnergyCalc({ copy }: { copy: (text: string, label: string) => Promise<void> }) {
  const [mass, setMass] = useState('1000');
  const [massUnit, setMassUnit] = useState('kg');
  const [speed, setSpeed] = useState('343');
  const [speedUnit, setSpeedUnit] = useState('ms');

  const massKg = toNumber(mass) * (MASS_UNITS.find((u) => u.value === massUnit)?.factor || 1);
  const speedMs = toNumber(speed) * (SPEED_UNITS.find((u) => u.value === speedUnit)?.factor || 1);
  const res = useMemo(() => kineticEnergy(massKg, speedMs), [massKg, speedMs]);
  const band = bandFor(res.ke);
  const summary = res.valid
    ? [
        'Kinetic energy calculation',
        `Mass: ${fmtNum(massKg)} kg (${mass} ${MASS_UNITS.find((u) => u.value === massUnit)?.label})`,
        `Speed: ${fmtNum(speedMs)} m/s = ${fmtNum(speedMs * 3.6)} km/h = Mach ${fmtNum(speedMs / 343)} = ${fmtNum((speedMs / C_LIGHT) * 100)}% c`,
        res.wasRelativistic ? `Relativistic KE (gamma - 1)mc^2: ${fmtJoules(res.ke)} (${formatTNT(res.ke)})` : `KE = 0.5 * m * v^2: ${fmtJoules(res.ke)} (${formatTNT(res.ke)})`,
        `Teaching band: ${band.label} (${band.range})`,
        res.warning ? `Note: ${res.warning}` : '',
      ].filter(Boolean).join(String.fromCharCode(10))
    : '';

  return (
    <div className="lab-calc-grid">
      <section className="card lab-card">
        <div className="card-head"><div><div className="eyebrow">Step 1</div><h3>Mass and speed</h3></div><Badge tone="purple">KE = ½mv²</Badge></div>
        <div className="lab-field">
          <label className="field-label" htmlFor="ke-mass">Mass</label>
          <div className="lab-input-row">
            <input id="ke-mass" className={inputCls} value={mass} onChange={(e) => setMass(e.target.value)} inputMode="decimal" placeholder="1000" />
            <select className={selectCls} value={massUnit} onChange={(e) => setMassUnit(e.target.value)} aria-label="Mass unit">{MASS_UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}</select>
          </div>
          <select className={selectCls} value="" onChange={(e) => { const p = MASS_PRESETS[Number(e.target.value)]; if (p) { setMass(String(p.kg)); setMassUnit('kg'); } }} aria-label="Mass preset">
            <option value="">Load a mass preset…</option>
            {MASS_PRESETS.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
          </select>
          <span className="field-hint">{Number.isFinite(massKg) && massKg > 0 ? `= ${fmtNum(massKg)} kg` : 'Enter a positive mass.'}</span>
        </div>
        <div className="lab-field">
          <label className="field-label" htmlFor="ke-speed">Speed</label>
          <div className="lab-input-row">
            <input id="ke-speed" className={inputCls} value={speed} onChange={(e) => setSpeed(e.target.value)} inputMode="decimal" placeholder="343" />
            <select className={selectCls} value={speedUnit} onChange={(e) => setSpeedUnit(e.target.value)} aria-label="Speed unit">{SPEED_UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}</select>
          </div>
          <select className={selectCls} value="" onChange={(e) => { const p = SPEED_PRESETS[Number(e.target.value)]; if (p) { setSpeed(String(p.ms)); setSpeedUnit('ms'); } }} aria-label="Speed preset">
            <option value="">Load a speed preset…</option>
            {SPEED_PRESETS.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
          </select>
          <span className="field-hint">{Number.isFinite(speedMs) && speedMs > 0 ? `= ${formatSpeed(speedMs).ms} · ${formatSpeed(speedMs).mach} · ${formatSpeed(speedMs).c}` : 'Enter a positive speed.'}</span>
        </div>
        <p className="tiny muted">Formula: KE = ½mv² for ordinary speeds; relativistic KE = (γ − 1)mc² is applied automatically at 0.1c and above. Faster-than-light feats cannot use kinetic energy.</p>
      </section>

      <section className={cx('card lab-card lab-result', res.valid ? '' : 'lab-result-off')}>
        <div className="card-head"><div><div className="eyebrow">Result</div><h3>Feat energy</h3></div>{res.valid && <Badge tone="purple">{res.wasRelativistic ? 'RELATIVISTIC' : 'CLASSICAL'}</Badge>}</div>
        {res.valid ? (
          <>
            <div className="lab-result-big">{fmtJoules(res.ke)}</div>
            <div className="lab-result-sub">{formatTNT(res.ke)}</div>
            <div className="lab-result-band" style={{ borderColor: `${band.tone}66`, background: `${band.tone}14` }}>
              <span className="tier-dot" style={{ background: band.tone }} />
              <div className="grow"><strong>{band.label}</strong><div className="tiny muted">{band.range} · {band.example}</div></div>
            </div>
            {res.wasRelativistic && (
              <div className="lab-warning"><Info size={14} /><span>Simple ½mv² would give {fmtJoules(res.classical)}. At {fmtNum((speedMs / C_LIGHT) * 100)}% of light, that answer is too low and the relativistic result is used.</span></div>
            )}
            {!res.wasRelativistic && res.warning && <div className="lab-warning"><Info size={14} /><span>{res.warning}</span></div>}
            <div className="lab-mini-grid">
              <div><span className="tiny muted">Joules</span><strong>{fmtSci(res.ke)} J</strong></div>
              <div><span className="tiny muted">TNT</span><strong>{formatTNT(res.ke)}</strong></div>
              <div><span className="tiny muted">Band</span><strong>{band.label}</strong></div>
            </div>
            <div className="row gap-8 wrap">
              <button className="btn btn-ghost" onClick={() => void copy(summary, 'Calculation')}><Copy size={15} /> Copy result</button>
              <button className="btn btn-ghost" onClick={() => { setMass('1000'); setMassUnit('kg'); setSpeed('343'); setSpeedUnit('ms'); }}><RotateCcw size={14} /> Reset</button>
            </div>
          </>
        ) : (
          <div className="lab-empty"><Info size={22} /><strong>Cannot calculate yet</strong><p className="small muted">{res.warning}</p></div>
        )}
        <p className="tiny muted">Teaching bands are approximate study anchors, not official tier labels.</p>
      </section>
    </div>
  );
}

function SpeedCalc({ copy }: { copy: (text: string, label: string) => Promise<void> }) {
  const [mode, setMode] = useState<'distance' | 'convert'>('distance');
  const [dist, setDist] = useState('100');
  const [distUnit, setDistUnit] = useState('m');
  const [time, setTime] = useState('9.58');
  const [timeUnit, setTimeUnit] = useState('s');
  const [spd, setSpd] = useState('343');
  const [spdUnit, setSpdUnit] = useState('ms');

  let ms = NaN;
  if (mode === 'distance') {
    const m = toNumber(dist) * (DIST_UNITS.find((u) => u.value === distUnit)?.factor || 1);
    const s = toNumber(time) * (TIME_UNITS.find((u) => u.value === timeUnit)?.factor || 1);
    if (m > 0 && s > 0) ms = m / s;
  } else {
    ms = toNumber(spd) * (SPEED_UNITS.find((u) => u.value === spdUnit)?.factor || 1);
    if (!(ms > 0)) ms = NaN;
  }
  const valid = Number.isFinite(ms) && ms > 0;
  const conv = valid ? speedConversions(ms) : null;
  const summary = valid && conv ? [
    'Speed calculation',
    mode === 'distance' ? `Distance: ${dist} ${distUnit} in ${time} ${timeUnit}` : `Input: ${spd} × ${SPEED_UNITS.find((u) => u.value === spdUnit)?.label}`,
    `Speed: ${formatSpeed(ms).ms}`,
    `= ${formatSpeed(ms).kmh}`,
    `= ${formatSpeed(ms).mach}`,
    `= ${formatSpeed(ms).c}`,
    `Mach uses 343 m/s for air at 20 °C; c = 299,792,458 m/s.`,
  ].join(String.fromCharCode(10)) : '';

  return (
    <div className="lab-calc-grid">
      <section className="card lab-card">
        <div className="card-head"><div><div className="eyebrow">Speed</div><h3>{mode === 'distance' ? 'Distance and time' : 'Unit converter'}</h3></div><Badge tone="blue">v = d ÷ t</Badge></div>
        <Segmented value={mode} onChange={setMode} options={[{ value: 'distance', label: 'Distance & time' }, { value: 'convert', label: 'Convert a speed' }]} />
        {mode === 'distance' ? (
          <>
            <div className="lab-field">
              <label className="field-label" htmlFor="sp-dist">Distance</label>
              <div className="lab-input-row">
                <input id="sp-dist" className={inputCls} value={dist} onChange={(e) => setDist(e.target.value)} inputMode="decimal" />
                <select className={selectCls} value={distUnit} onChange={(e) => setDistUnit(e.target.value)} aria-label="Distance unit">{DIST_UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}</select>
              </div>
            </div>
            <div className="lab-field">
              <label className="field-label" htmlFor="sp-time">Time</label>
              <div className="lab-input-row">
                <input id="sp-time" className={inputCls} value={time} onChange={(e) => setTime(e.target.value)} inputMode="decimal" />
                <select className={selectCls} value={timeUnit} onChange={(e) => setTimeUnit(e.target.value)} aria-label="Time unit">{TIME_UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}</select>
              </div>
              <span className="field-hint">Tip: measure frames from the source video, then convert frames ÷ fps to seconds.</span>
            </div>
            <div className="lab-preset-row">
              <button className="chip" onClick={() => { setDist('100'); setDistUnit('m'); setTime('9.58'); setTimeUnit('s'); }}>Sprinter</button>
              <button className="chip" onClick={() => { setDist('5000'); setDistUnit('m'); setTime('20'); setTimeUnit('s'); }}>5 km in 20 s</button>
              <button className="chip" onClick={() => { setDist('343'); setDistUnit('m'); setTime('1'); setTimeUnit('s'); }}>Mach 1</button>
              <button className="chip" onClick={() => { setDist('299792458'); setDistUnit('m'); setTime('1'); setTimeUnit('s'); }}>Light speed</button>
            </div>
          </>
        ) : (
          <>
            <div className="lab-field">
              <label className="field-label" htmlFor="sp-val">Speed</label>
              <div className="lab-input-row">
                <input id="sp-val" className={inputCls} value={spd} onChange={(e) => setSpd(e.target.value)} inputMode="decimal" />
                <select className={selectCls} value={spdUnit} onChange={(e) => setSpdUnit(e.target.value)} aria-label="Speed unit">{SPEED_UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}</select>
              </div>
            </div>
            <div className="lab-field">
              <label className="field-label" htmlFor="sp-preset">Presets</label>
              <select id="sp-preset" className={selectCls} value="" onChange={(e) => { const p = SPEED_PRESETS[Number(e.target.value)]; if (p) { setSpd(String(p.ms)); setSpdUnit('ms'); } }}>
                <option value="">Choose a reference speed…</option>
                {SPEED_PRESETS.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
              </select>
            </div>
          </>
        )}
        <p className="tiny muted">Mach depends on the medium: about 343 m/s in air at 20 °C, 1,480 m/s in water, and 5,960 m/s in steel.</p>
      </section>

      <section className={cx('card lab-card lab-result', valid ? '' : 'lab-result-off')}>
        <div className="card-head"><div><div className="eyebrow">Result</div><h3>Speed in every unit</h3></div>{valid && <Badge tone="blue">MACH {fmtNum(ms / 343)}</Badge>}</div>
        {valid && conv ? (
          <>
            <div className="lab-result-big">{fmtNum(conv.ms)} <span>m/s</span></div>
            <div className="lab-result-sub">{fmtNum(conv.kmh)} km/h · {fmtNum(conv.mph)} mph</div>
            <div className="lab-mini-grid lab-mini-4">
              <div><span className="tiny muted">km/h</span><strong>{fmtNum(conv.kmh)}</strong></div>
              <div><span className="tiny muted">Mach (air, 20 °C)</span><strong>{fmtNum(conv.kmhMach)}</strong></div>
              <div><span className="tiny muted">Fraction of c</span><strong>{conv.cFrac >= 0.001 ? `${fmtNum(conv.cPercent)}%` : fmtSci(conv.cFrac)}</strong></div>
              <div><span className="tiny muted">mph</span><strong>{fmtNum(conv.mph)}</strong></div>
            </div>
            {conv.cFrac >= 1 && <div className="lab-warning"><Info size={14} /><span>This is at or above light speed. A massive object cannot reach c under real relativity, so treat this as a setting-specific ability, not a kinetic energy feat.</span></div>}
            <div className="row gap-8 wrap">
              <button className="btn btn-ghost" onClick={() => void copy(summary, 'Speed result')}><Copy size={15} /> Copy result</button>
            </div>
            <p className="tiny muted">Reminder: this computes speed. A travel feat does not automatically prove combat speed or reactions.</p>
          </>
        ) : (
          <div className="lab-empty"><Info size={22} /><strong>Enter positive values</strong><p className="small muted">Distance and time (or a speed) must be greater than zero.</p></div>
        )}
      </section>
    </div>
  );
}

function PixelCalc({ copy }: { copy: (text: string, label: string) => Promise<void> }) {
  const [knownM, setKnownM] = useState('1.8');
  const [knownUnit, setKnownUnit] = useState('m');
  const [knownPx, setKnownPx] = useState('90');
  const [targetPx, setTargetPx] = useState('420');
  const [refMass, setRefMass] = useState('70');
  const [distPx, setDistPx] = useState('');
  const [timeS, setTimeS] = useState('');

  const knownMeters = toNumber(knownM) * (KNOWN_UNITS.find((u) => u.value === knownUnit)?.factor || 1);
  const res = pixelScale(knownMeters, toNumber(knownPx), toNumber(targetPx), toNumber(distPx), toNumber(timeS));
  const heightFactor = res.valid ? res.targetM / knownMeters : NaN;
  const massKg = res.valid && Number.isFinite(heightFactor) && toNumber(refMass) > 0 ? toNumber(refMass) * Math.pow(heightFactor, 3) : NaN;
  const speed = res.speedMs && res.speedMs > 0 ? speedConversions(res.speedMs) : null;
  const summary = res.valid ? [
    'Pixel scaling calculation',
    `Reference: ${fmtNum(knownMeters)} m = ${fmtNum(toNumber(knownPx))} px (${fmtNum(res.ratio)} m/px)`,
    `Target: ${fmtNum(toNumber(targetPx))} px = ${fmtNum(res.targetM)} m`,
    Number.isFinite(massKg) ? `Square-cube mass estimate: ${fmtNum(heightFactor)}^3 × ${fmtNum(toNumber(refMass))} kg = ${fmtNum(massKg)} kg (same shape and density)` : '',
    speed ? `Distance moved: ${fmtNum(toNumber(distPx))} px in ${fmtNum(toNumber(timeS))} s = ${formatSpeed(speed.ms).ms} = ${formatSpeed(speed.ms).kmh} = ${formatSpeed(speed.ms).mach} = ${formatSpeed(speed.ms).c}` : '',
    'Assumes both objects are on the same depth plane and measured consistently.',
  ].filter(Boolean).join(String.fromCharCode(10)) : '';

  return (
    <div className="lab-calc-grid">
      <section className="card lab-card">
        <div className="card-head"><div><div className="eyebrow">Pixel scaling</div><h3>Reference and target</h3></div><Badge tone="green">size = known × (px ÷ px)</Badge></div>
        <div className="lab-two">
          <div className="lab-field">
            <label className="field-label" htmlFor="px-known">Known height / length</label>
            <div className="lab-input-row">
              <input id="px-known" className={inputCls} value={knownM} onChange={(e) => setKnownM(e.target.value)} inputMode="decimal" />
              <select className={selectCls} value={knownUnit} onChange={(e) => setKnownUnit(e.target.value)} aria-label="Known size unit">{KNOWN_UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}</select>
            </div>
          </div>
          <div className="lab-field">
            <label className="field-label" htmlFor="px-knownpx">Reference pixels</label>
            <input id="px-knownpx" className={inputCls} value={knownPx} onChange={(e) => setKnownPx(e.target.value)} inputMode="decimal" />
          </div>
        </div>
        <div className="lab-two">
          <div className="lab-field">
            <label className="field-label" htmlFor="px-targetpx">Target pixels</label>
            <input id="px-targetpx" className={inputCls} value={targetPx} onChange={(e) => setTargetPx(e.target.value)} inputMode="decimal" />
          </div>
          <div className="lab-field">
            <label className="field-label" htmlFor="px-mass">Reference mass for square-cube estimate (kg)</label>
            <input id="px-mass" className={inputCls} value={refMass} onChange={(e) => setRefMass(e.target.value)} inputMode="decimal" />
          </div>
        </div>
        <div className="lab-two">
          <div className="lab-field">
            <label className="field-label" htmlFor="px-dist">Distance moved, optional (pixels)</label>
            <input id="px-dist" className={inputCls} value={distPx} onChange={(e) => setDistPx(e.target.value)} inputMode="decimal" placeholder="e.g. 500" />
          </div>
          <div className="lab-field">
            <label className="field-label" htmlFor="px-time">Time, optional (seconds)</label>
            <input id="px-time" className={inputCls} value={timeS} onChange={(e) => setTimeS(e.target.value)} inputMode="decimal" placeholder="e.g. 0.1" />
          </div>
        </div>
        <p className="tiny muted">Mass estimate uses the square-cube law: if height grows by k, mass grows by k³ at the same density and shape. Real bodies may differ.</p>
      </section>

      <section className={cx('card lab-card lab-result', res.valid ? '' : 'lab-result-off')}>
        <div className="card-head"><div><div className="eyebrow">Result</div><h3>Target size & speed</h3></div>{res.valid && <Badge tone="green">1 PX = {fmtNum(res.ratio)} M</Badge>}</div>
        {res.valid ? (
          <>
            <div className="lab-result-big">{fmtNum(res.targetM)} <span>m</span></div>
            <div className="lab-result-sub">{res.targetM >= 1000 ? `${fmtNum(res.targetM / 1000)} km` : `${fmtNum(res.targetM * 100)} cm`} · {fmtNum(heightFactor)}× the reference height</div>
            <div className="lab-mini-grid">
              <div><span className="tiny muted">Scale</span><strong>{fmtSci(res.ratio)} m/px</strong></div>
              <div><span className="tiny muted">Square-cube mass</span><strong>{Number.isFinite(massKg) ? `${fmtNum(massKg)} kg${massKg >= 1000 ? ` ≈ ${fmtNum(massKg / 1000)} t` : ''}` : '—'}</strong></div>
              <div><span className="tiny muted">Pixels per meter</span><strong>{fmtNum(1 / res.ratio)} px/m</strong></div>
            </div>
            {speed && (
              <div className="lab-result-band" style={{ borderColor: '#46d9e855', background: '#46d9e812' }}>
                <Gauge size={16} />
                <div className="grow"><strong>{formatSpeed(speed.ms).ms} · {formatSpeed(speed.ms).kmh}</strong><div className="tiny muted">{formatSpeed(speed.ms).mach} · {formatSpeed(speed.ms).c} (based on the optional pixel distance and time)</div></div>
              </div>
            )}
            <div className="lab-warning"><Info size={14} /><span>Perspective check: both objects must be on the same depth plane. If one is closer to the camera, this estimate is unreliable.</span></div>
            <div className="row gap-8 wrap">
              <button className="btn btn-ghost" onClick={() => void copy(summary, 'Pixel scaling result')}><Copy size={15} /> Copy result</button>
              <button className="btn btn-ghost" onClick={() => { setKnownM('1.8'); setKnownUnit('m'); setKnownPx('90'); setTargetPx('420'); setRefMass('70'); setDistPx(''); setTimeS(''); }}><RotateCcw size={14} /> Reset</button>
            </div>
          </>
        ) : (
          <div className="lab-empty"><Info size={22} /><strong>Enter measurements</strong><p className="small muted">{res.message}</p></div>
        )}
        <p className="tiny muted">Show the image, your pixel counts, and your reference height so others can check the work.</p>
      </section>
    </div>
  );
}

/* ============================== TIER LADDER ============================== */
function TierLadder() {
  const [value, setValue] = useState('1');
  const [unit, setUnit] = useState('ton');
  const joules = toNumber(value) * (FINDER_UNITS.find((u) => u.value === unit)?.factor || 1);
  const valid = Number.isFinite(joules) && joules > 0;
  const band = valid ? bandFor(joules) : null;

  return (
    <div className="lab-panel">
      <div className="card lab-finder">
        <div className="grow">
          <div className="eyebrow">Band finder</div>
          <h3>Where does this feat land?</h3>
          <p className="small muted">Type an energy value to find its approximate band on the teaching ladder.</p>
        </div>
        <div className="lab-input-row lab-finder-row">
          <input className={inputCls} value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" aria-label="Energy value" />
          <select className={selectCls} value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Energy unit">{FINDER_UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}</select>
        </div>
        {band && (
          <div className="lab-result-band lab-finder-result" style={{ borderColor: `${band.tone}66`, background: `${band.tone}14` }}>
            <span className="tier-dot" style={{ background: band.tone }} />
            <div className="grow">
              <strong>{band.label} · {band.range}</strong>
              <div className="tiny muted">{fmtJoules(joules)} = {formatTNT(joules)} · {band.example}</div>
            </div>
          </div>
        )}
      </div>

      <div className="lab-disclaimer"><Info size={14} /><span>These are approximate teaching bands built from everyday anchors (TNT equivalents, kinetic energy, and gravitational binding energy). They are not official tier rules. Fan communities use different labels and cutoffs, and a tier never decides a fight by itself.</span></div>

      <div className="tier-ladder">
        {ENERGY_BANDS.map((b) => (
          <div key={b.id} className={cx('tier-row card', band?.id === b.id && 'active')} style={{ ['--tier-color' as any]: b.tone }}>
            <span className="tier-dot" style={{ background: b.tone }} />
            <div className="tier-main"><strong>{b.label}</strong><span className="tiny muted">{b.example}</span></div>
            <div className="tier-range">{b.range}</div>
          </div>
        ))}
      </div>

      <div className="card lab-note">
        <div className="eyebrow">Beyond joules</div>
        <h3>Energy is not the whole ladder</h3>
        <p className="small muted">Above universal scales, energy comparisons stop being useful. Dimensional, conceptual, and cosmological claims depend on definitions, mechanisms, and the tiering system you agreed to use. A statement like “destroyed a 4D realm” needs a size, a mechanism, and a relevance check before it becomes a verdict. The PowerScaler Pack covers this in <Link to="/learn/dimensional-and-cosmology-scaling" className="link-btn">Dimensional and cosmology scaling <ArrowRight size={12} /></Link>.</p>
      </div>
    </div>
  );
}

/* ============================== VERDICT BUILDER ============================== */
function loadSaved(): { id: string; name: string; savedAt: string; draft: VerdictDraft }[] {
  try { const raw = localStorage.getItem(SAVED_KEY); const arr = raw ? JSON.parse(raw) : []; return Array.isArray(arr) ? arr : []; } catch { return []; }
}
function loadDraft(): VerdictDraft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      const base = emptyVerdictDraft();
      return { ...base, ...d, rows: { ...base.rows, ...(d.rows || {}) } };
    }
  } catch { /* ignore */ }
  return emptyVerdictDraft();
}

function VerdictBuilder({ copy, toast }: { copy: (text: string, label: string) => Promise<void>; toast: (text: string, type?: any) => void }) {
  const [draft, setDraft] = useState<VerdictDraft>(loadDraft);
  const [saved, setSaved] = useState(loadSaved);
  const [showPreview, setShowPreview] = useState(true);
  const markdown = useMemo(() => buildVerdictMarkdown(draft), [draft]);
  const nameA = draft.fighterA.trim() || 'Fighter A';
  const nameB = draft.fighterB.trim() || 'Fighter B';

  useEffect(() => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* ignore */ } }, [draft]);
  const patch = (p: Partial<VerdictDraft>) => setDraft((d) => ({ ...d, ...p }));
  const patchRow = (key: string, side: 'a' | 'b', value: string) => setDraft((d) => ({ ...d, rows: { ...d.rows, [key]: { ...(d.rows[key] || { a: '', b: '' }), [side]: value } } }));

  const saveVerdict = () => {
    if (!draft.fighterA.trim() && !draft.fighterB.trim()) { toast('Add at least one fighter name before saving.', 'info'); return; }
    const entry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: `${nameA} vs ${nameB}`, savedAt: new Date().toISOString(), draft };
    const next = [entry, ...saved].slice(0, 12);
    setSaved(next);
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    toast('Verdict saved on this device.', 'success');
  };
  const deleteSaved = (id: string) => {
    const next = saved.filter((s) => s.id !== id);
    setSaved(next);
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  return (
    <div className="lab-panel">
      <div className="verdict-toolbar card">
        <div className="grow min0">
          <div className="eyebrow">Verdict Builder</div>
          <h3 className="ellipsis">{nameA} <span className="muted">vs</span> {nameB}</h3>
        </div>
        <div className="row gap-8 wrap">
          <button className="btn btn-ghost btn-sm" onClick={() => setDraft(sampleVerdictDraft())}><Sparkles size={14} /> Load sample</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setDraft(emptyVerdictDraft())}><RotateCcw size={14} /> Clear</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setShowPreview((v) => !v)}>{showPreview ? 'Hide preview' : 'Show preview'}</button>
          <button className="btn btn-ghost btn-sm" onClick={() => void copy(markdown, 'Markdown verdict')}><Copy size={14} /> Copy Markdown</button>
          <button className="btn btn-primary btn-sm" onClick={saveVerdict}><Save size={14} /> Save verdict</button>
        </div>
      </div>

      <div className="verdict-layout">
        <section className="card lab-card">
          <div className="card-head"><div><div className="eyebrow">Step 1</div><h3>Fighters and rules</h3></div></div>
          <div className="lab-two">
            <div className="lab-field"><label className="field-label" htmlFor="vb-a">Fighter A</label><input id="vb-a" className={inputCls} value={draft.fighterA} onChange={(e) => patch({ fighterA: e.target.value })} placeholder="e.g. Kira" /></div>
            <div className="lab-field"><label className="field-label" htmlFor="vb-b">Fighter B</label><input id="vb-b" className={inputCls} value={draft.fighterB} onChange={(e) => patch({ fighterB: e.target.value })} placeholder="e.g. Dax" /></div>
          </div>
          <div className="lab-field">
            <label className="field-label" htmlFor="vb-rules">Ruleset</label>
            <textarea id="vb-rules" className="input" rows={3} value={draft.rules} onChange={(e) => patch({ rules: e.target.value })} placeholder="Versions · canon · speed equalized? · arena · starting distance · gear · mindset · win condition" />
            <span className="field-hint">A verdict is only fair under stated rules. Write them before comparing feats.</span>
          </div>
          <div className="row gap-8 wrap">
            <button className="chip" onClick={() => patch({ rules: `${draft.rules ? `${draft.rules} · ` : ''}Speed equalized` })}>+ Speed equalized</button>
            <button className="chip" onClick={() => patch({ rules: `${draft.rules ? `${draft.rules} · ` : ''}In character` })}>+ In character</button>
            <button className="chip" onClick={() => patch({ rules: `${draft.rules ? `${draft.rules} · ` : ''}No prep` })}>+ No prep</button>
            <button className="chip" onClick={() => patch({ rules: `${draft.rules ? `${draft.rules} · ` : ''}20 m apart` })}>+ 20 m apart</button>
          </div>
        </section>

        <section className="card lab-card">
          <div className="card-head"><div><div className="eyebrow">Step 3</div><h3>Verdict</h3></div><Badge tone={draft.winner === 'Draw' || draft.winner === 'Inconclusive' ? 'gray' : 'purple'}>{draft.confidence.toUpperCase()} CONFIDENCE</Badge></div>
          <div className="lab-field">
            <span className="field-label">Winner</span>
            <Segmented
              value={draft.winner}
              onChange={(v) => patch({ winner: v })}
              options={[
                { value: 'A', label: nameA.length > 14 ? `${nameA.slice(0, 14)}…` : nameA },
                { value: 'B', label: nameB.length > 14 ? `${nameB.slice(0, 14)}…` : nameB },
                { value: 'Draw', label: 'Draw' },
                { value: 'Inconclusive', label: 'Inconclusive' },
              ]}
            />
          </div>
          <div className="lab-two">
            <div className="lab-field">
              <label className="field-label" htmlFor="vb-wincon">Win condition</label>
              <select id="vb-wincon" className={selectCls} value={draft.winCondition} onChange={(e) => patch({ winCondition: e.target.value })}>{WIN_CONDITIONS.map((w) => <option key={w} value={w}>{w}</option>)}</select>
            </div>
            <div className="lab-field">
              <span className="field-label">Confidence</span>
              <Segmented value={draft.confidence} onChange={(v) => patch({ confidence: v })} options={[{ value: 'Low', label: 'Low' }, { value: 'Medium', label: 'Medium' }, { value: 'High', label: 'High' }]} />
            </div>
          </div>
          <div className="lab-field">
            <label className="field-label" htmlFor="vb-reasoning">Reasoning</label>
            <textarea id="vb-reasoning" className="input" rows={4} value={draft.reasoning} onChange={(e) => patch({ reasoning: e.target.value })} placeholder="Win paths for both fighters, the key interaction, and what would change your mind." />
            <span className="field-hint">State each fighter’s win path and why the opponent can or cannot stop it. Do not just count category wins.</span>
          </div>
        </section>
      </div>

      <section className="card lab-card">
        <div className="card-head"><div><div className="eyebrow">Step 2</div><h3>Category comparison</h3></div><span className="tiny muted">Blank rows become “—” in the Markdown.</span></div>
        <div className="verdict-cat-head"><span>Category</span><strong>{nameA}</strong><strong>{nameB}</strong></div>
        {VERDICT_CATEGORIES.map((c) => (
          <div key={c.key} className="verdict-cat-row">
            <div className="verdict-cat-label"><strong>{c.label}</strong><span className="tiny muted">{c.hint}</span></div>
            <input className={inputCls} value={draft.rows[c.key]?.a || ''} onChange={(e) => patchRow(c.key, 'a', e.target.value)} placeholder={`${nameA}: evidence for ${c.label.toLowerCase()}`} aria-label={`${c.label} for ${nameA}`} />
            <input className={inputCls} value={draft.rows[c.key]?.b || ''} onChange={(e) => patchRow(c.key, 'b', e.target.value)} placeholder={`${nameB}: evidence for ${c.label.toLowerCase()}`} aria-label={`${c.label} for ${nameB}`} />
          </div>
        ))}
      </section>

      {showPreview && (
        <section className="card lab-card">
          <div className="card-head"><div><div className="eyebrow">Output</div><h3>Markdown preview</h3></div><button className="btn btn-ghost btn-sm" onClick={() => void copy(markdown, 'Markdown verdict')}><Copy size={14} /> Copy Markdown</button></div>
          <pre className="verdict-preview">{markdown}</pre>
        </section>
      )}

      <section className="card lab-card">
        <div className="card-head"><div><div className="eyebrow">Saved on this device</div><h3>Your verdict library</h3></div><Badge tone="blue"><History size={12} /> {saved.length} saved</Badge></div>
        {saved.length === 0 ? (
          <p className="small muted">No saved verdicts yet. Build one above and press “Save verdict.” Up to 12 verdicts stay in this browser.</p>
        ) : (
          <div className="verdict-saved">
            {saved.map((s) => (
              <div key={s.id} className="verdict-saved-row">
                <div className="grow min0"><strong className="ellipsis">{s.name}</strong><div className="tiny muted">{s.draft.winner === 'A' ? (s.draft.fighterA || 'Fighter A') : s.draft.winner === 'B' ? (s.draft.fighterB || 'Fighter B') : s.draft.winner} · {s.draft.confidence} confidence · {new Date(s.savedAt).toLocaleDateString()}</div></div>
                <button className="btn btn-ghost btn-sm" onClick={() => { setDraft({ ...emptyVerdictDraft(), ...s.draft, rows: { ...emptyVerdictDraft().rows, ...(s.draft.rows || {}) } }); toast(`Loaded “${s.name}”.`, 'info'); }}>Load</button>
                <button className="icon-btn" onClick={() => deleteSaved(s.id)} title="Delete saved verdict" aria-label={`Delete ${s.name}`}><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

/* ============================== FIELD GUIDE ============================== */
function FieldGuide() {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const query = q.trim().toLowerCase();
  const list = GLOSSARY.filter((g) => (cat === 'All' || g.category === cat) && (!query || `${g.term} ${g.def} ${g.category}`.toLowerCase().includes(query)));
  return (
    <div className="lab-panel">
      <div className="card lab-guide-bar">
        <div className="search-box grow"><Search size={16} /><input className="input" placeholder="Search the field guide: AP, calc stacking, equalization, GBE…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="branch-pills">{GLOSSARY_CATEGORIES.map((c) => <button key={c} className={cx('chip', cat === c && 'active')} onClick={() => setCat(c)}>{c}<span className="chip-count">{c === 'All' ? GLOSSARY.length : GLOSSARY.filter((g) => g.category === c).length}</span></button>)}</div>
      </div>
      <div className="row between"><span className="tiny muted">{list.length} term{list.length === 1 ? '' : 's'}</span><Link to="/packs/powerscaler" className="link-btn">Learn these in the PowerScaler Pack <ArrowRight size={12} /></Link></div>
      {list.length === 0 ? (
        <div className="card lab-empty"><Search size={22} /><strong>No terms match “{q}”</strong><p className="small muted">Try a shorter word, or switch to “All.”</p></div>
      ) : (
        <div className="guide-grid">
          {list.map((g) => (
            <div key={g.term} className="card guide-card">
              <div className="row between gap-8"><strong>{g.term}</strong><span className="guide-cat">{g.category}</span></div>
              <p className="small muted">{g.def}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
