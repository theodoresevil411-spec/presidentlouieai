import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Pause, RotateCcw, SkipForward, SkipBack, Timer, Shuffle, ArrowRight, Volume2, VolumeX } from 'lucide-react';
import { PageHeader } from '../components/UI';
import { cx } from '../lib/api';

interface Stage { name: string; seconds: number }
interface Preset { id: string; name: string; blurb: string; stages: Stage[] }

const PRESETS: Preset[] = [
  {
    id: 'quick-spar', name: 'Quick Spar', blurb: 'Fast practice round for one topic.',
    stages: [{ name: 'Opening', seconds: 120 }, { name: 'Rebuttal', seconds: 60 }, { name: 'Closing', seconds: 30 }],
  },
  {
    id: 'full-round', name: 'Full Round', blurb: 'A complete formal debate with cross-examination.',
    stages: [{ name: 'Opening', seconds: 240 }, { name: 'Cross-exam', seconds: 120 }, { name: 'Rebuttal', seconds: 120 }, { name: 'Closing', seconds: 180 }],
  },
  {
    id: 'prep-and-speech', name: 'Prep and Speech', blurb: 'Prepare, deliver, then take questions.',
    stages: [{ name: 'Prep', seconds: 300 }, { name: 'Speech', seconds: 180 }, { name: 'Q&A', seconds: 120 }],
  },
  {
    id: 'lightning', name: 'Lightning Drill', blurb: 'Three one-minute bursts.',
    stages: [{ name: 'Round 1', seconds: 60 }, { name: 'Round 2', seconds: 60 }, { name: 'Round 3', seconds: 60 }],
  },
];

const MOTIONS = [
  'This house would ban homework in high school.',
  'This house believes social media does more harm than good.',
  'This house would make voting mandatory.',
  'This house regrets the rise of short-form video.',
  'This house believes artificial intelligence should be allowed to grade essays.',
  'This house would replace final exams with open projects.',
  'This house believes money can buy happiness.',
  'This house would give every citizen a free basic income.',
  'This house believes video games are art.',
  'This house would make public transport free.',
  'This house believes failure is a better teacher than success.',
  'This house would require all students to learn logic.',
];

const fmt = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

export function DebateTimerPage() {
  const [presetId, setPresetId] = useState('quick-spar');
  const [custom, setCustom] = useState<Stage[] | null>(null);
  const [stageIdx, setStageIdx] = useState(0);
  const [remaining, setRemaining] = useState(PRESETS[0].stages[0].seconds);
  const [running, setRunning] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [motion, setMotion] = useState(MOTIONS[0]);
  const audioRef = useRef<AudioContext | null>(null);
  const lastBeepRef = useRef(-1);

  const preset = PRESETS.find((p) => p.id === presetId) || PRESETS[0];
  const stages = custom || preset.stages;
  const stage = stages[Math.min(stageIdx, stages.length - 1)];
  const total = stage.seconds;
  const pct = total > 0 ? Math.max(0, Math.min(100, ((total - remaining) / total) * 100)) : 0;
  const totalRound = useMemo(() => stages.reduce((n, s) => n + s.seconds, 0), [stages]);

  const beep = (freq: number, ms: number) => {
    if (!soundOn) return;
    try {
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      audioRef.current ||= new Ctx();
      const ctx = audioRef.current as AudioContext;
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + ms / 1000);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + ms / 1000 + 0.02);
    } catch { /* sound is optional */ }
  };

  const pickPreset = (id: string) => {
    const p = PRESETS.find((x) => x.id === id) || PRESETS[0];
    setPresetId(id); setCustom(null); setStageIdx(0); setRemaining(p.stages[0].seconds); setRunning(false); lastBeepRef.current = -1;
  };

  const goStage = (idx: number) => {
    const clamped = Math.max(0, Math.min(stages.length - 1, idx));
    setStageIdx(clamped); setRemaining(stages[clamped].seconds); lastBeepRef.current = -1;
  };

  const reset = () => { setRunning(false); setRemaining(stage.seconds); lastBeepRef.current = -1; };

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((r) => r - 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (!running) return;
    if (remaining === 10) beep(660, 120);
    if (remaining > 0 && remaining <= 5 && lastBeepRef.current !== remaining) { lastBeepRef.current = remaining; beep(880, 90); }
    if (remaining <= 0) {
      beep(440, 500);
      if (stageIdx < stages.length - 1) {
        const next = stageIdx + 1;
        setStageIdx(next); setRemaining(stages[next].seconds); lastBeepRef.current = -1;
      } else {
        setRunning(false); setRemaining(0);
      }
    }
  }, [remaining, running, stageIdx, stages]);

  const updateStage = (idx: number, field: 'name' | 'seconds', value: string) => {
    const base = stages.map((s) => ({ ...s }));
    if (field === 'name') base[idx].name = value.slice(0, 28) || 'Stage';
    else base[idx].seconds = Math.max(5, Math.min(3600, Number(value) || 5));
    setCustom(base);
    if (idx === stageIdx) { setRemaining(base[idx].seconds); setRunning(false); }
  };
  const addStage = () => { const base = stages.map((s) => ({ ...s })); base.push({ name: `Stage ${base.length + 1}`, seconds: 60 }); setCustom(base); };
  const removeStage = () => { if (stages.length <= 1) return; const base = stages.slice(0, -1); setCustom(base); if (stageIdx >= base.length) goStage(base.length - 1); };

  return (
    <div className="page-content timer-page">
      <PageHeader
        eyebrow="Debate Tools"
        title="Debate Timer"
        subtitle="Run clean practice rounds with timed stages, sound cues, and a random motion. Pick a preset or build your own stages."
        actions={<button className={cx('btn btn-ghost', !soundOn && 'muted')} onClick={() => setSoundOn((v) => !v)}>{soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />} Sound {soundOn ? 'on' : 'off'}</button>}
      />

      <div className="timer-presets">
        {PRESETS.map((p) => (
          <button key={p.id} className={cx('card timer-preset', presetId === p.id && !custom && 'active')} onClick={() => pickPreset(p.id)}>
            <strong>{p.name}</strong>
            <span className="tiny muted">{p.blurb}</span>
            <span className="tiny timer-preset-time">{p.stages.map((s) => fmt(s.seconds)).join(' · ')}</span>
          </button>
        ))}
      </div>

      <div className="timer-layout">
        <section className={cx('card timer-card', running && 'is-running', remaining <= 10 && running && 'is-low')}>
          <div className="timer-stage-row">
            <button className="icon-btn" onClick={() => goStage(stageIdx - 1)} disabled={stageIdx === 0} title="Previous stage"><SkipBack size={17} /></button>
            <div className="timer-stage-name"><Timer size={15} /> {stage.name}</div>
            <button className="icon-btn" onClick={() => goStage(stageIdx + 1)} disabled={stageIdx >= stages.length - 1} title="Next stage"><SkipForward size={17} /></button>
          </div>
          <div className="timer-clock" aria-live="off">{fmt(remaining)}</div>
          <div className="timer-bar"><span style={{ width: `${pct}%` }} /></div>
          <div className="timer-meta tiny muted">Stage {stageIdx + 1} of {stages.length} · Round total {fmt(totalRound)}</div>
          <div className="timer-controls">
            <button className="btn btn-ghost" onClick={reset}><RotateCcw size={15} /> Reset</button>
            <button className="btn btn-primary btn-lg" onClick={() => setRunning((v) => !v)}>{running ? <><Pause size={18} /> Pause</> : <><Play size={18} /> {remaining === 0 ? 'Restart' : remaining < stage.seconds ? 'Resume' : 'Start'}</>}</button>
            <button className="btn btn-ghost" onClick={() => goStage(stageIdx + 1)} disabled={stageIdx >= stages.length - 1}>Next stage <SkipForward size={15} /></button>
          </div>
        </section>

        <div className="timer-side">
          <section className="card timer-motion-card">
            <div className="card-head"><div><div className="eyebrow">Random motion</div><h3>Pick a topic to debate</h3></div><button className="btn btn-ghost btn-sm" onClick={() => setMotion(MOTIONS[Math.floor(Math.random() * MOTIONS.length)])}><Shuffle size={14} /> New motion</button></div>
            <p className="timer-motion">{motion}</p>
            <div className="row gap-8 wrap">
              <Link to="/practice" className="btn btn-ghost btn-sm">Open Practice Arena <ArrowRight size={13} /></Link>
              <Link to="/analyzer" className="btn btn-ghost btn-sm">Open Debate Analyzer <ArrowRight size={13} /></Link>
            </div>
          </section>

          <section className="card">
            <div className="card-head"><div><div className="eyebrow">Custom stages</div><h3>Build your own round</h3></div></div>
            <div className="timer-stage-list">
              {stages.map((s, i) => (
                <div key={i} className={cx('timer-stage-edit', i === stageIdx && 'active')}>
                  <span className="timer-stage-num">{i + 1}</span>
                  <input className="input" value={s.name} onChange={(e) => updateStage(i, 'name', e.target.value)} aria-label={`Stage ${i + 1} name`} />
                  <input className="input timer-sec-input" type="number" min={5} max={3600} value={s.seconds} onChange={(e) => updateStage(i, 'seconds', e.target.value)} aria-label={`Stage ${i + 1} seconds`} />
                  <span className="tiny muted">sec</span>
                </div>
              ))}
            </div>
            <div className="row gap-8 wrap mt-8">
              <button className="btn btn-ghost btn-sm" onClick={addStage}>Add stage</button>
              <button className="btn btn-ghost btn-sm" onClick={removeStage} disabled={stages.length <= 1}>Remove last</button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
